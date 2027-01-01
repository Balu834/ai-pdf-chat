// JSON answers for the dashboard study tools, written by the answer model
// (lib/answer-model.js), the same one that answers in the chat.

import { createAnswer, FALLBACK_MODEL } from "@/lib/answer-model";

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

/**
 * One JSON answer from the answer model, or null when it could not be made or read.
 * An `effort` other than "none" lets the model think first: needed wherever it works out sums.
 * Telugu goes to the other model: in long Telugu texts the usual one slips into Tamil or Malayalam letters.
 */
export async function askJson(system, user, { maxTokens = 2000, effort = "none", lang = "en" } = {}) {
  try {
    const completion = await createAnswer({
      ...(lang === "te" ? { model: FALLBACK_MODEL } : {}),
      temperature: 0.4,
      maxTokens,
      effort,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    });
    return parseJson(completion.choices[0].message.content);
  } catch (err) {
    console.warn("[study-ai] no answer:", err.message);
    return null;
  }
}

/**
 * Where the right option stands in the list. The model copies the option's text after it has
 * explained the answer: when it had to give a number first, it sometimes marked the wrong one.
 * -1 when the text is not one of the options, or stands there twice.
 */
export function optionIndex(options, answer) {
  const plain = (s) => String(s).replace(/\s+/g, " ").trim();
  const found = options.map(plain).flatMap((o, i) => (o === plain(answer) ? [i] : []));
  return found.length === 1 ? found[0] : -1;
}

/** The options in a new order: the model tends to write the right one in the same place. */
export function mixed(options) {
  return options.map(o => [Math.random(), String(o)]).sort((a, b) => a[0] - b[0]).map(([, o]) => o);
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

/**
 * Goes at the end of the student's question. Without it the model goes on in the
 * language of the earlier messages and forgets the one the student chose.
 */
export function languageReminder(lang) {
  const name = { te: "Telugu (తెలుగు script)", hi: "Hindi (Devanagari script)" }[lang];
  if (!name) return "";
  return `\n\n(Write the whole answer in ${name}, even when this question or the earlier messages are in another language. ` +
    "Use another language only if the question itself asks for it.)";
}

export function normaliseLang(lang) {
  return lang === "te" || lang === "hi" ? lang : "en";
}
