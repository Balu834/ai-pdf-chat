// Reads the text of a public web page, so a student can study from a link.
// A YouTube link becomes study notes on the video (see "YouTube" below).
//
// The request never goes to a private, local or internal address: not on the
// first hop, not after a redirect. The address that is checked is the address
// that is connected to (the check runs inside the socket's own DNS lookup).

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 12_000;
const MIN_TEXT = 200;

/** An error whose message can be shown to the person. */
export class LinkError extends Error {}

const blocked = new net.BlockList();
for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3],
]) blocked.addSubnet(address, bits, "ipv4");
for (const [address, bits] of [
  ["::", 127], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96], ["2002::", 16],
]) blocked.addSubnet(address, bits, "ipv6");

export function isBlockedAddress(address) {
  const family = net.isIP(address);
  if (!family) return true;
  if (family === 4) return blocked.check(address, "ipv4");
  // An IPv4 address written as IPv6 (::ffff:10.0.0.1) is checked as the IPv4 address it is.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return blocked.check(mapped[1], "ipv4");
  return blocked.check(address, "ipv6");
}

const BLOCKED_MESSAGE = "This address cannot be opened. Use a link to a public web page.";

function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, found) => {
    if (err) return callback(err);
    if (!found.length || found.some((a) => isBlockedAddress(a.address))) return callback(new LinkError(BLOCKED_MESSAGE));
    if (options.all) callback(null, found);
    else callback(null, found[0].address, found[0].family);
  });
}

function decode(buffer, contentType) {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType || "");
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(buffer.subarray(0, 2048).toString("latin1"));
  for (const label of [fromHeader?.[1], fromMeta?.[1], "utf-8"]) {
    if (!label) continue;
    try { return new TextDecoder(label).decode(buffer); } catch { /* unknown label: try the next */ }
  }
  return buffer.toString("utf8");
}

/** One request, no redirect following. Resolves { redirect } or { contentType, body }. */
function getOnce(url) {
  return new Promise((resolve, reject) => {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(host) && isBlockedAddress(host)) return reject(new LinkError(BLOCKED_MESSAGE));

    const req = (url.protocol === "https:" ? https : http).get(url, {
      lookup: publicLookup,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; link-reader)",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
        "Accept-Language": "en,te;q=0.8,hi;q=0.8",
      },
    }, (res) => {
      const status = res.statusCode || 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        clearTimeout(deadline);
        try { return resolve({ redirect: new URL(res.headers.location, url) }); }
        catch { return reject(new LinkError("This link redirects to an address that cannot be opened.")); }
      }
      const fail = (message) => { clearTimeout(deadline); req.destroy(); reject(new LinkError(message)); };
      if (status !== 200) return fail(`The site answered with an error (${status}). Check the link.`);

      const contentType = String(res.headers["content-type"] || "");
      if (/^application\/pdf/i.test(contentType)) return fail("This link is a PDF. Download it, then use Upload file.");
      if (!/^(text\/html|application\/xhtml\+xml|text\/plain)/i.test(contentType)) return fail("This link is not a web page.");

      const encoding = String(res.headers["content-encoding"] || "").toLowerCase();
      const stream = encoding === "gzip" ? res.pipe(zlib.createGunzip())
        : encoding === "deflate" ? res.pipe(zlib.createInflate())
        : encoding === "br" ? res.pipe(zlib.createBrotliDecompress())
        : res;
      const chunks = [];
      let size = 0;
      stream.on("data", (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) return fail("This page is too large to read.");
        chunks.push(chunk);
      });
      stream.on("error", () => fail("This page could not be read."));
      stream.on("end", () => {
        clearTimeout(deadline);
        resolve({ contentType, body: decode(Buffer.concat(chunks), contentType) });
      });
    });
    const deadline = setTimeout(() => req.destroy(new LinkError("The site took too long to answer. Try again.")), TIMEOUT_MS);
    req.on("error", (err) => { clearTimeout(deadline); reject(err); });
  });
}

/** Opens a public web page, following a few redirects, each one checked again. */
export async function fetchPage(input) {
  let url;
  try { url = new URL(input); }
  catch { throw new LinkError("Enter the full web address, for example https://example.com/page"); }

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new LinkError("Use a link that starts with https://");
    if (url.username || url.password || url.port) throw new LinkError(BLOCKED_MESSAGE);
    if (youTubeId(url) !== null) throw new LinkError("This link leads to YouTube. Paste the video's own link instead.");
    const result = await getOnce(url);
    if (!result.redirect) return { ...result, url: url.href };
    url = result.redirect;
  }
  throw new LinkError("This link redirects too many times.");
}

// ── HTML to plain text ──────────────────────────────────────────────────────

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", copy: "©", reg: "®", deg: "°", times: "×", divide: "÷",
  plusmn: "±", minus: "−", le: "≤", ge: "≥", ne: "≠", rarr: "→", larr: "←", sup2: "²", sup3: "³",
  frac12: "½", micro: "µ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", theta: "θ", lambda: "λ",
  mu: "μ", pi: "π", sigma: "σ", omega: "ω", Delta: "Δ", Omega: "Ω", rupee: "₹",
};

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,10});/gi, (whole, name) => {
    if (name[0] !== "#") return ENTITIES[name] ?? whole;
    const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Removes <tag>…</tag> for tags whose content is not markup (script, style). One pass. */
function dropRawText(html, tag) {
  const open = new RegExp(`<${tag}\\b`, "gi");
  const close = new RegExp(`</${tag}\\s*>`, "gi");
  let out = "", from = 0, m;
  while ((m = open.exec(html))) {
    out += html.slice(from, m.index);
    close.lastIndex = m.index;
    if (!close.exec(html)) return out;
    from = open.lastIndex = close.lastIndex;
  }
  return out + html.slice(from);
}

/** Removes page furniture (menus, footers, forms), nesting included. One pass. */
function dropFurniture(html) {
  const tag = /<(\/?)(nav|footer|aside|form|button|select|svg|iframe|canvas|head)\b[^>]*>/gi;
  let out = "", from = 0, depth = 0, m;
  while ((m = tag.exec(html))) {
    if (!m[1]) { if (depth === 0) out += html.slice(from, m.index); depth++; }
    else if (depth > 0 && --depth === 0) from = tag.lastIndex;
  }
  // A tag that never closes would take the rest of the page with it: keep the page as it was.
  return depth === 0 ? out + html.slice(from) : html;
}

// Link boxes around an article: wiki navigation boxes, side columns, category links.
const LINK_BOX = /<(table|div|ul|section|span)\b[^>]*\b(?:role\s*=\s*["']navigation["']|class\s*=\s*["'](?:[^"']*\s)?(?:navbox|vertical-navbox|sidebar|catlinks|mw-editsection)(?:\s[^"']*)?["'])[^>]*>/gi;

/** Removes every element whose opening tag matches, found by counting nested tags of the same name. */
function dropElements(html, opening) {
  let out = "", from = 0, unclosed = 0, first;
  opening.lastIndex = 0;
  while (unclosed < 20 && (first = opening.exec(html))) {
    const tag = new RegExp(`<(/?)${first[1]}\\b[^>]*>`, "gi");
    tag.lastIndex = opening.lastIndex;
    let depth = 1, end = -1, m;
    while ((m = tag.exec(html))) {
      if (!m[1]) depth++;
      else if (--depth === 0) { end = tag.lastIndex; break; }
    }
    if (end < 0) { unclosed++; continue; } // never closes: leave it in place
    out += html.slice(from, first.index);
    from = opening.lastIndex = end;
  }
  return out + html.slice(from);
}

// Containers that hold the article itself on common sites (wikis, blogs, news pages).
const ARTICLE_BOX = /<(div|section|article|main)\b[^>]*\b(?:id|class|itemprop|role)\s*=\s*["'][^"']*\b(?:mw-content-text|entry-content|post-content|post-body|article-body|article-content|articleBody)\b[^"']*["'][^>]*>/i;
const MAIN_BOX = /<(main)\b[^>]*>/i;
const ARTICLE_TAG = /<(article)\b[^>]*>/i;

/** The inside of the first element whose opening tag matches, found by counting nested tags of the same name. */
function elementInside(html, opening) {
  const first = opening.exec(html);
  if (!first) return null;
  const start = first.index + first[0].length;
  const tag = new RegExp(`<(/?)${first[1]}\\b[^>]*>`, "gi");
  tag.lastIndex = start;
  let depth = 1, m;
  while ((m = tag.exec(html))) {
    if (!m[1]) depth++;
    else if (--depth === 0) return html.slice(start, m.index);
  }
  return null;
}

function toText(html) {
  return decodeEntities(
    html
      .replace(/<sup\b[^>]*\breference\b[^>]*>[\s\S]{0,400}?<\/sup>/gi, "")
      // A list item that is only a link is a menu entry, not content.
      .replace(/<li\b[^>]*>\s*<a\b[^>]*>(?:[^<]|<\/?(?:span|b|i|em|strong|bdi)\b[^>]*>){0,300}<\/a>\s*<\/li>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<h[1-6]\b[^>]*>/gi, "\n\n")
      .replace(/<\/(td|th)\s*>/gi, " | ")
      .replace(/<\/(p|div|section|article|ul|ol|h[1-6]|tr|table|blockquote|pre|dd|dt|figcaption|header)\s*>/gi, "\n")
      .replace(/<[^>]*>/g, "")
  )
    .replace(/\[edit\]/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .split("\n").map((line) => line.trim().replace(/\s*\|$/, "")).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The readable title and text of an HTML page. */
export function extractText(html) {
  const titleMatch = /<title\b[^>]*>([\s\S]{0,300}?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : "";

  let body = html.replace(/<!--[\s\S]*?-->/g, "")
    // A ">" inside a quoted attribute would end the tag early for every pattern below: escape it.
    .replace(/<\/?[a-zA-Z](?:[^>"']|"[^"]{0,20000}"|'[^']{0,20000}')*>/g, (tag) =>
      tag.indexOf(">") < tag.length - 1 ? tag.slice(0, -1).replace(/>/g, "&gt;") + ">" : tag);
  for (const tag of ["script", "style", "noscript", "template", "textarea"]) body = dropRawText(body, tag);
  body = dropElements(dropFurniture(body), LINK_BOX);

  // The page's own main part, when it marks one and it holds real text.
  for (const opening of [ARTICLE_BOX, ARTICLE_TAG, MAIN_BOX]) {
    const part = elementInside(body, opening);
    const text = part ? toText(part) : "";
    if (text.length >= 600) return { title, text };
  }
  return { title, text: toText(body) };
}

// ── YouTube ─────────────────────────────────────────────────────────────────
// Google's Gemini API reads a public YouTube link itself (a documented feature,
// in preview, free up to a daily amount of video). Nothing is scraped from
// YouTube here: the link is handed to Google, and what comes back is notes on
// the video, not its transcript.

const NO_VIDEO_READER = "YouTube videos cannot be added by link. On YouTube, open the video's transcript, copy it into a text file and upload that file.";
const VIDEO_TIMEOUT_MS = 60_000;   // one model
const VIDEO_BUDGET_MS = 100_000;   // all models together: the route itself is stopped at 120 s
const VIDEO_PROMPT =
  "Write study notes, in your own words, of everything this video teaches, in the order it is taught.\n" +
  "First line: TITLE: then the topic of the video in at most 10 words.\n" +
  "Then short headings. After each heading put the time it starts in the video, like [12:30]. Under each heading write full sentences " +
  "that explain the idea, with every definition, formula, number, example and step the video gives. Write formulas in plain text.\n" +
  "Explain it as a teacher writing notes would: do not copy the speaker's sentences.\n" +
  "Write in the language the video is spoken in. Add nothing that is not in the video.\n" +
  "If the video has no teaching to take notes from, reply with only: NO LESSON";

/** The video id in a YouTube address; "" for a YouTube address that is not one video; null for any other address. */
export function youTubeId(url) {
  if (!/(^|\.)(youtube\.com|youtu\.be)$/i.test(url.hostname)) return null;
  const id = /(^|\.)youtu\.be$/i.test(url.hostname) ? url.pathname.slice(1).split("/")[0]
    : url.pathname === "/watch" ? url.searchParams.get("v") || ""
    : (/^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname) || [])[1] || "";
  return /^[\w-]{11}$/.test(id) ? id : "";
}

export function isVideoLink(input) {
  try { return youTubeId(new URL(input)) !== null; } catch { return false; }
}

// The answer's text sits in the content of its "model_output" steps.
function videoText(data) {
  const steps = Array.isArray(data?.steps) ? data.steps : [];
  const textOf = (list) => list
    .flatMap((step) => (Array.isArray(step?.content) ? step.content : []))
    .filter((item) => item?.type === "text" && typeof item.text === "string")
    .map((item) => item.text).join("\n").trim();
  return textOf(steps.filter((step) => step?.type === "model_output")) || textOf(steps);
}

async function readYouTube(id) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new LinkError(NO_VIDEO_READER);
  const url = `https://www.youtube.com/watch?v=${id}`;
  const deadline = Date.now() + VIDEO_BUDGET_MS;
  let busy = false;
  let refused = "";   // why Google would not read this video, when it said so

  for (const model of [process.env.GEMINI_TEXT_MODEL, "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean)) {
    const left = deadline - Date.now();
    if (left < 10_000) { busy = true; break; }
    let res;
    try {
      res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: AbortSignal.timeout(Math.min(VIDEO_TIMEOUT_MS, left)),
        body: JSON.stringify({
          model,
          store: false,
          system_instruction: "You write study notes from lesson videos for school and college students.",
          generation_config: { max_output_tokens: 6000 },
          input: [{ type: "video", uri: url }, { type: "text", text: VIDEO_PROMPT }],
        }),
      });
    } catch { busy = true; continue; } // timed out, or the service could not be reached
    if (res.status === 429) { busy = true; continue; }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const reason = String(data?.error?.message || "");
      console.warn(`[fetch-link] video reader ${model} ${res.status}:`, reason.replace(/https?:\/\/\S+/g, "<link>").slice(0, 300));
      if (res.status >= 500) busy = true;   // "experiencing high demand"
      else if (/copyright|recitation/i.test(reason)) refused = "copyright";
      else if (res.status === 403) refused ||= "closed";
      continue;
    }
    const answer = videoText(data);
    if (/^\W*NO LESSON\b/i.test(answer)) throw new LinkError("No lesson was found in this video to take notes from.");
    const titled = /^\W*TITLE:\s*(.+)$/im.exec(answer);
    const notes = (titled ? answer.replace(titled[0], "") : answer).replace(/^#{1,6}\s*/gm, "").replace(/\*\*/g, "").trim();
    if (notes.length < MIN_TEXT) continue;
    return {
      // the model sometimes puts a time mark on the title line too
      title: (titled ? titled[1].replace(/[*#]/g, "").replace(/\[\d{1,2}:\d{2}(?::\d{2})?\]/g, " ").replace(/\s+/g, " ").trim() : "") || "YouTube video",
      text: `Notes written by AI from this video. They are not a word-for-word transcript. Check the video if anything looks off.\n\n${notes}`,
      url,
    };
  }
  const TRANSCRIPT = "You can also copy the video's transcript into a text file and upload that file.";
  throw new LinkError(
    refused === "copyright" ? `Google's video reader refused this video because of copyright, so no notes were made. Try another video. ${TRANSCRIPT}`
    : refused === "closed" ? `This video could not be opened. It may be private, unlisted or restricted. Only public videos work. ${TRANSCRIPT}`
    : busy ? "The video reader is busy, or this video is too long for it. Try again in a minute, or use a shorter video."
    : `This video could not be read. Only public videos work. ${TRANSCRIPT}`);
}

/** A public web page, or notes on a YouTube video, as { title, text, url }. Throws LinkError with a message for the person. */
export async function readLink(input) {
  let asked;
  try { asked = new URL(input); }
  catch { throw new LinkError("Enter the full web address, for example https://example.com/page"); }
  const video = youTubeId(asked);
  if (video === "") throw new LinkError("Paste the link to one YouTube video, not a channel or a playlist.");
  if (video) return readYouTube(video);

  const page = await fetchPage(input);
  const { title, text } = /^text\/plain/i.test(page.contentType) ? { title: "", text: page.body.trim() } : extractText(page.body);
  if (text.length < MIN_TEXT) {
    throw new LinkError("No readable text was found on this page. It may need a sign-in, or it loads its text later. Copy the text into a text file and upload that file.");
  }
  return { title: title || new URL(page.url).hostname, text, url: page.url };
}
