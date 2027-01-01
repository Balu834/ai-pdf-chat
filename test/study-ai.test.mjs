import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// study-ai.js imports the AI client through the app's "@/" paths, so only the pure functions are taken out here.
const source = fs.readFileSync(new URL("../lib/study-ai.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const take = (name) => {
  const from = source.indexOf(`export function ${name}(`);
  const body = source.slice(from, source.indexOf("\n}\n", from) + 2).replace("export ", "");
  return new Function(`${body}\nreturn ${name};`)();
};
const optionIndex = take("optionIndex");
const mixed = take("mixed");

test("the right option is found by its text", () => {
  assert.equal(optionIndex(["3/13", "1/2", "3/52", "3/26"], "3/26"), 3);
  assert.equal(optionIndex(["జడత్వం", "వేగం", "త్వరణం", "బలం"], " జడత్వం "), 0);
  assert.equal(optionIndex(["4 kg m/s", "2 kg m/s", "25 kg m/s", "0.16 kg m/s"], "2  kg m/s"), 1);
});

test("a question is dropped when the answer is no option, or two options are the same", () => {
  assert.equal(optionIndex(["15", "18", "21", "24"], "12"), -1);
  assert.equal(optionIndex(["15", "18", "18", "24"], "18"), -1);
  assert.equal(optionIndex(["15", "18", "21", "24"], undefined), -1);
});

test("mixing keeps all four options, and the right one does not stay in its place", () => {
  const options = ["15", "18", "21", "24"];
  const places = new Set();
  for (let i = 0; i < 200; i++) {
    const m = mixed(options);
    assert.deepEqual([...m].sort(), options);
    places.add(optionIndex(m, "15"));
  }
  assert.equal(places.size, 4);
});

test("the study tools ask no other AI company", () => {
  assert.ok(!/gemini|generativelanguage/i.test(source));
});

test("the reminder names the chosen language, and English gets none", () => {
  const languageReminder = take("languageReminder");
  assert.match(languageReminder("te"), /Telugu/);
  assert.match(languageReminder("hi"), /Hindi/);
  assert.equal(languageReminder("en"), "");
  assert.equal(languageReminder(undefined), "");
});

test("chat and tutor put the reminder after the student's question", () => {
  for (const route of ["chat", "tutor/chat"]) {
    const code = fs.readFileSync(new URL(`../app/api/${route}/route.js`, import.meta.url), "utf8");
    assert.match(code, /message \+[^;]*languageReminder\(/, route);
  }
});
