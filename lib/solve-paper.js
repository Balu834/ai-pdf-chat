// "Solve this paper": step-by-step solutions to a question paper, one section
// (or one batch of questions) at a time.
//
// The AI reads the PDF itself, not the text we saved at upload. pdf-parse
// flattens maths (5/2 becomes "5 2", x² becomes "x 2") and drops some question
// text, which is fine for search but not for solving. Gemini (free tier, key in
// GEMINI_API_KEY) does the solving. There is no automatic fallback to
// gpt-4o-mini: on the Maths Standard sample paper it got about half the answers
// wrong, and a wrong worked answer is worse for a student than "try again".
// Set OPENAI_SOLVE_MODEL to a model you trust to turn an OpenAI fallback on. If the PDF
// can't be sent, the saved text is used and the student is told the answers may
// be less reliable.

import { getOpenAI } from "@/lib/openai-client";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_INLINE_BYTES = 18 * 1024 * 1024;

/** Section letters in the order they appear, e.g. ["A","B","C","D","E"], or ["ALL"]. */
export function detectSections(text) {
  const seen = [];
  const re = /\bSection\s*[-–:]?\s*([A-F])\b/gi;
  let m;
  while ((m = re.exec(text || "")) !== null) {
    const l = m[1].toUpperCase();
    if (!seen.includes(l)) seen.push(l);
  }
  return seen.length >= 2 ? seen.sort() : ["ALL"];
}

function buildPrompt(section, after, lang) {
  const where = section === "ALL"
    ? (after > 0 ? `the questions numbered after ${after}` : "the questions from question 1")
    : (after > 0 ? `Section ${section}, starting with the first question numbered after ${after}` : `Section ${section}, starting with its first question`);

  const language = lang === "te"
    ? "Write q, steps, answer and note in simple Telugu (తెలుగు script) a school student would use. Keep numbers, formulas, units, symbols and option letters in English. "
    : lang === "hi"
    ? "Write q, steps, answer and note in simple Hindi (Devanagari script) a school student would use. Keep numbers, formulas, units, symbols and option letters in English. "
    : "Write in simple English a school student would understand. ";

  return (
    "You are an expert Indian board-exam teacher writing the marking-scheme style solutions to this question paper for a student. " +
    `Solve ${where}. ` +
    "Solve at most 6 questions if they carry 1 mark, at most 4 if they carry 2 marks, at most 2 if they carry 3 marks, and only 1 question (with all its choices or sub-parts) if it carries 4 or 5 marks. Stop at the end of the section. " +
    "Read each question exactly as printed in the paper, including fractions, powers, roots, tables and figure labels. " +
    "For a question with an internal choice (OR), always solve both choices as separate entries numbered like \"26 (A)\" and \"26 (B)\", even when the paper does not label them A and B. Never skip a choice. " +
    "For a case study, solve every sub-part, numbered like \"36 (i)\", \"36 (ii)\", \"36 (iii) (A)\". " +
    "For multiple choice and assertion-reason questions, work it out first and then give the correct option letter and its value. " +
    "Work carefully: check every calculation, add long sums two numbers at a time and add them again to confirm the total, and for MCQs check that your result matches the option you pick. If no option matches, say so in note. " +
    "Each step is one short line the way a student writes it in the exam, and the number of steps should suit the marks (1 mark: 1 to 3 steps, 5 marks: 5 to 10). " +
    "Write maths in plain text with characters like ×, ÷, ², ³, √, π, θ, °, ≠, ≤, ≥ and fractions like 5/2. Never use LaTeX. " +
    "If the question depends on a figure, use the labels printed in the paper, set figure to true, and say in note what you assumed about the figure. " +
    language +
    "Return ONLY JSON:\n" +
    '{"section_title":"e.g. Section A · 20 questions of 1 mark","questions":[{"no":"6","marks":1,"q":"the question in one or two lines","steps":["step 1","step 2"],"answer":"final answer, e.g. (A) 11/9","figure":false,"note":""}],"last_no":8,"section_done":false}\n' +
    "last_no is the main number of the last question you solved. section_done is true when no questions of this " +
    (section === "ALL" ? "paper" : "section") + " are left after last_no."
  );
}

function parseJson(text) {
  if (!text) return null;
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  try { return JSON.parse(cleaned); } catch {}
  const s = cleaned.indexOf("{");
  const e = cleaned.lastIndexOf("}");
  if (s >= 0 && e > s) { try { return JSON.parse(cleaned.slice(s, e + 1)); } catch {} }
  return null;
}

async function viaGemini({ prompt, pdfBuffer, text, timeoutMs }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  // Gemini's free tier sometimes answers 503 (busy) or 429. Those come back
  // within a few seconds, so wait a moment and ask again while there is time.
  // If the main model stays busy, the lighter Flash model takes the next try.
  const main = process.env.GEMINI_SOLVE_MODEL || "gemini-flash-latest";
  const lite = "gemini-flash-lite-latest";
  const tries = [[main, 0], [lite, 1000], [main, 2000], [lite, 2000]];
  const parts = pdfBuffer
    ? [{ inline_data: { mime_type: "application/pdf", data: pdfBuffer.toString("base64") } }, { text: prompt }]
    : [{ text: `${prompt}\n\nQUESTION PAPER TEXT:\n${text}` }];
  const body = JSON.stringify({
    contents: [{ role: "user", parts }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 16384, responseMimeType: "application/json" },
  });
  const deadline = Date.now() + timeoutMs;
  for (const [model, pause] of tries) {
    if (pause) await new Promise(r => setTimeout(r, pause));
    const left = deadline - Date.now();
    if (left < 12_000) break;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), left);
    try {
      const res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: ctrl.signal,
        body,
      });
      if (!res.ok) {
        console.warn(`[solve-paper] Gemini ${model} ${res.status}`);
        if (res.status === 503 || res.status === 429 || res.status === 500) continue;
        break;
      }
      const data = await res.json();
      const out = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
      const parsed = parseJson(out);
      if (parsed) return { ...parsed, _engine: model };
      console.warn(`[solve-paper] Gemini ${model} returned no JSON`);
    } catch (err) {
      console.warn(`[solve-paper] Gemini ${model} failed:`, err.message);
      if (err.name === "AbortError") break;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function viaOpenAI({ prompt, pdfBuffer, text, fileName, timeoutMs }) {
  const model = process.env.OPENAI_SOLVE_MODEL;
  if (!model) return null;
  try {
    const content = pdfBuffer
      ? [
          { type: "file", file: { filename: fileName || "paper.pdf", file_data: `data:application/pdf;base64,${pdfBuffer.toString("base64")}` } },
          { type: "text", text: prompt },
        ]
      : [{ type: "text", text: `${prompt}\n\nQUESTION PAPER TEXT:\n${text}` }];
    const completion = await getOpenAI().chat.completions.create(
      {
        model,
        temperature: 0.2,
        max_tokens: 8000,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content }],
      },
      { timeout: timeoutMs, maxRetries: 0 },
    );
    const parsed = parseJson(completion.choices[0].message.content);
    return parsed ? { ...parsed, _engine: "openai" } : null;
  } catch (err) {
    console.warn("[solve-paper] OpenAI failed:", err.message);
    return null;
  }
}

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const arr = (x) => (Array.isArray(x) ? x : []);

function clean(raw, after) {
  if (!raw || typeof raw !== "object") return null;
  const questions = arr(raw.questions)
    .filter(q => q && (typeof q.no === "string" || Number.isFinite(q.no)) && typeof q.answer === "string")
    .slice(0, 16)
    .map(q => ({
      no: clip(String(q.no), 24),
      marks: Number.isFinite(Number(q.marks)) && Number(q.marks) > 0 ? Math.min(10, Math.round(Number(q.marks))) : null,
      q: clip(q.q, 700),
      steps: arr(q.steps).filter(s => typeof s === "string" && s.trim()).slice(0, 16).map(s => clip(s, 400)),
      answer: clip(q.answer, 400),
      figure: q.figure === true,
      note: clip(q.note, 300),
    }));
  if (!questions.length) return null;
  const firstNum = (s) => { const m = String(s).match(/\d+/); return m ? Number(m[0]) : null; };
  const lastNo = Number.isFinite(Number(raw.last_no)) ? Math.round(Number(raw.last_no)) : firstNum(questions[questions.length - 1].no);
  const done = raw.section_done === true || !Number.isFinite(lastNo) || lastNo <= after;
  return {
    sectionTitle: clip(raw.section_title, 90),
    questions,
    nextAfter: done ? null : lastNo,
    engine: raw._engine,
  };
}

/**
 * Solve one batch. Needs pdfBuffer, or text when the PDF can't be read.
 * Returns { sectionTitle, questions, nextAfter, engine, fromText } or null.
 */
export async function solveBatch({ pdfBuffer, text, fileName, section, after, lang, budgetMs = 55_000 }) {
  const started = Date.now();
  const usePdf = pdfBuffer && pdfBuffer.length > 0 && pdfBuffer.length <= MAX_INLINE_BYTES ? pdfBuffer : null;
  if (!usePdf && !text) return null;
  const prompt = buildPrompt(section, after, lang);
  const input = { prompt, pdfBuffer: usePdf, text: (text || "").slice(0, 60_000), fileName };

  // Leave time for an OpenAI fallback only when one is switched on.
  const geminiMs = process.env.OPENAI_SOLVE_MODEL ? Math.min(42_000, budgetMs - 8_000) : budgetMs - 3_000;
  let raw = await viaGemini({ ...input, timeoutMs: geminiMs });
  if (!raw) {
    const left = budgetMs - (Date.now() - started);
    if (left > 8_000) raw = await viaOpenAI({ ...input, timeoutMs: left - 1_000 });
  }
  const result = clean(raw, after);
  if (result) console.info(`[solve-paper] ${section}>${after}: ${result.questions.length} solved by ${result.engine} in ${Math.round((Date.now() - started) / 1000)}s`);
  return result ? { ...result, fromText: !usePdf } : null;
}
