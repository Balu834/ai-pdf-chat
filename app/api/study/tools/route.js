import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { findReadableDocument } from "@/lib/document-access";
import { askJson, languageInstruction, mixed, normaliseLang, optionIndex } from "@/lib/study-ai";
import { studyLimiter } from "@/lib/rate-limit";

export const maxDuration = 60;

// Chapter tools for one of the student's documents:
//   mindmap   – the chapter's ideas as a tree, drawn as a mind map in the browser
//   formulas  – a one-page formula and definition sheet
//   questions – likely exam questions with short model answers
//   competency – a CBSE-style competency-based set (real-life MCQs, assertion
//                and reason, case-based, think and explain) with an answer key
//   lesson    – a short spoken lesson as slides; the browser reads it aloud
//               with the device's own voice, so the voice costs nothing
// One AI call each. The browser caches results, so opening the
// same tool again costs nothing on the server.

const PROMPTS = {
  mindmap:
    "Make a mind map of this study material for a school or entrance-exam student. Return ONLY JSON:\n" +
    '{"center":"chapter or topic name, max 4 words","branches":[{"label":"main idea, max 5 words","page":12,"children":["sub-point, max 6 words","..."]}]}\n' +
    "Use 4 to 6 branches in the order they appear in the material, each with 2 to 4 children. " +
    "page is the page number from the [Page n] tag where that idea is explained, or null. Keep every label short.",
  formulas:
    "Make a one-page revision sheet of the formulas, laws and key definitions in this study material. Return ONLY JSON:\n" +
    '{"title":"sheet title","items":[{"name":"what it is, max 6 words","formula":"the formula in plain text, e.g. p = m × v, or empty for a definition","meaning":"one short line on what the symbols mean or the definition","page":12}]}\n' +
    "List 6 to 15 items in the order they appear. Write formulas with plain characters (×, ÷, ², √, Δ, θ) and no LaTeX. " +
    "Only include what is in the material. page is from the [Page n] tag, or null.",
  questions:
    "Write the questions most likely to be asked in an exam on this study material, the way Indian board and entrance exams ask them. Return ONLY JSON:\n" +
    '{"questions":[{"q":"the question","type":"short","marks":2,"answer":"a model answer in 1 to 4 sentences, or the worked steps for a numerical","page":12}]}\n' +
    "Write 8 questions: a mix of short (1-2 marks), long (3-5 marks) and numerical where the material has numbers. " +
    "type is one of short, long, numerical. Answers must come only from the material. page is from the [Page n] tag, or null.",
  competency:
    "Write a CBSE-style competency-based question set on this study material, the kind that tests whether a student can use the ideas in new, real-life situations rather than recall them. Return ONLY JSON:\n" +
    '{"title":"chapter or topic name","mcq":[{"q":"a question set in a real-life situation","options":["a","b","c","d"],"why":"one line that works out why that option is right","answer":"the right option, copied exactly from options","page":12}],' +
    '"ar":[{"assertion":"a statement","reason":"a statement","why":"one line that says whether each statement is true and whether R explains A","answer":"A","page":12}],' +
    '"cases":[{"title":"short case title","passage":"a 3 to 5 sentence real-life or experimental situation","page":12,"parts":[{"q":"sub-question","marks":1,"answer":"the expected answer"}]}],' +
    '"explain":[{"q":"a question that asks the student to explain, justify or apply an idea","marks":3,"points":["marking point 1","marking point 2","marking point 3"],"page":12}]}\n' +
    "Write exactly 5 mcq (1 mark each, 4 different options), 3 ar, 2 cases with 3 parts each (marks 1, 1 and 2) and 2 explain questions (3 marks, one marking point per mark). " +
    "For ar, answer is A if both are true and R explains A, B if both are true but R does not explain A, C if A is true and R is false, D if A is false and R is true. Use at least two different letters, and keep these letters in English. " +
    "Situations should be everyday Indian ones (home, farm, market, school, travel) or simple experiments, and every answer must come only from the material. " +
    "page is from the [Page n] tag, or null.",
  lesson:
    "Teach this study material as a short spoken lesson, the way a good tutor explains a chapter to a school or entrance-exam student. Return ONLY JSON:\n" +
    '{"title":"lesson title, max 8 words","slides":[{"heading":"slide heading, max 6 words","page":12,"points":["a short point shown on the slide, max 10 words","..."],"say":"what the teacher says for this slide: 3 to 5 short sentences"}]}\n' +
    "Use 5 to 7 slides in the order of the material. The first slide says what the lesson covers and the last slide is a quick recap. Each slide has 2 to 4 points, and say has at least 3 full sentences on every slide, the recap too. " +
    "Write title, heading, points and say all in the answer language; where the answer language is not English, use the word a school textbook in that language uses for each term. " +
    "say is read aloud by a voice: write plain spoken sentences with no symbols, bullets or markdown, and say formulas in words, for example \"force equals mass times acceleration\". " +
    "Explain each idea simply, with one everyday example where it helps. Only teach what is in the material. Every slide has page: the number in the [Page n] tag of the part of the material that slide teaches.",
};

function pickContext(chunks, maxChars) {
  const sorted = [...chunks].sort((a, b) => (a.page_number || 0) - (b.page_number || 0));
  const total = sorted.reduce((s, c) => s + (c.content?.length || 0), 0);
  // Spread evenly across the whole document when it is longer than the budget.
  const step = total > maxChars ? Math.ceil(total / maxChars) : 1;
  const out = [];
  let used = 0;
  for (let i = 0; i < sorted.length; i += step) {
    const c = sorted[i];
    const piece = `[Page ${c.page_number ?? "?"}] ${c.content}`;
    if (used + piece.length > maxChars) break;
    out.push(piece);
    used += piece.length;
  }
  return out.join("\n\n");
}

const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const pageOf = (p) => (Number.isInteger(p) && p > 0 ? p : null);

function clean(kind, r) {
  if (!r || typeof r !== "object") return null;
  if (kind === "mindmap") {
    const branches = (Array.isArray(r.branches) ? r.branches : [])
      .filter(b => b && typeof b.label === "string")
      .slice(0, 6)
      .map(b => ({
        label: clip(b.label, 48),
        page: pageOf(b.page),
        children: (Array.isArray(b.children) ? b.children : []).filter(c => typeof c === "string").slice(0, 4).map(c => clip(c, 60)),
      }));
    if (branches.length < 2) return null;
    return { center: clip(r.center, 40) || "This chapter", branches };
  }
  if (kind === "formulas") {
    const items = (Array.isArray(r.items) ? r.items : [])
      .filter(i => i && typeof i.name === "string")
      .slice(0, 15)
      .map(i => ({ name: clip(i.name, 60), formula: clip(i.formula, 120), meaning: clip(i.meaning, 220), page: pageOf(i.page) }));
    if (!items.length) return null;
    return { title: clip(r.title, 60) || "Revision sheet", items };
  }
  if (kind === "competency") return cleanCompetency(r);
  if (kind === "lesson") {
    const slides = (Array.isArray(r.slides) ? r.slides : [])
      .filter(s => s && typeof s.heading === "string" && typeof s.say === "string" && s.say.trim())
      .slice(0, 8)
      .map(s => ({
        heading: clip(s.heading, 70),
        points: (Array.isArray(s.points) ? s.points : []).filter(p => typeof p === "string").slice(0, 4).map(p => clip(p, 110)),
        say: clip(s.say, 900),
        page: pageOf(s.page),
      }));
    if (slides.length < 3) return null;
    return { title: clip(r.title, 80) || "Lesson", slides };
  }
  const questions = (Array.isArray(r.questions) ? r.questions : [])
    .filter(q => q && typeof q.q === "string" && typeof q.answer === "string")
    .slice(0, 10)
    .map(q => ({
      q: clip(q.q, 400),
      type: ["short", "long", "numerical"].includes(q.type) ? q.type : "short",
      marks: Number.isFinite(q.marks) ? Math.min(10, Math.max(1, Math.round(q.marks))) : null,
      answer: clip(q.answer, 900),
      page: pageOf(q.page),
    }));
  if (questions.length < 3) return null;
  return { questions };
}

const arr = (x) => (Array.isArray(x) ? x : []);

function cleanCompetency(r) {
  const mcq = arr(r.mcq)
    .filter(m => m && typeof m.q === "string" && arr(m.options).filter(o => typeof o === "string").length === 4 && optionIndex(m.options, m.answer) >= 0)
    .slice(0, 6)
    .map(m => ({ ...m, options: mixed(m.options) }))
    .map(m => ({ q: clip(m.q, 400), options: m.options.map(o => clip(o, 160)), answer: optionIndex(m.options, m.answer), why: clip(m.why, 300), page: pageOf(m.page) }));
  const ar = arr(r.ar)
    .filter(a => a && typeof a.assertion === "string" && typeof a.reason === "string" && ["A", "B", "C", "D"].includes(String(a.answer).trim().toUpperCase()))
    .slice(0, 4)
    .map(a => ({ assertion: clip(a.assertion, 300), reason: clip(a.reason, 300), answer: String(a.answer).trim().toUpperCase(), why: clip(a.why, 300), page: pageOf(a.page) }));
  const marksOf = (m, d) => (Number.isFinite(m) ? Math.min(5, Math.max(1, Math.round(m))) : d);
  const cases = arr(r.cases)
    .filter(c => c && typeof c.passage === "string")
    .slice(0, 3)
    .map(c => ({
      title: clip(c.title, 80),
      passage: clip(c.passage, 900),
      page: pageOf(c.page),
      parts: arr(c.parts).filter(p => p && typeof p.q === "string" && typeof p.answer === "string").slice(0, 4)
        .map(p => ({ q: clip(p.q, 300), marks: marksOf(p.marks, 1), answer: clip(p.answer, 500) })),
    }))
    .filter(c => c.parts.length >= 2);
  const explain = arr(r.explain)
    .filter(e => e && typeof e.q === "string")
    .slice(0, 3)
    .map(e => {
      const points = arr(e.points).filter(p => typeof p === "string").slice(0, 5).map(p => clip(p, 240));
      return { q: clip(e.q, 400), marks: marksOf(e.marks, Math.max(1, points.length)), points, page: pageOf(e.page) };
    })
    .filter(e => e.points.length);
  if (mcq.length + ar.length + cases.length + explain.length < 6 || !mcq.length) return null;
  return { title: clip(r.title, 80) || "Competency-based questions", mcq, ar, cases, explain };
}

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { documentId, kind, lang } = await req.json().catch(() => ({}));
    if (!documentId || !PROMPTS[kind]) return NextResponse.json({ error: "documentId and kind required" }, { status: 400 });

    const rl = studyLimiter.check(`tools:${user.id}`);
    if (!rl.ok) return NextResponse.json({ error: "You've used a lot of study tools this hour. Try again a little later." }, { status: 429 });

    const admin = getAdminClient();
    const doc = await findReadableDocument(user.id, { id: documentId });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data: chunks } = await admin.from("document_chunks").select("content, page_number").eq("document_id", documentId).limit(600);
    if (!chunks?.length) return NextResponse.json({ error: "This document has no readable text yet." }, { status: 400 });

    const answerLang = normaliseLang(lang);
    const system = PROMPTS[kind] +
      languageInstruction(answerLang).replace("Keep any section headers and emoji exactly as instructed above.", "Keep the JSON keys in English.") +
      // The model sometimes leaves slide text in English and only speaks in the language asked for.
      (kind === "lesson" && answerLang !== "en"
        ? ` In this lesson the title, every heading and every point are written in ${answerLang === "te" ? "Telugu" : "Hindi"} script as well, never in English. Only numbers, formulas and units stay as they are.`
        : "");
    // These two hold sums with worked answers, so the model thinks before it writes them.
    const effort = kind === "questions" || kind === "competency" ? "low" : "none";
    const raw = await askJson(system, `STUDY MATERIAL from "${doc.file_name}":\n\n${pickContext(chunks, 16000)}`, { maxTokens: kind === "competency" || kind === "lesson" ? 5000 : 3000, effort, lang: answerLang });
    const result = clean(kind, raw);
    if (!result) return NextResponse.json({ error: "Couldn't make this from the document. Try another one." }, { status: 502 });

    return NextResponse.json({ kind, documentId: doc.id, docName: doc.file_name, result });
  } catch (err) {
    console.error("[study/tools]", err.message);
    return NextResponse.json({ error: "This tool isn't available right now." }, { status: 500 });
  }
}
