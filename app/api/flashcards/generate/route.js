import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { findReadableDocument, pdfSource } from "@/lib/document-access";
import { createAnswer, FALLBACK_MODEL, loadDocumentContext } from "@/lib/answer-model";
import { checkStudyLimit, recordStudySet, STUDY_LIMIT_MESSAGE } from "@/lib/limits";

export const maxDuration = 60;

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const study = await checkStudyLimit(user.id);
    if (study.exceeded) {
      return NextResponse.json({ error: STUDY_LIMIT_MESSAGE, limitExceeded: true }, { status: 403 });
    }

    const { documentId, fileUrl, count = 15 } = await req.json();
    if (!documentId || !fileUrl) {
      return NextResponse.json({ error: "documentId and fileUrl required" }, { status: 400 });
    }

    const safeCount = Math.min(Math.max(parseInt(count) || 15, 5), 20);

    // Verify ownership + get doc name
    const doc = await findReadableDocument(user.id, { id: documentId });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // The whole document when it is small, the closest passages otherwise
    let context = null;
    try {
      context = await loadDocumentContext(supabase, doc.id, "key concepts definitions terms important facts to memorize");
    } catch {}

    // Fallback: parse PDF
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
            context = pdfData.text.replace(/\s+/g, " ").trim().slice(0, 9000);
          }
        }
      } catch {}
    }

    if (!context) {
      return NextResponse.json({ error: "Could not read document content" }, { status: 400 });
    }

    const completion = await createAnswer({
      // As in lib/study-ai.js: Telugu goes to the second model, and it thinks first to get sums right.
      // It also writes every step in "working", which is not shown: cards without their steps were often wrong.
      ...(/[\u0c00-\u0c7f]{3}/.test(context) ? { model: FALLBACK_MODEL } : {}),
      effort: "low",
      maxTokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            `You are an expert flashcard creator for students. Generate exactly ${safeCount} high-quality flashcards from this document.\n\n` +
            `Return ONLY valid JSON:\n` +
            `{\n` +
            `  "flashcards": [\n` +
            `    { "front": "Question or term", "working": "For a sum: every step with its result. Otherwise empty", "back": "Answer or definition" }\n` +
            `  ]\n` +
            `}\n\n` +
            `Rules:\n` +
            `- Front: short question, term, or concept (max 15 words)\n` +
            `- Back: clear concise answer (1-3 sentences max)\n` +
            `- Cover different topics — don't repeat similar cards\n` +
            `- Use ONLY information from the document\n` +
            `- When the back is the result of a sum, it also names the formula or the main step\n` +
            `- Write in the language of the document\n` +
            `- Prioritize: definitions, key facts, important dates/numbers, cause-effect relationships`,
        },
        { role: "user", content: `DOCUMENT:\n${context}` },
      ],
    });

    const parsed = JSON.parse(completion.choices[0].message.content);
    const cards = (parsed.flashcards || []).slice(0, safeCount);

    if (cards.length === 0) {
      return NextResponse.json({ error: "Could not generate flashcards from this document" }, { status: 400 });
    }

    // Delete existing cards for this doc+user (replace with fresh set)
    await supabase
      .from("flashcards")
      .delete()
      .eq("user_id", user.id)
      .eq("document_id", documentId);

    // Insert new cards
    const rows = cards.map(c => ({
      user_id:     user.id,
      document_id: documentId,
      doc_name:    doc.file_name.replace(/\.pdf$/i, ""),
      front:       c.front,
      back:        c.back,
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from("flashcards")
      .insert(rows)
      .select("id, front, back, next_review, interval_days, ease_factor, reps");

    if (insertErr) throw new Error(insertErr.message);

    if (study.plan === "free") await recordStudySet(user.id, study.count);

    return NextResponse.json({ flashcards: inserted, count: inserted.length });
  } catch (err) {
    console.error("[flashcards/generate]", err.message);
    return NextResponse.json({ error: "Flashcard generation failed" }, { status: 500 });
  }
}
