import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument } from "pdf-lib";

// scan-reader.js uses the app's "@/" paths, so it is run here with a stand-in for the AI client.
const source = fs.readFileSync(new URL("../lib/scan-reader.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const body = source.replace(/^import .*$/gm, "").replace(/^export /gm, "");
const load = (create) =>
  new Function("PDFDocument", "getOpenAI", "ANSWER_MODEL", `${body}\nreturn { looksScanned, ocrPdf };`)(
    PDFDocument,
    () => ({ chat: { completions: { create } } }),
    "small-model"
  );
const reply = (content) => ({ choices: [{ message: { content } }] });

// A PDF whose page n is n * 10 points wide, so that a cut-out page tells which one it is.
async function pdfOf(pages) {
  const doc = await PDFDocument.create();
  for (let n = 1; n <= pages; n++) doc.addPage([n * 10, 100]);
  return Buffer.from(await doc.save());
}
async function pageSent(request) {
  const data = request.messages[0].content[0].file.file_data.split(",")[1];
  const doc = await PDFDocument.load(Buffer.from(data, "base64"));
  assert.equal(doc.getPageCount(), 1);
  return doc.getPage(0).getWidth() / 10;
}

test("every page is sent alone and keeps its own number", async () => {
  const { ocrPdf } = load(async (request) => {
    const n = await pageSent(request);
    // late pages answer first, and every page calls itself page 1
    await new Promise((r) => setTimeout(r, (60 - n) % 7));
    return reply(`=== PAGE 1 ===\nThis is the text of sheet ${n}.`);
  });
  const { text, unread } = await ocrPdf(await pdfOf(60), 60);
  const pages = text.split("\f");
  assert.equal(pages.length, 60);
  assert.equal(unread, 0);
  pages.forEach((page, i) => assert.equal(page, `This is the text of sheet ${i + 1}.`));
});

test("only pages in Telugu and its neighbours are read again with the stronger model", async () => {
  const asked = [];
  const { ocrPdf } = load(async (request) => {
    const n = await pageSent(request);
    asked.push(`${n} ${request.model === "small-model" ? "small" : "strong"}`);
    if (n === 2) return reply(request.model === "small-model" ? "కణిజన్య సంయోగం" : "కిరణజన్య సంయోగక్రియ");
    return reply(n === 1 ? "Plants make their own food from light." : "पौधे प्रकाश से भोजन बनाते हैं।");
  });
  const { text, unread } = await ocrPdf(await pdfOf(3), 3);
  const pages = text.split("\f");
  assert.equal(pages[1], "కిరణజన్య సంయోగక్రియ");
  assert.deepEqual(asked.sort(), ["1 small", "2 small", "2 strong", "3 small"]);
});

test("a page that fails is counted and leaves the others in place, and the first reading stays when the stronger model fails", async () => {
  const { ocrPdf } = load(async (request) => {
    const n = await pageSent(request);
    if (n === 1 || request.model !== "small-model") throw new Error("busy");
    return reply(n === 2 ? "కిరణజన్య సంయోగక్రియ పాఠం" : "The third page has this text on it.");
  });
  const { text, unread } = await ocrPdf(await pdfOf(3), 3);
  const pages = text.split("\f");
  assert.deepEqual(pages, ["", "కిరణజన్య సంయోగక్రియ పాఠం", "The third page has this text on it."]);
  assert.equal(unread, 1);
});

test("a PDF without any text gives an empty text, and none of its pages failed", async () => {
  const { ocrPdf } = load(async () => reply("=== PAGE 1 ==="));
  assert.deepEqual(await ocrPdf(await pdfOf(2), 2), { text: "", unread: 0 });
});

test("scans are read by no other AI company", () => {
  assert.ok(!/gemini|generativelanguage/i.test(source));
});
