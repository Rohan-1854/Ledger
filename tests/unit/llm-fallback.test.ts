import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake Groq SDK: each test decides how each model responds.
const create = vi.fn();
vi.mock("groq-sdk", () => ({
  default: class {
    chat = { completions: { create } };
  },
}));

const { askLLM, MODELS, rateLimitRetryAfter, isModelGone, resetModelState } = await import("@/lib/clients");

function rateLimitError(retryAfter: string) {
  return Object.assign(new Error('429 {"error":{"code":"rate_limit_exceeded"}}'), {
    status: 429,
    headers: new Headers({ "retry-after": retryAfter }),
  });
}
const ok = (content: string) => ({ choices: [{ message: { content } }] });
const params = { system: "s", user: "u" };

beforeEach(() => {
  create.mockReset();
  resetModelState();
});

describe("askLLM model fallback", () => {
  it("uses the first model when it works", async () => {
    create.mockResolvedValueOnce(ok("hello"));
    expect(await askLLM(params)).toBe("hello");
    expect(create.mock.calls[0][0].model).toBe(MODELS[0]);
  });

  it("falls back when a model's daily quota is used up, and remembers it", async () => {
    create.mockImplementation(async ({ model }: { model: string }) => {
      if (model === MODELS[0]) throw rateLimitError("864");
      return ok(`from ${model}`);
    });
    expect(await askLLM(params)).toBe(`from ${MODELS[1]}`);

    create.mockClear();
    await askLLM(params);
    // The exhausted model is skipped entirely on the next call.
    expect(create.mock.calls.map((c) => c[0].model)).toEqual([MODELS[1]]);
  });

  it("skips retired models", async () => {
    create.mockImplementation(async ({ model }: { model: string }) => {
      if (model === MODELS[0]) throw new Error("model_not_found: The model does not exist");
      return ok("ok");
    });
    expect(await askLLM(params)).toBe("ok");
  });

  it("reports a quota error when every model is exhausted", async () => {
    create.mockRejectedValue(rateLimitError("600"));
    await expect(askLLM(params)).rejects.toThrow(/429|rate_limit/);
    await expect(askLLM(params)).rejects.toThrow(/every Groq model/);
  });

  it("does not swallow unrelated errors", async () => {
    create.mockRejectedValueOnce(new Error("500 internal error"));
    await expect(askLLM(params)).rejects.toThrow("500 internal error");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("requests JSON mode when asked", async () => {
    create.mockResolvedValueOnce(ok("{}"));
    await askLLM({ ...params, jsonMode: true });
    expect(create.mock.calls[0][0].response_format).toEqual({ type: "json_object" });
  });
});

describe("error classification", () => {
  it("reads retry-after from rate-limit errors", () => {
    expect(rateLimitRetryAfter(rateLimitError("120"))).toBe(120);
    expect(rateLimitRetryAfter(Object.assign(new Error("rate limit"), { status: 429 }))).toBe(60);
    expect(rateLimitRetryAfter(new Error("boom"))).toBeNull();
  });

  it("recognises retired models", () => {
    expect(isModelGone(new Error("model_decommissioned"))).toBe(true);
    expect(isModelGone(new Error("timeout"))).toBe(false);
  });
});
