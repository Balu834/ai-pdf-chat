import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { askJson, languageInstruction, normaliseLang } from "@/lib/study-ai";
import { studyLimiter } from "@/lib/rate-limit";

export const maxDuration = 60;

// Groups the questions a student asked in the last 7 days into topics, so they
// can see which areas keep coming up as doubts and what to revise.
export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = studyLimiter.check(`report:${user.id}`);
    if (!rl.ok) {
      return NextResponse.json({ error: "Try the report again a little later." }, { status: 429 });
    }

    const { lang } = await req.json().catch(() => ({}));
    const admin = getAdminClient();
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data: rows, error } = await admin
      .from("messages")
      .select("message, document_id, created_at")
      .eq("user_id", user.id)
      .eq("role", "user")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(150);
    if (error) throw error;

    const questions = (rows || []).filter(r => (r.message || "").trim().length > 3);
    if (questions.length < 3) {
      return NextResponse.json({ empty: true, total: questions.length });
    }

    const docIds = [...new Set(questions.map(q => q.document_id).filter(Boolean))];
    const names = new Map();
    if (docIds.length) {
      const { data: docs } = await admin.from("documents").select("id, file_name").in("id", docIds).eq("user_id", user.id);
      for (const d of docs || []) names.set(d.id, d.file_name);
    }

    const list = questions
      .map((q, i) => `${i + 1}. ${(q.message || "").replace(/\s+/g, " ").slice(0, 220)}${names.get(q.document_id) ? `  (from: ${names.get(q.document_id)})` : ""}`)
      .join("\n");

    const system =
      "You help a student review their week. You get the questions they asked about their study material in the last 7 days. " +
      "Group them into at most 5 topics (name each topic the way a teacher would, e.g. \"Newton's laws of motion\"). " +
      "Only count questions that are about study content; ignore greetings and app questions. Return ONLY JSON:\n" +
      '{"summary":"one or two encouraging sentences about the week","topics":[{"name":"...","count":3,"examples":["short question","short question"],"tip":"one sentence on what to revise or practise next"}]}\n' +
      "Sort topics by count, highest first. examples are at most 2 of the student's own questions, shortened. Be specific and honest; do not invent questions." +
      languageInstruction(normaliseLang(lang)).replace("Keep any section headers and emoji exactly as instructed above.", "Keep the JSON keys in English.");

    const result = await askJson(system, `QUESTIONS (${questions.length}):\n${list}`, { maxTokens: 1800, lang: normaliseLang(lang) });
    const topics = (result?.topics || [])
      .filter(t => t && typeof t.name === "string")
      .slice(0, 5)
      .map(t => ({
        name: t.name,
        count: Number.isFinite(t.count) ? Math.max(1, Math.round(t.count)) : 1,
        examples: Array.isArray(t.examples) ? t.examples.filter(e => typeof e === "string").slice(0, 2) : [],
        tip: typeof t.tip === "string" ? t.tip : "",
      }));
    if (!topics.length) {
      return NextResponse.json({ error: "Couldn't build the report right now." }, { status: 502 });
    }

    return NextResponse.json({
      total: questions.length,
      summary: typeof result.summary === "string" ? result.summary : "",
      topics,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[study/weekly-report]", err.message);
    return NextResponse.json({ error: "Couldn't build the report right now." }, { status: 500 });
  }
}
