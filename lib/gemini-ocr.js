// Read the text out of scanned (image-only) PDFs with Google Gemini.
//
// pdf-parse only returns text that is stored in the PDF. Scanned notes and
// photographed pages have none, so those uploads used to get no answers.
// Gemini accepts a PDF directly and can read the text on each page.
//
// Turned on only when GEMINI_API_KEY is set in the environment. Without it,
// every function here returns null and uploads behave exactly as before.

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const OCR_TIMEOUT_MS = 45_000;
const MAX_INLINE_BYTES = 18 * 1024 * 1024; // Gemini inline request limit is 20 MB
const PAGE_MARK = /^=+\s*PAGE\s+(\d+)\s*=+\s*$/gim;

/**
 * True when pdf-parse found too little text for the number of pages,
 * which is what a scanned or image-only PDF looks like.
 */
export function looksScanned(text, numPages) {
  const chars = (text || "").replace(/\s+/g, "").length;
  const pages = Math.max(1, numPages || 1);
  return chars < 50 || chars / pages < 40;
}

export function ocrAvailable() {
  return !!process.env.GEMINI_API_KEY;
}

/**
 * Read all text from a PDF buffer with Gemini.
 * Returns a string with pages separated by "\f" (the same separator pdf-parse
 * uses, so the existing page-aware chunking keeps page numbers), or null.
 */
export async function ocrPdf(buffer, numPages) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !buffer || buffer.length === 0) return null;
  if (buffer.length > MAX_INLINE_BYTES) {
    console.warn(`[OCR] PDF is ${(buffer.length / 1048576).toFixed(1)} MB, above the inline limit; skipping OCR`);
    return null;
  }

  const models = [process.env.GEMINI_OCR_MODEL, "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean);
  const prompt =
    "This PDF is a scan or photo of study material. Transcribe all readable text exactly as written, page by page, " +
    "in reading order. Keep headings, numbered points, formulas and table rows as plain text. Do not summarise, " +
    "translate, explain or add anything. Before the text of each page write a line of the form === PAGE n === " +
    "where n is the page number" + (numPages ? ` (the document has ${numPages} pages)` : "") + ". " +
    "If a page has no readable text, write only its page line.";

  const body = JSON.stringify({
    contents: [{
      role: "user",
      parts: [
        { inline_data: { mime_type: "application/pdf", data: buffer.toString("base64") } },
        { text: prompt },
      ],
    }],
    generationConfig: { temperature: 0, maxOutputTokens: 65536 },
  });

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), OCR_TIMEOUT_MS);
    try {
      const res = await fetch(`${GEMINI_URL}/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        console.warn(`[OCR] ${model} returned HTTP ${res.status}`);
        continue;
      }
      const data = await res.json();
      const raw = (data?.candidates?.[0]?.content?.parts || [])
        .map(p => (typeof p.text === "string" ? p.text : ""))
        .join("");
      const text = toPageSeparated(raw);
      if (text.replace(/\s+/g, "").length >= 30) {
        console.log(`[OCR] ${model} read ${text.length} chars`);
        return text;
      }
      console.warn(`[OCR] ${model} returned almost no text`);
    } catch (err) {
      console.warn(`[OCR] ${model} failed: ${err?.name === "AbortError" ? "timed out" : err?.message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

// Turn "=== PAGE n ===" markers into "\f"-separated pages, placing each page's
// text at its own index so page numbers line up with the original PDF.
function toPageSeparated(raw) {
  if (!raw) return "";
  const marks = [...raw.matchAll(PAGE_MARK)];
  if (marks.length === 0) return raw.trim();
  const pages = [];
  marks.forEach((m, i) => {
    const n = parseInt(m[1], 10);
    const start = m.index + m[0].length;
    const end = i + 1 < marks.length ? marks[i + 1].index : raw.length;
    const idx = Number.isFinite(n) && n >= 1 && n <= 2000 ? n - 1 : pages.length;
    pages[idx] = ((pages[idx] || "") + "\n" + raw.slice(start, end)).trim();
  });
  for (let i = 0; i < pages.length; i++) if (pages[i] === undefined) pages[i] = "";
  return pages.join("\f");
}
