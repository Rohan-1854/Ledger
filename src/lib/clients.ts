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

// Groq retires models from time to time (llama-3.3-70b-versatile was removed, which broke every
// run). Set GROQ_MODEL to pin one; otherwise we try these in order and remember the first that works.
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const configured = process.env.GROQ_MODEL?.trim();
const MODELS = configured ? [configured, ...FALLBACK_MODELS.filter((m) => m !== configured)] : FALLBACK_MODELS;
let workingModelIndex = 0;

function isModelGone(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /model_not_found|model_decommissioned|does not exist|decommissioned/i.test(msg);
}

// Thin wrapper so every agent calls the LLM the same way
export async function askLLM(params: {
  system: string;
  user: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<string> {
  for (let i = workingModelIndex; i < MODELS.length; i++) {
    try {
      const completion = await groq().chat.completions.create({
        model: MODELS[i],
        temperature: params.temperature ?? 0.4,
        messages: [
          { role: "system", content: params.system },
          { role: "user", content: params.user },
        ],
        ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
      });
      workingModelIndex = i;
      return completion.choices[0]?.message?.content ?? "";
    } catch (err) {
      if (isModelGone(err) && i < MODELS.length - 1) {
        console.warn(`Groq model ${MODELS[i]} unavailable, falling back to ${MODELS[i + 1]}`);
        continue;
      }
      throw err;
    }
  }
  throw new Error("No Groq model available");
}
