import Groq from "groq-sdk";
import { tavily } from "@tavily/core";

export const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export const tavilyClient = tavily({
  apiKey: process.env.TAVILY_API_KEY,
});

// Thin wrapper so every agent calls the LLM the same way
export async function askLLM(params: {
  system: string;
  user: string;
  jsonMode?: boolean;
  temperature?: number;
}): Promise<string> {
  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    temperature: params.temperature ?? 0.4,
    messages: [
      { role: "system", content: params.system },
      { role: "user", content: params.user },
    ],
    ...(params.jsonMode ? { response_format: { type: "json_object" } } : {}),
  });

  return completion.choices[0]?.message?.content ?? "";
}