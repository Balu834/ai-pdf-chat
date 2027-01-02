// Read the text out of scanned (image-only) PDFs with OpenAI.
//
// pdf-parse only returns text that is stored in the PDF. Scanned notes and
// photographed pages have none, so those uploads used to get no answers.
//
// Every page is sent alone: asked for a long file at once, the model loses
// count of the pages and gives one page's text the number of another.

import { PDFDocument } from "pdf-lib";
import { getOpenAI } from "@/lib/openai-client";
import { ANSWER_MODEL } from "@/lib/answer-model";

// In the Indian scripts from Bengali to Malayalam, Telugu among them,
// ANSWER_MODEL writes other words than the page has. This one does not, at ten
// times the price, so only those pages are read a second time with it.
const SCRIPT_MODEL = "gpt-6.1-terra";
const HARD_SCRIPT = /[\u0980-\u0d7f]{3}/;

const OCR_TIMEOUT_MS = 90_000;
const PAGES_AT_ONCE = 40;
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

async function transcribe(model, bytes, numPages, signal) {
  const res = await getOpenAI().chat.completions.create({
    model,
    reasoning_effort: "none",
    temperature: 0,
    max_completion_tokens: numPages > 1 ? 32_000 : 8_000,
    messages: [{
      role: "user",
      content: [
        { type: "file", file: { filename: "scan.pdf", file_data: `data:application/pdf;base64,${Buffer.from(bytes).toString("base64")}` } },
        {
          type: "text",
          text:
            "This PDF is a scan or photo of study material. Transcribe all readable text exactly as written, page by page, " +
            "in reading order. Keep headings, numbered points, formulas and table rows as plain text. Write fractions like 5/2. " +
            "Do not summarise, translate, explain or add anything. Before the text of each page write a line of the form " +
            `=== PAGE n === where n is the page number (the document has ${numPages} pages). ` +
            "If a page has no readable text, write only its page line.",
        },
      ],
    }],
  }, { signal });
  return res.choices[0]?.message?.content || "";
}

async function readPage(source, index, signal) {
  const single = await PDFDocument.create();
  const [page] = await single.copyPages(source, [index]);
  single.addPage(page);
  const bytes = await single.save();

  let text = await transcribe(ANSWER_MODEL, bytes, 1, signal);
  if (HARD_SCRIPT.test(text)) {
    try {
      text = await transcribe(SCRIPT_MODEL, bytes, 1, signal);
    } catch (err) {
      console.warn(`[OCR] page ${index + 1}: ${SCRIPT_MODEL} failed, keeping the first reading: ${err?.message}`);
    }
  }
  return text.replace(PAGE_MARK, "").trim();
}

/**
 * Read all text from a PDF buffer. `text` has its pages separated by "\f" (the
 * page separator chunkByPage splits on, so page numbers are kept) and is empty
 * when nothing was found. `unread` counts the pages that failed or ran out of time.
 */
export async function ocrPdf(buffer, numPages) {
  const signal = AbortSignal.timeout(OCR_TIMEOUT_MS);
  let text = "";
  let unread = 0;
  let source;
  try {
    source = await PDFDocument.load(buffer, { updateMetadata: false });
  } catch (err) {
    // A PDF locked against changes cannot be cut into pages: read it in one go.
    console.warn(`[OCR] Could not cut the PDF into pages: ${err?.message}`);
  }

  if (source) {
    const pages = new Array(source.getPageCount()).fill("");
    unread = pages.length;
    let next = 0;
    const worker = async () => {
      while (next < pages.length && !signal.aborted) {
        const index = next++;
        try {
          pages[index] = await readPage(source, index, signal);
          unread--;
        } catch (err) {
          console.warn(`[OCR] page ${index + 1} failed: ${err?.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: PAGES_AT_ONCE }, worker));
    console.log(`[OCR] read ${pages.length - unread} of ${pages.length} pages`);
    text = pages.join("\f");
  } else {
    try {
      text = toPageSeparated(await transcribe(ANSWER_MODEL, buffer, numPages || 1, signal));
    } catch (err) {
      unread = numPages || 1;
      console.warn(`[OCR] failed: ${err?.message}`);
    }
  }
  return { text: text.replace(/\s+/g, "").length >= 30 ? text : "", unread };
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
