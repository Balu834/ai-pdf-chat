import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { askJson, languageInstruction, mixed, normaliseLang, optionIndex } from "@/lib/study-ai";
import { studyLimiter } from "@/lib/rate-limit";

export const maxDuration = 60;

// Five quick questions from one of the student's own documents.
// It does not count against the free plan's study-set limit.
export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = studyLimiter.check(`quiz:${user.id}`);
    if (!rl.ok) {
      return NextResponse.json({ error: "You've made a lot of quizzes this hour. Try again a little later." }, { status: 429 });
    }

    const { documentId, lang } = await req.json().catch(() => ({}));
    if (!documentId) return NextResponse.json({ error: "documentId required" }, { status: 400 });

    const admin = getAdminClient();
    const { data: doc } = await admin
      .from("documents")
      .select("id, file_name")
      .eq("id", documentId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data: chunks } = await admin
      .from("document_chunks")
      .select("content, page_number")
      .eq("document_id", documentId)
      .limit(400);
    if (!chunks?.length) {
      return NextResponse.json({ error: "This document has no readable text yet." }, { status: 400 });
    }

    // Pick a different spread of pages each time.
    const picked = [...chunks].sort(() => Math.random() - 0.5).slice(0, 8)
      .sort((a, b) => (a.page_number || 0) - (b.page_number || 0));
    const context = picked
      .map(c => `[Page ${c.page_number ?? "?"}] ${c.content}`)
      .join("\n\n")
      .slice(0, 9000);

    const system =
      "You write short practice quizzes for Indian school, intermediate and entrance-exam students from their own study material. " +
      "Write exactly 5 multiple-choice questions using ONLY the material given. Mix recall and understanding. " +
      "Each question has exactly 4 options and one correct answer. Return ONLY JSON in this shape:\n" +
      '{"questions":[{"question":"...","options":["...","...","...","..."],"explanation":"one or two sentences that work out the answer","answer":"the right option, copied exactly from options","page":12}]}\n' +
      "The 4 options are all different. page is the page number from the [Page n] tag the question came from, or null." +
      languageInstruction(normaliseLang(lang)).replace("Keep any section headers and emoji exactly as instructed above.", "Keep the JSON keys in English.");

    const result = await askJson(system, `STUDY MATERIAL from "${doc.file_name}":\n\n${context}`, { maxTokens: 2500, effort: "low", lang: normaliseLang(lang) });
    const questions = (result?.questions || [])
      .filter(q => q && typeof q.question === "string" && Array.isArray(q.options) && q.options.length === 4
        && optionIndex(q.options, q.answer) >= 0)
      .slice(0, 5)
      .map(q => ({ ...q, options: mixed(q.options) }))
      .map(q => ({
        question: q.question,
        options: q.options,
        answer_index: optionIndex(q.options, q.answer),
        explanation: typeof q.explanation === "string" ? q.explanation : "",
        page: Number.isInteger(q.page) ? q.page : null,
      }));

    if (questions.length < 3) {
      return NextResponse.json({ error: "Couldn't make a quiz from this document. Try another one." }, { status: 502 });
    }
    return NextResponse.json({ documentId: doc.id, docName: doc.file_name, questions });
  } catch (err) {
    console.error("[study/daily-quiz]", err.message);
    return NextResponse.json({ error: "Quiz could not be made right now." }, { status: 500 });
  }
}
