import pdf from "pdf-parse";

const CHUNK_SIZE = 800;
const CHUNK_OVERLAP = 100;

// pdf-parse joins pages with a blank line, so the page a piece of text came
// from is lost and every stored chunk ended up as "page 1". Render each page
// the way pdf-parse does and end it with a form feed (\f), the page separator
// chunkByPage splits on.
function renderPage(pageData) {
  return pageData
    .getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false })
    .then((textContent) => {
      let lastY;
      let text = "";
      for (const item of textContent.items) {
        text += (lastY === item.transform[5] || !lastY ? "" : "\n") + item.str;
        lastY = item.transform[5];
      }
      return text + "\f";
    });
}

/**
 * Reads a PDF with pdf-parse. Its pdf.js copies a Node Buffer with
 * `new Buffer()`, Node keeps small copies inside a shared block of memory, and
 * this pdf.js then looks for the PDF's objects from the start of that block:
 * a small file failed with "bad XRef entry". A plain Uint8Array is always
 * copied into memory of its own.
 */
export function readPdf(buffer, options) {
  return pdf(new Uint8Array(buffer), options);
}

/** pdf-parse result whose `text` keeps one \f after every page. */
export function parsePdfWithPages(buffer) {
  return readPdf(buffer, { pagerender: renderPage });
}

// Split a single page's text into overlapping chunks, keeping page_number
function splitPageIntoChunks(pageText, pageNumber) {
  // Split after sentence punctuation that is followed by a space. Matching
  // whole sentences instead dropped any text before a dot with no space after
  // it ("1.35 m", "No.041"), which lost most numeric questions. A run with no
  // such punctuation (a table, a list) is cut every 1600 characters.
  const sentences = pageText.split(/(?<=[.!?])\s+/).flatMap((s) => s.match(/[\s\S]{1,1600}/g) || []);
  const chunks = [];
  let current = "";

  for (const sentence of sentences) {
    if ((current + sentence).length > CHUNK_SIZE && current.length > 50) {
      chunks.push({ content: current.trim(), page_number: pageNumber });
      const words = current.split(" ");
      current = words.slice(-Math.floor(CHUNK_OVERLAP / 5)).join(" ") + " " + sentence;
    } else {
      current += (current ? " " : "") + sentence;
    }
  }
  if (current.trim()) chunks.push({ content: current.trim(), page_number: pageNumber });
  return chunks;
}

/** The text of chunks in reading order, without the words each one repeats from the one before it. */
export function joinChunks(contents) {
  let text = "";
  for (const content of contents) {
    const repeated = content.split(" ").slice(0, CHUNK_OVERLAP / 5).join(" ");
    text += text.endsWith(repeated) ? content.slice(repeated.length) : " " + content;
  }
  return text.trim();
}

/** Page-aware chunks from text whose pages are separated by \f (parsePdfWithPages, or the OCR reader). */
export function chunkByPage(text) {
  const pageChunks = [];
  text.split("\f").forEach((pageText, idx) => {
    // The database cannot store a NUL character: one in a PDF's text made every piece fail to save.
    const cleaned = pageText.replace(/\u0000/g, "").replace(/\s+/g, " ").trim();
    if (cleaned.length < 30) return; // skip blank/near-blank pages
    pageChunks.push(...splitPageIntoChunks(cleaned, idx + 1));
  });
  return pageChunks;
}
