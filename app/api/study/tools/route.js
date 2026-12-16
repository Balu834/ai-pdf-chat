import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { askJson, languageInstruction, normaliseLang } from "@/lib/study-ai";
import { studyLimiter } from "@/lib/rate-limit";

export const maxDuration = 60;

// Chapter tools for one of the student's documents:
//   mindmap   – the chapter's ideas as a tree, drawn as a mind map in the browser
//   formulas  – a one-page formula and definition sheet
//   questions – likely exam questions with short model answers
// One AI call each (Gemini first). The browser caches results, so opening the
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
    const { data: doc } = await admin.from("documents").select("id, file_name").eq("id", documentId).eq("user_id", user.id).maybeSingle();
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data: chunks } = await admin.from("document_chunks").select("content, page_number").eq("document_id", documentId).limit(600);
    if (!chunks?.length) return NextResponse.json({ error: "This document has no readable text yet." }, { status: 400 });

    const system = PROMPTS[kind] +
      languageInstruction(normaliseLang(lang)).replace("Keep any section headers and emoji exactly as instructed above.", "Keep the JSON keys in English.");
    const raw = await askJson(system, `STUDY MATERIAL from "${doc.file_name}":\n\n${pickContext(chunks, 16000)}`, { maxTokens: 3000 });
    const result = clean(kind, raw);
    if (!result) return NextResponse.json({ error: "Couldn't make this from the document. Try another one." }, { status: 502 });

    return NextResponse.json({ kind, documentId: doc.id, docName: doc.file_name, result });
  } catch (err) {
    console.error("[study/tools]", err.message);
    return NextResponse.json({ error: "This tool isn't available right now." }, { status: 500 });
  }
}
