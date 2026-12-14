import Groq from "groq-sdk";
import { tavily } from "@tavily/core";

// Created on first use, not at import: the Groq SDK throws when the key is missing, which would
// otherwise break `next build` in environments (e.g. Vercel previews) without the key.
let groqClient: Groq | null = null;
function groq(): Groq {
  groqClient ??= new Groq({
    apiKey: process.env.GROQ_API_KEY,
    maxRetries: 2, // the SDK retries 429s / 5xx with backoff
    timeout: 60_000,
  });
  return groqClient;
}

export const tavilyClient = tavily({
  apiKey: process.env.TAVILY_API_KEY,
});

// Models are tried in order. Two things make a model unusable:
//  - Groq retires it (llama-3.3-70b-versatile was removed, which broke every run): skipped for good.
//  - Its quota runs out: Groq's free tier allows ~100 requests/day *per model*, and one committee
//    run makes 6+ calls. Each model has its own quota, so we move on to the next one and skip the
//    exhausted model until its reset time.
// Set GROQ_MODEL to choose which model is tried first.
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const configured = process.env.GROQ_MODEL?.trim();
export const MODELS = configured ? [configured, ...FALLBACK_MODELS.filter((m) => m !== configured)] : FALLBACK_MODELS;

const retired = new Set<string>();
const exhaustedUntil = new Map<string, number>();

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export function isModelGone(err: unknown): boolean {
  return /model_not_found|model_decommissioned|does not exist|decommissioned/i.test(errorMessage(err));
}

/** Seconds until a rate-limited model can be used again, or null if this isn't a rate limit. */
export function rateLimitRetryAfter(err: unknown): number | null {
  const e = err as { status?: number; headers?: Headers | Record<string, string> } | null;
  const isRateLimit = e?.status === 429 || /rate_limit_exceeded|rate limit/i.test(errorMessage(err));
  if (!isRateLimit) return null;
  const headers = e?.headers;
  const raw = headers instanceof Headers ? headers.get("retry-after") : headers?.["retry-after"];
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
}

/** Test hook: forget remembered model failures. */
export function resetModelState() {
  retired.clear();
  exhaustedUntil.clear();
}

// Thin wrapper so every agent calls the LLM the same way
export async function askLLM(params: {
  system: string;
  user: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<string> {
  const now = Date.now();
  const available = MODELS.filter((m) => !retired.has(m) && (exhaustedUntil.get(m) ?? 0) <= now);
  if (available.length === 0) {
    throw new Error("rate_limit_exceeded: every Groq model has used up its quota for now");
  }

  let lastError: unknown;
  for (const model of available) {
    try {
      const completion = await groq().chat.completions.create({
        model,
        temperature: params.temperature ?? 0.4,
        messages: [
          { role: "system", content: params.system },
          { role: "user", content: params.user },
        ],
        ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
      });
      return completion.choices[0]?.message?.content ?? "";
    } catch (err) {
      lastError = err;
      if (isModelGone(err)) {
        retired.add(model);
        console.warn(`Groq model ${model} is retired; trying the next model`);
        continue;
      }
      const retryAfter = rateLimitRetryAfter(err);
      if (retryAfter !== null) {
        exhaustedUntil.set(model, Date.now() + retryAfter * 1000);
        console.warn(`Groq model ${model} is rate-limited for ${retryAfter}s; trying the next model`);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}
