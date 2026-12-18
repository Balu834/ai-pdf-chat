import { NextResponse } from "next/server";
import { detectSections, solveBatch } from "@/lib/solve-paper";
import { normaliseLang } from "@/lib/study-ai";

// Shared by the signed-in route and (on the demo branch only) the sample page.

function storagePath(fileUrl) {
  try {
    const m = new URL(fileUrl).pathname.match(/\/object\/(?:public|sign)\/pdfs\/(.+)$/);
    return m ? decodeURIComponent(m[1]).split("?")[0] : null;
  } catch { return null; }
}

export async function loadPaper(admin, doc, withPdf) {
  const { data: chunks } = await admin
    .from("document_chunks").select("content, page_number, id")
    .eq("document_id", doc.id).order("id", { ascending: true }).limit(600);
  const text = (chunks || []).map(c => c.content).join("\n");
  let pdfBuffer = null;
  const path = storagePath(doc.file_url);
  if (withPdf && path) {
    try {
      const { data: blob } = await admin.storage.from("pdfs").download(path);
      if (blob) pdfBuffer = Buffer.from(await blob.arrayBuffer());
    } catch (err) { console.warn("[solve-paper] download failed:", err.message); }
  }
  return { text, pdfBuffer };
}

export async function handleSolve({ doc, admin, body }) {
  const lang = normaliseLang(body.lang);
  const { text, pdfBuffer } = await loadPaper(admin, doc, !!body.section);
  if (!text && !pdfBuffer) return NextResponse.json({ error: "This document has no readable text yet." }, { status: 400 });

  const sections = detectSections(text);
  if (!body.section) return NextResponse.json({ sections, docName: doc.file_name });

  const section = String(body.section).toUpperCase();
  if (!sections.includes(section)) return NextResponse.json({ error: "That section isn't in this paper." }, { status: 400 });
  const after = Number.isInteger(body.after) && body.after >= 0 ? body.after : 0;

  const result = await solveBatch({ pdfBuffer, text, fileName: doc.file_name, section, after, lang, budgetMs: 112_000 });
  if (!result) return NextResponse.json({ error: "Couldn't solve this part right now. Try again in a minute." }, { status: 502 });
  return NextResponse.json({ sections, section, after, lang, ...result });
}

