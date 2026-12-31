import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { readLink, LinkError } from "../lib/fetch-link.js";

const refusal = async (link) => {
  try { await readLink(link); } catch (err) { assert.ok(err instanceof LinkError); return err.message; }
};

test("a YouTube link is refused before anything is sent, with what to do instead", async () => {
  for (const link of [
    "https://www.youtube.com/watch?v=abcdefghijk", "https://youtu.be/abcdefghijk?t=5", "https://m.youtube.com/shorts/abcdefghijk",
    "https://music.youtube.com/playlist?list=1", "https://YOUTUBE.com/@channel", "http://youtube.com", "https://www.youtube-nocookie.com/embed/abcdefghijk",
  ]) assert.match(await refusal(link), /^YouTube videos cannot be added by link\. .*transcript/, link);
});

test("a site that only has the word in its name is not taken for YouTube", async () => {
  // these names end in .invalid, so no such site exists and nothing is reached
  for (const link of ["https://notyoutube.com.invalid/a", "https://youtube.com.notes.invalid/a"]) {
    await assert.rejects(readLink(link), (err) => !/YouTube/.test(err.message));
  }
});

test("something that is no web address is refused", async () => {
  assert.match(await refusal("my notes"), /full web address/);
  assert.match(await refusal("ftp://example.com/a"), /starts with https/);
});

test("no file of the app sends anything to Google's AI", () => {
  for (const dir of ["app", "lib"]) {
    for (const file of fs.readdirSync(new URL(`../${dir}`, import.meta.url), { recursive: true })) {
      if (!/\.(js|mjs|jsx|ts|tsx)$/.test(file)) continue;
      const text = fs.readFileSync(new URL(`../${dir}/${file.replaceAll("\\", "/")}`, import.meta.url), "utf8");
      assert.ok(!/gemini|generativelanguage/i.test(text), `${dir}/${file}`);
    }
  }
});
