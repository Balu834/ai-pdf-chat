// "Solve this paper": step-by-step solutions to a question paper.
//
// The AI reads the PDF itself, not the text we saved at upload. pdf-parse
// flattens maths (5/2 becomes "5 2", x² becomes "x 2") and drops some question
// text, which is fine for search but not for solving. If the PDF can't be sent,
// the saved text is used and the student is told the answers may be less reliable.
//
// First the AI lists the questions, then it is asked for them by number, a few at
// a time. Asked to go on until a section ends, it left questions out or solved
// some twice.
//
// Every question is solved twice, and a third time where the two answers differ.
// The solving is always done in English and then written in the student's language:
// solving straight in Telugu gave more wrong answers.

import { createAnswer, FALLBACK_MODEL } from "@/lib/answer-model";

/** Questions solved in one request; the student continues from there. */
const PER_REQUEST = 20;

const text = { type: "string" };
const whole = { type: "integer" };
const list = (items) => ({ type: "array", items });
const object = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const LIST_SCHEMA = object({
  questions: list(object({ no: whole, section: text, marks: whole, mcq: { type: "boolean" }, entries: whole })),
});
const SOLVE_SCHEMA = object({
  questions: list(object({ no: text, marks: whole, q: text, steps: list(text), answer: text, option: text, figure: { type: "boolean" }, note: text })),
});

const TRANSLATE_SCHEMA = object({ questions: list(object({ q: text, steps: list(text), answer: text, note: text })) });

const LIST_PROMPT =
  "List every question of this question paper in the order it is printed. For each question give: " +
  "no, its main number; " +
  "section, the letter or number printed after the word Section or Part above it, for example A or II (an empty text when the paper has none); " +
  "marks, its total marks (0 when they are not printed anywhere); " +
  "mcq, true when answers to pick from, such as (A) (B) (C) (D), are printed for the question, also for assertion-reason questions; an OR between two questions does not make it true; " +
  "entries, how many entries a full solution needs: count every sub-part as one entry, and both choices of an OR as one entry each. " +
  "Do not solve anything. When the document is not a question paper and has no numbered questions, give an empty list.";

function solvePrompt(questions, section) {
  const wanted = questions.map(q => `question ${q.no} (${q.entries} ${q.entries === 1 ? "entry" : "entries"})`).join(", ");

  return (
    "You are an expert Indian board-exam teacher writing the marking-scheme style solutions to this question paper for a student. " +
    `Solve exactly these questions${section === "ALL" ? "" : ` of Section ${section}`} and no others: ${wanted}. ` +
    "Read each question exactly as printed in the paper, including fractions, powers, roots, tables and figure labels. " +
    "For a question with an internal choice (OR), always solve both choices as separate entries numbered like \"26 (A)\" and \"26 (B)\", even when the paper does not label them A and B. Never skip a choice. " +
    "Every entry holds exactly one part. Never put two parts, or both choices, into one entry, and never add an entry for the heading of a question. " +
    "For a case study, solve every sub-part, numbered like \"36 (i)\", \"36 (ii)\", \"36 (iii) (A)\". " +
    "For multiple choice and assertion-reason questions, work it out first, then write the letter or number printed before the correct option alone in option, and the text of that option in answer. Leave option empty for every other question. " +
    "Work carefully: check every calculation, add long sums two numbers at a time and add them again to confirm the total, and for MCQs check that your result matches the option you pick. If no option matches, say so in note. " +
    "Each step is one short line the way a student writes it in the exam, and the number of steps should suit the marks (1 mark: 1 to 3 steps, 5 marks: 5 to 10). " +
    "Write maths in plain text with characters like ×, ÷, ², ³, √, π, θ, °, ≠, ≤, ≥ and fractions like 5/2. Never use LaTeX. " +
    "If the question depends on a figure, use the labels printed in the paper, set figure to true, and say in note what you assumed about the figure. " +
    "Write in simple English a school student would understand."
  );
}

const translatePrompt = (lang) =>
  `Below are worked solutions for a school student. Write q, steps, answer and note of every entry in simple ${lang === "te" ? "Telugu (తెలుగు script)" : "Hindi (Devanagari script)"}. ` +
  `Every sentence has to be in ${lang === "te" ? "Telugu" : "Hindi"}, also a short answer such as "The points are A and B." ` +
  "Only numbers, formulas, units, symbols, figure labels and option letters stay exactly as they are, in English; a technical term may stand in English inside the sentence. " +
  "The solutions are already checked: change nothing in them, and give the same entries in the same order, each with the same number of steps.";

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const arr = (x) => (Array.isArray(x) ? x : []);
const mainNo = (s) => Number(String(s).match(/\d+/)?.[0] ?? 0);

/** The message for a prompt about the paper: with the PDF, or with its saved text. */
function about(paper, prompt) {
  return paper.pdfBuffer
    ? [
        { type: "file", file: { filename: "paper.pdf", file_data: `data:application/pdf;base64,${paper.pdfBuffer.toString("base64")}` } },
        { type: "text", text: prompt },
      ]
    : `${prompt}\n\nQUESTION PAPER TEXT:\n${paper.text.slice(0, 60_000)}`;
}

/** The `questions` of one AI answer; empty when it failed. */
async function ask({ content, schema, ...options }) {
  try {
    const completion = await createAnswer({
      effort: "low",
      maxTokens: 14_000,
      ...options,
      response_format: { type: "json_schema", json_schema: { name: "paper", strict: true, schema } },
      messages: [{ role: "user", content }],
    });
    return arr(JSON.parse(completion.choices[0].message.content).questions);
  } catch (err) {
    console.warn("[solve-paper] no answer:", err.message);
    return [];
  }
}

/**
 * The question list in a form that can be trusted. It comes from the AI, and
 * later back from the student's browser.
 */
export function cleanList(raw) {
  let section = "";
  const questions = [];
  for (const q of arr(raw).slice(0, 300)) {
    const no = Math.round(Number(q?.no));
    if (!(no > 0 && no < 1000)) continue;
    section = clip(q.section, 20).toUpperCase().replace(/^(SECTION|PART)\b/, "").replace(/[^A-Z0-9]/g, "").slice(0, 6) || section;
    if (questions.some(p => p.no === no && p.section === section)) continue;
    questions.push({
      no,
      section,
      marks: Math.min(20, Math.max(0, Math.round(Number(q.marks)) || 0)),
      mcq: q.mcq === true,
      entries: Math.min(12, Math.max(1, Math.round(Number(q.entries)) || 1)),
    });
  }
  const sections = [...new Set(questions.map(q => q.section).filter(Boolean))];
  for (const q of questions) q.section = sections.length < 2 ? "ALL" : q.section || sections[0];
  return questions;
}

/** Questions that go to the AI together: many short ones, or one long one. */
export function makeBatches(questions) {
  const size = (q) => (q.mcq || q.marks === 1 ? 6 : q.marks === 2 ? 4 : q.marks === 3 || !q.marks ? 2 : 1);
  const batches = [];
  for (const q of questions) {
    const last = batches[batches.length - 1];
    if (last && last.length < size(q) && size(last[0]) === size(q)) last.push(q);
    else batches.push([q]);
  }
  return batches;
}

/** The questions of the paper: [{ no, section, marks, mcq, entries }]. Empty when there are none, or the AI is away. */
export async function listQuestions(paper) {
  return cleanList(await ask({ content: about(paper, LIST_PROMPT), schema: LIST_SCHEMA, signal: AbortSignal.timeout(100_000) }));
}

/** The option that was picked, "B"; empty when there is none. */
function picked(entry) {
  const letter = entry.option.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return letter.length < 4 ? letter : "";
}

/** The numbers in the answers to one question, "2,662.50" as 2662.5. */
function numbers(entries) {
  const all = entries.map(e => e.answer).join(" ").normalize("NFKC").replace(/(\d),(?=\d{2,3}\b)/g, "$1");
  return [...new Set((all.match(/\d+(\.\d+)?/g) ?? []).map(Number))];
}

/** Whether two solutions of one question come to the same: the same option, or else the same numbers. */
export function agree(one, two) {
  if (!one || !two) return false;
  const [option, other] = [one, two].map(entries => entries.map(picked).join(""));
  if (option || other) return option === other;
  const [short, long] = [numbers(one), numbers(two)].sort((a, b) => a.length - b.length);
  return short.every(n => long.includes(n));
}

function cleanEntry(q) {
  const letter = picked(q);
  const answer = letter && !new RegExp(`^\\(?${letter}[).:]`, "i").test(q.answer.trim()) ? `${letter}) ${q.answer.trim()}` : q.answer;
  return {
    no: clip(String(q.no).replace(/^\D+/, ""), 24),
    marks: q.marks > 0 ? Math.min(20, q.marks) : null,
    q: clip(q.q, 700),
    steps: arr(q.steps).filter(s => s.trim()).slice(0, 16).map(s => clip(s, 400)),
    answer: clip(answer, 400),
    figure: q.figure === true,
    note: clip(q.note, 300),
  };
}

/**
 * Solves the questions of one section that come after number `after`, up to
 * PER_REQUEST of them. Returns { questions, nextAfter }, or null when nothing
 * could be solved. nextAfter is null at the end of the section.
 */
export async function solveQuestions({ paper, questions, section, after, lang, budgetMs = 105_000 }) {
  const started = Date.now();
  const left = questions.filter(q => q.section === section && q.no > after);
  const wanted = left.slice(0, PER_REQUEST);
  const signal = AbortSignal.timeout(budgetMs);

  // Question number -> its entries, for the numbers that were asked for.
  const solve = async (batch, effort = "low") => {
    const found = new Map();
    if (!batch.length || signal.aborted) return found;
    for (const entry of await ask({ content: about(paper, solvePrompt(batch, section)), schema: SOLVE_SCHEMA, signal, effort })) {
      const no = mainNo(entry.no);
      if (entry.answer.trim() && batch.some(q => q.no === no)) found.set(no, [...(found.get(no) ?? []), entry]);
    }
    return found;
  };

  // Two tries, and one more with longer thinking for the questions where they differ or that were left out.
  const solveSurely = async (batch) => {
    const [one, two] = await Promise.all([solve(batch), solve(batch)]);
    const unsure = batch.filter(({ no }) => !agree(one.get(no), two.get(no)));
    const three = await solve(unsure, "medium");
    for (const { no } of unsure) {
      const best = three.get(no) ?? one.get(no) ?? two.get(no);
      if (best) one.set(no, best);
    }
    if (unsure.length) console.info(`[solve-paper] looked again at question ${unsure.map(q => q.no).join(", ")}`);
    return one;
  };

  // The same solutions in Telugu or Hindi. They stay in English when that fails.
  const translate = async (found) => {
    const entries = [...found.values()].flat();
    if (lang === "en" || !entries.length) return;
    const content = `${translatePrompt(lang)}\n\n${JSON.stringify(entries.map(({ q, steps, answer, note }) => ({ q, steps, answer, note })))}`;
    for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++) {
      // the usual model slips into letters of other languages in long Telugu texts
      const written = await ask({ content, schema: TRANSLATE_SCHEMA, signal, effort: "none", model: FALLBACK_MODEL });
      if (written.length === entries.length && written.every((w, i) => w.steps.length === entries[i].steps.length && w.answer.trim())) {
        entries.forEach((entry, i) => Object.assign(entry, written[i]));
        return;
      }
    }
  };

  const solved = new Map();
  await Promise.all(makeBatches(wanted).map(async (batch) => {
    const found = await solveSurely(batch);
    await translate(found);
    for (const [no, entries] of found) solved.set(no, entries);
  }));

  // Stop before the first question that failed, so that "Continue" starts with it.
  const gap = wanted.findIndex(q => !solved.has(q.no));
  const done = gap < 0 ? wanted : wanted.slice(0, gap);
  if (!done.length) return null;
  console.info(`[solve-paper] ${section}>${after}: ${done.length} of ${wanted.length} questions in ${Math.round((Date.now() - started) / 1000)}s`);
  return {
    questions: done.flatMap(q => solved.get(q.no).map(cleanEntry)),
    nextAfter: done.length < left.length ? done[done.length - 1].no : null,
  };
}
