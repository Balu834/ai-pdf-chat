// JSON answers for the dashboard study tools.
// Tries Google Gemini first (free tier, key in GEMINI_API_KEY), then falls back
// to OpenAI gpt-4o-mini so the feature still works if Gemini is down or unset.

import { getOpenAI } from "@/lib/openai-client";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

function parseJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(cleaned.slice(start, end + 1)); } catch {}
  }
  return null;
}

async function viaGemini(system, user, maxTokens) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  // The lighter model goes first: when the full one is busy it holds a request for its whole 30 second limit.
  const LIGHT = "gemini-flash-lite-latest";
  const models = [process.env.GEMINI_TEXT_MODEL, LIGHT, "gemini-flash-latest"].filter(Boolean);
  for (const model of models) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 30_000);
      const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: ctrl.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens, responseMimeType: "application/json" },
        }),
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`[study-ai] Gemini ${model} ${res.status}`);
        // Whenever the lighter model was busy the full one was too, and it then held the request for its
        // whole limit. Leave Gemini here and let the backup write the answer.
        if (model === LIGHT && (res.status === 429 || res.status >= 500)) return null;
        continue;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      const parsed = parseJson(text);
      if (parsed) return parsed;
    } catch (err) {
      console.warn(`[study-ai] Gemini ${model} failed:`, err.message);
      if (model === LIGHT) return null; // no answer in time counts as busy
    }
  }
  return null;
}

async function viaOpenAI(system, user, maxTokens) {
  try {
    const completion = await getOpenAI().chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.4,
      max_tokens: maxTokens,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    });
    return parseJson(completion.choices[0].message.content);
  } catch (err) {
    console.warn("[study-ai] OpenAI failed:", err.message);
    return null;
  }
}

export async function askJson(system, user, { maxTokens = 2000 } = {}) {
  return (await viaGemini(system, user, maxTokens)) || (await viaOpenAI(system, user, maxTokens));
}

/** Instruction added to a system prompt so answers come in the student's language. */
export function languageInstruction(lang) {
  if (lang === "te") {
    return "\n\nLANGUAGE: Write your whole answer in Telugu (తెలుగు script), in simple everyday Telugu a student would use. " +
      "Keep formulas, units, symbols, technical terms and page references in English, for example \"Newton's first law (న్యూటన్ మొదటి నియమం)\". " +
      "Keep any section headers and emoji exactly as instructed above.";
  }
  if (lang === "hi") {
    return "\n\nLANGUAGE: Write your whole answer in Hindi (Devanagari script), in simple everyday Hindi a student would use. " +
      "Keep formulas, units, symbols, technical terms and page references in English. " +
      "Keep any section headers and emoji exactly as instructed above.";
  }
  return "";
}

export function normaliseLang(lang) {
  return lang === "te" || lang === "hi" ? lang : "en";
}
