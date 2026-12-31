import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { cleanList, listQuestions, solveQuestions } from "@/lib/solve-paper";
import { normaliseLang } from "@/lib/study-ai";

// Shared by the signed-in route and (on the demo branch only) the sample page.

function storagePath(fileUrl) {
  try {
    const m = new URL(fileUrl).pathname.match(/\/object\/(?:public|sign)\/pdfs\/(.+)$/);
    return m ? decodeURIComponent(m[1]).split("?")[0] : null;
  } catch { return null; }
}

// Every question costs a reading of the whole file, so books are left out.
const MAX_PAGES = 40;

async function pageCount(pdfBuffer) {
  try {
    return (await PDFDocument.load(pdfBuffer, { ignoreEncryption: true, updateMetadata: false })).getPageCount();
  } catch { return 0; }
}

export async function loadPaper(admin, doc) {
  const { data: chunks } = await admin
    .from("document_chunks").select("content, page_number, id")
    .eq("document_id", doc.id).order("id", { ascending: true }).limit(600);
  const text = (chunks || []).map(c => c.content).join("\n");
  let pdfBuffer = null;
  const path = storagePath(doc.file_url);
  if (path) {
    try {
      const { data: blob } = await admin.storage.from("pdfs").download(path);
      if (blob) pdfBuffer = Buffer.from(await blob.arrayBuffer());
    } catch (err) { console.warn("[solve-paper] download failed:", err.message); }
  }
  return { text, pdfBuffer };
}

export async function handleSolve({ doc, admin, body }) {
  const lang = normaliseLang(body.lang);
  const { text, pdfBuffer } = await loadPaper(admin, doc);
  if (!text && !pdfBuffer) return NextResponse.json({ error: "This document has no readable text yet." }, { status: 400 });

  if (pdfBuffer && (await pageCount(pdfBuffer)) > MAX_PAGES) {
    return NextResponse.json({ error: `Solve this paper works with question papers of up to ${MAX_PAGES} pages. For a longer document, ask your question in the chat.` }, { status: 400 });
  }
  const paper = { pdfBuffer, text };

  if (!body.section) {
    const questions = await listQuestions(paper);
    if (!questions.length) return NextResponse.json({ error: "No numbered questions were found. If this is a question paper, try again in a minute." }, { status: 422 });
    return NextResponse.json({ questions, docName: doc.file_name });
  }

  // The browser keeps the list from the first call and sends it back.
  const questions = cleanList(body.questions);
  const section = String(body.section).toUpperCase();
  const after = Number.isInteger(body.after) && body.after >= 0 ? body.after : 0;
  if (!questions.some(q => q.section === section && q.no > after)) return NextResponse.json({ error: "That section isn't in this paper." }, { status: 400 });

  const result = await solveQuestions({ paper, questions, section, after, lang });
  if (!result) return NextResponse.json({ error: "Couldn't solve this part right now. Try again in a minute." }, { status: 502 });
  return NextResponse.json({ section, after, lang, fromText: !pdfBuffer, ...result });
}

