import { NextResponse } from "next/server";
import { createAnswer } from "@/lib/answer-model";
import { createClient } from "@/lib/supabase-server-client";
import { getAdminClient } from "@/lib/admin-client";
import { findReadableDocuments } from "@/lib/document-access";
import { looksScanned } from "@/lib/scan-reader";
import { joinChunks, readPdf } from "@/lib/pdf-pages";

export const maxDuration = 60;

// As much of one document as the chat reads whole (lib/answer-model.js)
const MAX_PER_DOC = 40000;

async function getFullText(supabase, doc) {
  try {
    const urlObj = new URL(doc.file_url);
    const pathMatch = urlObj.pathname.match(/\/object\/public\/pdfs\/(.+)$/);
    if (!pathMatch) return null;
    const { data: blob, error } = await supabase.storage.from("pdfs").download(pathMatch[1]);
    if (error || !blob) return null;
    const pdfData = await readPdf(Buffer.from(await blob.arrayBuffer()));
    const text = pdfData.text.replace(/\s+/g, " ").trim() || null;
    // A scan often carries a few words of its own (a scanner app's stamp)
    return looksScanned(pdfData.text, pdfData.numpages) ? (await getSavedText(doc.id)) || text : text;
  } catch {
    return null;
  }
}

// A text file, Word file, photo, web page or scan is stored as pictures of its
// pages, so that PDF holds no words. They are in the text saved at upload,
// read here in order. Call only with a document the user may read.
async function getSavedText(documentId) {
  const { data: chunks } = await getAdminClient()
    .from("document_chunks")
    .select("content")
    .eq("document_id", documentId)
    .order("id", { ascending: true });
  return joinChunks((chunks || []).map((c) => c.content)) || null;
}

export async function POST(req) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { doc1Id, doc2Id } = await req.json();
    if (!doc1Id || !doc2Id) {
      return NextResponse.json({ error: "doc1Id and doc2Id required" }, { status: 400 });
    }
    if (doc1Id === doc2Id) {
      return NextResponse.json({ error: "Select two different documents" }, { status: 400 });
    }

    // Each must be the caller's own or shared with their Team workspace
    const docs = await findReadableDocuments(user.id, [doc1Id, doc2Id]);

    if (docs.length < 2) {
      return NextResponse.json({ error: "Documents not found or access denied" }, { status: 404 });
    }

    const doc1 = docs.find(d => d.id === doc1Id);
    const doc2 = docs.find(d => d.id === doc2Id);

    // Download full text of both documents (not RAG — redline needs complete coverage)
    const [text1, text2] = await Promise.all([
      getFullText(doc1.shared ? getAdminClient() : supabase, doc1).then((t) => t || getSavedText(doc1.id)),
      getFullText(doc2.shared ? getAdminClient() : supabase, doc2).then((t) => t || getSavedText(doc2.id)),
    ]);

    if (!text1 && !text2) {
      return NextResponse.json({ error: "Could not extract text from either document" }, { status: 400 });
    }

    const completion = await createAnswer({
      temperature: 0,
      maxTokens: 4000, // ten changes, each quoting both versions
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are a contract redlining expert. Compare two document versions and identify clause-level changes.\n" +
            "DOCUMENT 1 is always the old version and DOCUMENT 2 is always the new version, even if their names or titles suggest otherwise. " +
            "\"added\" means the text is only in document 2; \"removed\" means it is only in document 1. Word the summary and notes the same way round.\n\n" +
            "Return JSON:\n" +
            "{\n" +
            '  "summary": "One sentence describing the overall nature of changes",\n' +
            '  "changes": [\n' +
            "    {\n" +
            '      "section": "Clause or section name",\n' +
            '      "type": "added" | "removed" | "modified",\n' +
            '      "significance": "high" | "medium" | "low",\n' +
            '      "doc1_text": "text from doc 1, or null if added",\n' +
            '      "doc2_text": "text from doc 2, or null if removed",\n' +
            '      "notes": "brief explanation of what changed and why it matters"\n' +
            "    }\n" +
            "  ]\n" +
            "}\n\n" +
            "Rules:\n" +
            "- Focus on substantive changes — ignore formatting/whitespace.\n" +
            "- Mark significance HIGH if the change affects rights, obligations, money, or liability.\n" +
            "- Limit to 10 most important changes.\n" +
            "- If the documents are not contracts or legal docs, still compare them clause/section by clause/section.\n" +
            "- Never invent content — only use what is in the documents.",
        },
        {
          role: "user",
          content:
            `DOCUMENT 1 — "${doc1.file_name}":\n${text1?.slice(0, MAX_PER_DOC) || "(could not extract)"}\n\n` +
            `---\n\n` +
            `DOCUMENT 2 — "${doc2.file_name}":\n${text2?.slice(0, MAX_PER_DOC) || "(could not extract)"}`,
        },
      ],
    });

    const parsed = JSON.parse(completion.choices[0].message.content);
    // The model sometimes swaps the two labels: the side that has the text decides
    const changes = (parsed.changes ?? []).map((c) =>
      !c.doc1_text === !c.doc2_text ? c : { ...c, type: c.doc1_text ? "removed" : "added" });
    const tooLong = text1?.length > MAX_PER_DOC || text2?.length > MAX_PER_DOC;

    return NextResponse.json({
      doc1: doc1.file_name,
      doc2: doc2.file_name,
      summary: (parsed.summary ?? "") + (tooLong ? " Note: only the first 40,000 characters of each document were compared." : ""),
      changes,
    });
  } catch (err) {
    console.error("[redline]", err.message);
    return NextResponse.json({ error: "Redline failed. Please try again." }, { status: 500 });
  }
}
