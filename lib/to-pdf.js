// Turns photos, Word files and text files into a PDF in the browser, so the
// reader, page numbers and study tools keep working on one file type.
// A photo becomes one page. Word and text files are set as pages of text, and
// that text is returned too (pages joined by \f) so the server can store it
// exactly instead of reading it back off the page images.

const A4_PT = { w: 595, h: 842 };
const PAGE_PX = { w: 1240, h: 1754 }; // A4 at 150 dpi
const MARGIN_PX = 96;
const LINE_PX = 42;
const FONT = '27px "Noto Sans", "Nirmala UI", "Segoe UI", system-ui, sans-serif';
const MAX_TEXT_PAGES = 60;
const MAX_PHOTOS = 30;
// Vercel refuses request bodies over 4.5 MB.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export const UPLOAD_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,.docx,.txt,.md";

const encoder = new TextEncoder();

function kindOf(file) {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (/^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/.test(name)) return "image";
  if (name.endsWith(".docx")) return "docx";
  if (file.type === "text/plain" || /\.(txt|md)$/.test(name)) return "text";
  return null;
}

const baseName = (name) => name.replace(/\.[^.]+$/, "") || "Document";

// ── PDF writer: one image per page ──────────────────────────────────────────

function buildPdf(pages) {
  const parts = [];
  const offsets = [];
  let length = 0;
  const push = (x) => {
    const bytes = typeof x === "string" ? encoder.encode(x) : x;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (n, dict, stream) => {
    offsets[n] = length;
    push(`${n} 0 obj\n${dict}\n`);
    if (stream) {
      push("stream\n");
      push(stream);
      push("\nendstream\n");
    }
    push("endobj\n");
  };

  push("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  pages.forEach((page, i) => {
    const n = 3 + i * 3;
    const draw = encoder.encode(`q ${page.w} 0 0 ${page.h} 0 0 cm /Im0 Do Q`);
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.w} ${page.h}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(n + 1, `<< /Length ${draw.length} >>`, draw);
    object(
      n + 2,
      `<< /Type /XObject /Subtype /Image /Width ${page.pxW} /Height ${page.pxH} /ColorSpace /${page.gray ? "DeviceGray" : "DeviceRGB"} /BitsPerComponent ${page.bits || 8} /Filter /${page.filter} /Length ${page.bytes.length} >>`,
      page.bytes
    );
  });

  const xrefAt = length;
  const count = 3 + pages.length * 3;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

// ── Photos ──────────────────────────────────────────────────────────────────

async function photoPage(file, maxSide, quality) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`Could not open the photo "${file.name}". Use a JPG or PNG photo.`);
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  return {
    w: A4_PT.w,
    h: Math.round((A4_PT.w * canvas.height) / canvas.width),
    pxW: canvas.width,
    pxH: canvas.height,
    gray: false,
    filter: "DCTDecode",
    bytes: new Uint8Array(await blob.arrayBuffer()),
  };
}

async function photosToPdf(files) {
  if (files.length > MAX_PHOTOS) throw new Error(`Upload up to ${MAX_PHOTOS} photos at a time.`);
  // Second pass at a smaller size when the first is too big for one upload.
  for (const [maxSide, quality] of [[1600, 0.75], [1150, 0.6]]) {
    const pages = [];
    for (const file of files) pages.push(await photoPage(file, maxSide, quality));
    const pdf = buildPdf(pages);
    if (pdf.size <= MAX_UPLOAD_BYTES) return pdf;
  }
  throw new Error("These photos are too large to upload together. Upload fewer photos at a time.");
}

// ── Text pages ──────────────────────────────────────────────────────────────

function wrapLines(ctx, text) {
  const maxWidth = PAGE_PX.w - 2 * MARGIN_PX;
  const fits = (s) => ctx.measureText(s).width <= maxWidth;
  const lines = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n")) {
    let line = "";
    for (const piece of paragraph.split(/(\s+)/)) {
      if (fits(line + piece)) {
        line += piece;
        continue;
      }
      if (line.trim()) lines.push(line.trimEnd());
      line = piece.trimStart();
      while (!fits(line)) {
        // one "word" wider than the page: cut it where it stops fitting
        let n = Math.max(1, line.length - 1);
        while (n > 1 && !fits(line.slice(0, n))) n--;
        lines.push(line.slice(0, n));
        line = line.slice(n);
      }
    }
    lines.push(line.trimEnd());
  }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  return lines;
}

async function textPage(lines) {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE_PX.w;
  canvas.height = PAGE_PX.h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#111";
  ctx.font = FONT;
  ctx.textBaseline = "top";
  lines.forEach((line, i) => ctx.fillText(line, MARGIN_PX, MARGIN_PX + i * LINE_PX));

  // Four grey levels, four pixels to a byte: a quarter of the size of 8-bit
  // grey and still smooth enough to read. PAGE_PX.w is a multiple of 4, so
  // every row ends on a byte boundary as PDF requires.
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const gray = new Uint8Array((canvas.width * canvas.height) / 4);
  for (let i = 0; i < canvas.width * canvas.height; i++) {
    const level = (rgba[i * 4] * 77 + rgba[i * 4 + 1] * 150 + rgba[i * 4 + 2] * 29) >> 14;
    gray[i >> 2] |= level << (6 - (i & 3) * 2);
  }
  const packed = await new Response(new Blob([gray]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
  return { w: A4_PT.w, h: A4_PT.h, pxW: canvas.width, pxH: canvas.height, gray: true, bits: 2, filter: "FlateDecode", bytes: new Uint8Array(packed) };
}

async function textToPdf(text, isWebPage = false) {
  if (!text.trim()) throw new Error("This file has no text in it.");
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = FONT;
  const lines = wrapLines(measure, text);
  const perPage = Math.floor((PAGE_PX.h - 2 * MARGIN_PX) / LINE_PX);
  const pageCount = Math.ceil(lines.length / perPage);
  if (pageCount > MAX_TEXT_PAGES) {
    throw new Error(isWebPage
      ? `This page is about ${pageCount} pages long. Web pages can be up to ${MAX_TEXT_PAGES} pages. In your browser, print the page to a PDF and upload that.`
      : `This file is about ${pageCount} pages long. Word and text files can be up to ${MAX_TEXT_PAGES} pages; split it, or save it as a PDF and upload that.`);
  }
  const pages = [];
  const pagesText = [];
  for (let p = 0; p < pageCount; p++) {
    const pageLines = lines.slice(p * perPage, (p + 1) * perPage);
    pages.push(await textPage(pageLines));
    pagesText.push(pageLines.join("\n"));
  }
  const pdf = buildPdf(pages);
  if (pdf.size > MAX_UPLOAD_BYTES) throw new Error("This file is too large to upload. Split it, or save it as a PDF and upload that.");
  return { pdf, pagesText: pagesText.join("\f") };
}

// ── Word (.docx): a zip whose word/document.xml holds the text ──────────────

async function unzipEntry(bytes, wanted) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) return null;
    const method = view.getUint16(at + 10, true);
    const packedSize = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (name === wanted) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = bytes.subarray(start, start + packedSize);
      if (method === 0) return packed;
      if (method !== 8) return null;
      return new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

// Text of one paragraph or table cell: the w:t / m:t runs, with tabs and line breaks.
function runText(node) {
  let text = "";
  for (const el of node.getElementsByTagName("*")) {
    if (el.localName === "t") text += el.textContent;
    else if (el.localName === "p" && text) text += " "; // a new paragraph inside a table cell
    else if (el.localName === "tab") text += "\t";
    else if (el.localName === "br" || el.localName === "cr") text += "\n";
  }
  return text;
}

async function docxToText(file) {
  const unreadable = new Error("This Word file could not be read. Save it again as .docx, or save it as a PDF and upload that.");
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot open Word files here. Save the file as a PDF and upload that.");
  }
  let xml;
  try {
    xml = await unzipEntry(new Uint8Array(await file.arrayBuffer()), "word/document.xml");
  } catch {
    throw unreadable;
  }
  if (!xml) throw unreadable;
  const body = new DOMParser().parseFromString(new TextDecoder().decode(xml), "application/xml").getElementsByTagName("w:body")[0];
  if (!body) throw unreadable;
  const blocks = [];
  for (const block of body.children) {
    if (block.localName === "p") {
      blocks.push(runText(block));
    } else if (block.localName === "tbl") {
      for (const row of block.getElementsByTagName("w:tr")) {
        blocks.push([...row.getElementsByTagName("w:tc")].map((cell) => runText(cell).trim()).join(" | "));
      }
      blocks.push("");
    }
  }
  return blocks.join("\n");
}

// ── Entry point ─────────────────────────────────────────────────────────────

/**
 * Takes the files a person picked and returns { file, pagesText } for /api/upload.
 * `file` is always a PDF. `pagesText` is set only for Word and text files.
 * Throws an Error whose message can be shown to the person.
 */
export async function prepareUpload(files) {
  const kinds = files.map(kindOf);
  if (kinds.includes(null)) {
    throw new Error("This file type is not supported. Upload a PDF, photos (JPG or PNG), a Word file (.docx) or a text file.");
  }
  if (kinds.every((k) => k === "image")) {
    const name = files.length === 1 ? baseName(files[0].name) : `${baseName(files[0].name)} and ${files.length - 1} more photo${files.length === 2 ? "" : "s"}`;
    return { file: new File([await photosToPdf(files)], `${name}.pdf`, { type: "application/pdf" }), pagesText: null };
  }
  if (files.length > 1) throw new Error("Upload one file at a time, or several photos together.");
  if (kinds[0] === "pdf") return { file: files[0], pagesText: null };

  const text = kinds[0] === "docx" ? await docxToText(files[0]) : await files[0].text();
  const { pdf, pagesText } = await textToPdf(text);
  return { file: new File([pdf], `${baseName(files[0].name)}.pdf`, { type: "application/pdf" }), pagesText };
}

/** A web page read by /api/fetch-link ({ title, text, url }) as the same { file, pagesText }. */
export async function prepareLink(page) {
  const name = String(page.title || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Web page";
  let source = page.url;
  try { source = decodeURI(page.url); } catch { /* keep the address as it came */ }
  const { pdf, pagesText } = await textToPdf(`${name}\nSource: ${source}\n\n${page.text}`, true);
  return { file: new File([pdf], `${name}.pdf`, { type: "application/pdf" }), pagesText };
}
