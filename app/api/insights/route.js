import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server-client";
import { getOpenAI } from "@/lib/openai-client";
import { createAnswer } from "@/lib/answer-model";
import { getAdminClient } from "@/lib/admin-client";
import { findReadableDocument, pdfSource } from "@/lib/document-access";

// Insights are saved once per document. The database lets only the document's
// owner read and write them, so for a teammate's shared document the server
// does it, after the access check.
const insightsStore = (doc, supabase) => (doc.shared ? getAdminClient() : supabase);

// PDF parsing + OpenAI can exceed the default 10s limit on Vercel Hobby.
export const maxDuration = 60;

export async function GET(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json(null, { status: 401 });

    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get("documentId");
    if (!documentId) return NextResponse.json(null);

    const doc = await findReadableDocument(user.id, { id: documentId });
    if (!doc) return NextResponse.json(null);

    const { data, error } = await insightsStore(doc, supabase)
      .from("insights")
      .select("summary, key_points, suggested_questions")
      .eq("document_id", documentId)
      .maybeSingle();

    if (error) {
      return NextResponse.json(null);
    }

    return NextResponse.json(data || null);
  } catch {
    return NextResponse.json(null);
  }
}

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { documentId, fileUrl } = await req.json();
    if (!documentId || !fileUrl) {
      return NextResponse.json({ error: "documentId and fileUrl required" }, { status: 400 });
    }

    // The caller's own document, or one shared with their Team workspace
    const doc = await findReadableDocument(user.id, { id: documentId });
    if (!doc) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Return cached insights if they exist
    const { data: existing } = await insightsStore(doc, supabase)
      .from("insights")
      .select("summary, key_points, suggested_questions")
      .eq("document_id", documentId)
      .maybeSingle();
    if (existing?.summary) return NextResponse.json(existing);

    // Build context: try RAG chunks first
    let context = null;
    try {
      const embeddingRes = await getOpenAI().embeddings.create({
        model: "text-embedding-3-small",
        input: "document overview summary key points important information",
      });
      const { data: chunks } = await supabase.rpc("match_document_chunks", {
        query_embedding: embeddingRes.data[0].embedding,
        match_document_id: documentId,
        match_count: 8,
      });
      if (chunks?.length > 0) {
        context = chunks.map((c, i) => `[${i + 1}] ${c.content}`).join("\n\n").slice(0, 6000);
      }
    } catch {}

    // Fallback: download PDF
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
            context = pdfData.text.replace(/\s+/g, " ").trim().slice(0, 6000);
          }
        }
      } catch {}
    }

    if (!context) {
      return NextResponse.json({ error: "Could not read document content" }, { status: 400 });
    }

    // Generate insights with OpenAI
    const completion = await createAnswer({
      temperature: 0.2,
      maxTokens: 700,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'Analyze this document and return JSON:\n' +
            '{\n' +
            '  "summary": "2-3 sentence overview of the document",\n' +
            '  "key_points": ["point 1", "point 2", "point 3", "point 4", "point 5"],\n' +
            '  "suggested_questions": ["question 1", "question 2", "question 3", "question 4"]\n' +
            '}\n' +
            'Be concise and accurate. Use only information from the document.',
        },
        { role: "user", content: `DOCUMENT:\n${context}` },
      ],
    });

    const parsed = JSON.parse(completion.choices[0].message.content);

    // Store insights (upsert in case of retry)
    await insightsStore(doc, supabase).from("insights").upsert({
      document_id: documentId,
      summary: parsed.summary || "",
      key_points: parsed.key_points || [],
      suggested_questions: parsed.suggested_questions || [],
    });

    return NextResponse.json({
      summary: parsed.summary || "",
      key_points: parsed.key_points || [],
      suggested_questions: parsed.suggested_questions || [],
    });
  } catch (err) {
    console.error("[insights] Error:", err.message);
    return NextResponse.json({ error: "Insights generation failed" }, { status: 500 });
  }
}
