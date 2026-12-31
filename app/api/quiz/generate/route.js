import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { findReadableDocument, pdfSource } from "@/lib/document-access";
import { createAnswer, FALLBACK_MODEL, loadDocumentContext } from "@/lib/answer-model";
import { optionIndex } from "@/lib/study-ai";
import { checkStudyLimit, recordStudySet, STUDY_LIMIT_MESSAGE } from "@/lib/limits";

export const maxDuration = 60;

const mixed = (options) =>
  options.map(o => [Math.random(), String(o)]).sort((a, b) => a[0] - b[0]).map(([, o]) => o);

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const study = await checkStudyLimit(user.id);
    if (study.exceeded) {
      return NextResponse.json({ error: STUDY_LIMIT_MESSAGE, limitExceeded: true }, { status: 403 });
    }

    const { documentId, fileUrl, difficulty = "medium", count = 10 } = await req.json();
    if (!documentId || !fileUrl) {
      return NextResponse.json({ error: "documentId and fileUrl required" }, { status: 400 });
    }

    const safeCount = Math.min(Math.max(parseInt(count) || 10, 5), 15);

    // Verify ownership
    const doc = await findReadableDocument(user.id, { id: documentId });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // The whole document when it is small, the closest passages otherwise
    let context = null;
    try {
      context = await loadDocumentContext(supabase, doc.id, "important concepts key facts definitions exam questions topics");
    } catch {}

    // Fallback: parse PDF directly
    if (!context) {
      try {
        const source = pdfSource(doc, supabase, fileUrl);
        const urlObj = new URL(source.url);
        const pathMatch = urlObj.pathname.match(/\/object\/public\/pdfs\/(.+)$/);
        if (pathMatch) {
          const { data: blob } = await source.storage.from("pdfs").download(pathMatch[1]);
          if (blob) {
            const pdfParse = (await import("@/lib/pdf-pages")).readPdf;
            const buf = Buffer.from(await blob.arrayBuffer());
            const pdfData = await pdfParse(buf);
            context = pdfData.text.replace(/\s+/g, " ").trim().slice(0, 8000);
          }
        }
      } catch {}
    }

    if (!context) {
      return NextResponse.json({ error: "Could not read document content" }, { status: 400 });
    }

    const difficultyGuide = {
      easy:   "straightforward recall questions, simple definitions, basic facts",
      medium: "application and understanding questions, cause-effect, compare-contrast",
      hard:   "analysis, inference, multi-step reasoning, edge cases and exceptions",
    }[difficulty] || "application and understanding questions";

    const completion = await createAnswer({
      // As in lib/study-ai.js: the usual model slips into other letters in Telugu.
      ...(/[\u0c00-\u0c7f]{3}/.test(context) ? { model: FALLBACK_MODEL } : {}),
      // It thinks, then works out the answer, and only then writes the options. When it wrote the
      // options first, it often marked a wrong one in maths, or the right result was not among them.
      effort: "low",
      maxTokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            `You are an expert exam question generator. Generate exactly ${safeCount} MCQ questions at ${difficulty} difficulty (${difficultyGuide}).\n\n` +
            `Return ONLY valid JSON:\n` +
            `{\n` +
            `  "questions": [\n` +
            `    {\n` +
            `      "question": "Clear question text",\n` +
            `      "explanation": "Work out the answer in 1-2 short sentences",\n` +
            `      "answer": "The right answer, short",\n` +
            `      "options": ["the answer, copied exactly", "wrong option", "wrong option", "wrong option"],\n` +
            `      "topic": "Topic or concept being tested"\n` +
            `    }\n` +
            `  ]\n` +
            `}\n\n` +
            `Rules:\n` +
            `- Every question must have exactly 4 different options, without letters or numbers in front\n` +
            `- Only one correct answer per question. No option may speak of other options, such as "all of the above"\n` +
            `- Write in the language of the document\n` +
            `- Use ONLY information from the document\n` +
            `- Do not repeat questions\n` +
            `- Mix topics across the document`,
        },
        { role: "user", content: `DOCUMENT:\n${context}` },
      ],
    });

    const parsed = JSON.parse(completion.choices[0].message.content);
    // The screen marks the option whose text is the answer, so a question without one is dropped.
    // The model writes the right option first, so the order is mixed here.
    const questions = (parsed.questions || [])
      .filter(q => q && Array.isArray(q.options) && q.options.length === 4 && optionIndex(q.options, q.answer) >= 0)
      .slice(0, safeCount)
      .map(q => ({ ...q, options: mixed(q.options), answer: String(q.options[optionIndex(q.options, q.answer)]) }));

    if (questions.length === 0) {
      return NextResponse.json({ error: "Could not generate questions from this document" }, { status: 400 });
    }

    if (study.plan === "free") await recordStudySet(user.id, study.count);

    return NextResponse.json({ questions, difficulty, count: questions.length });
  } catch (err) {
    console.error("[quiz/generate] Error:", err.message);
    return NextResponse.json({ error: "Quiz generation failed" }, { status: 500 });
  }
}
