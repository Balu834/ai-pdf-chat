"use client";

// Chapter tools on the dashboard: pick a document and get a mind map,
// a formula sheet, likely exam questions, a CBSE-style competency set or a spoken lesson. Results are kept in the browser,
// so opening a tool again for the same document costs nothing on the server.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./chapter-tools.css";

interface Doc { id: string; file_name: string; file_url: string; created_at: string }
type Kind = "mindmap" | "formulas" | "questions" | "competency" | "lesson";
interface Branch { label: string; page: number | null; children: string[] }
interface MindMap { center: string; branches: Branch[] }
interface Formula { name: string; formula: string; meaning: string; page: number | null }
interface Sheet { title: string; items: Formula[] }
interface Q { q: string; type: "short" | "long" | "numerical"; marks: number | null; answer: string; page: number | null }
interface Questions { questions: Q[] }
interface Mcq { q: string; options: string[]; answer: number; why: string; page: number | null }
interface Ar { assertion: string; reason: string; answer: "A" | "B" | "C" | "D"; why: string; page: number | null }
interface CasePart { q: string; marks: number; answer: string }
interface Case { title: string; passage: string; page: number | null; parts: CasePart[] }
interface Explain { q: string; marks: number; points: string[]; page: number | null }
export interface Competency { title: string; mcq: Mcq[]; ar: Ar[]; cases: Case[]; explain: Explain[] }
interface Slide { heading: string; points: string[]; say: string; page: number | null }
interface Lesson { title: string; slides: Slide[] }
type Result = MindMap | Sheet | Questions | Competency | Lesson;

const TABS: { kind: Kind; label: string; blurb: string; cta: string }[] = [
  { kind: "mindmap",   label: "Mind map",        blurb: "The whole chapter on one screen, with the page for each idea.", cta: "Draw the mind map" },
  { kind: "formulas",  label: "Formula sheet",   blurb: "Every formula, law and definition in one place for last-minute revision.", cta: "Make the formula sheet" },
  { kind: "questions", label: "Likely exam questions", blurb: "Questions the way board and entrance exams ask them, with model answers.", cta: "Find likely questions" },
  { kind: "competency", label: "Competency questions", blurb: "A CBSE-style practice set: real-life MCQs, assertion and reason, case-based and think-and-explain questions, with an answer key and marking points.", cta: "Make the practice set" },
  { kind: "lesson",    label: "Audio lesson", blurb: "A short lesson on this chapter, shown as slides and read aloud by your device's own voice.", cta: "Make the lesson" },
];
const COLORS = ["#F97316", "#3B82F6", "#8B5CF6", "#10B981", "#EC4899", "#EAB308"];

const shortName = (n: string) => n.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
const cacheKey = (docId: string, kind: Kind, lang: string) => `ix_tool_${kind}_${lang}_${docId}`;

function wrap(text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max) {
      if (cur) out.push(cur);
      cur = w;
      if (out.length === lines) break;
    } else cur = (cur + " " + w).trim();
  }
  if (out.length < lines && cur) out.push(cur);
  if (out.length === lines && words.join(" ").length > out.join(" ").length) {
    out[lines - 1] = out[lines - 1].slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }
  return out.slice(0, lines);
}
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

/* ── Mind map drawing ────────────────────────────────────── */
function MindMapSvg({ map }: { map: MindMap }) {
  const W = 960, H = 560, cx = W / 2, cy = H / 2, rx = 318, ry = 178;
  const n = map.branches.length;
  const nodes = map.branches.map((b, i) => {
    const a = (-90 + (i * 360) / n) * (Math.PI / 180);
    const x = cx + rx * Math.cos(a);
    const y = cy + ry * Math.sin(a);
    const title = wrap(b.label, 24, 2);
    const kids = b.children.slice(0, 4);
    const w = 210;
    const h = 16 + title.length * 17 + (kids.length ? 8 + kids.length * 17 : 0) + (b.page ? 4 : 0);
    return { b, x, y, w, h, title, kids, color: COLORS[i % COLORS.length] };
  });
  const centerLines = wrap(map.center, 16, 3);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="ct-map-svg" role="img" aria-label={`Mind map of ${map.center}`}>
      {nodes.map((nd, i) => {
        const mx = (cx + nd.x) / 2, my = (cy + nd.y) / 2 - 18;
        return <path key={`l${i}`} d={`M ${cx} ${cy} Q ${mx} ${my} ${nd.x} ${nd.y}`} stroke={nd.color} strokeWidth="3" fill="none" opacity=".55" strokeLinecap="round" />;
      })}
      <circle cx={cx} cy={cy} r="78" className="ct-map-center" />
      {centerLines.map((l, i) => (
        <text key={i} x={cx} y={cy + (i - (centerLines.length - 1) / 2) * 20 + 6} textAnchor="middle" className="ct-map-center-text">{l}</text>
      ))}
      {nodes.map((nd, i) => {
        const left = nd.x - nd.w / 2, top = nd.y - nd.h / 2;
        let y = top + 22;
        return (
          <g key={`n${i}`}>
            <rect x={left} y={top} width={nd.w} height={nd.h} rx="14" className="ct-map-node" stroke={nd.color} />
            <rect x={left} y={top} width="6" height={nd.h} rx="3" fill={nd.color} />
            {nd.title.map((t, j) => {
              const el = <text key={`t${j}`} x={left + 18} y={y} className="ct-map-title">{t}</text>;
              y += 17;
              return el;
            })}
            {nd.kids.length > 0 && (() => { y += 6; return null; })()}
            {nd.kids.map((k, j) => {
              const el = (
                <g key={`k${j}`}>
                  <circle cx={left + 21} cy={y - 4} r="2.6" fill={nd.color} />
                  <text x={left + 30} y={y} className="ct-map-kid">{cut(k, 30)}</text>
                </g>
              );
              y += 17;
              return el;
            })}
            {nd.b.page && (
              <text x={left + nd.w - 12} y={top + 18} textAnchor="end" className="ct-map-page">p.{nd.b.page}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function MindMapList({ map }: { map: MindMap }) {
  return (
    <div className="ct-map-list">
      <div className="ct-map-list-center">{map.center}</div>
      {map.branches.map((b, i) => (
        <div key={i} className="ct-map-list-branch" style={{ borderColor: COLORS[i % COLORS.length] }}>
          <div className="ct-map-list-title">{b.label}{b.page ? <span> · p.{b.page}</span> : null}</div>
          <ul>{b.children.map((c, j) => <li key={j}>{c}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

/* ── Competency set ──────────────────────────────────────── */
const AR_KEY = [
  ["A", "Both A and R are true, and R is the correct explanation of A."],
  ["B", "Both A and R are true, but R is not the correct explanation of A."],
  ["C", "A is true, but R is false."],
  ["D", "A is false, but R is true."],
] as const;
const LETTERS = ["a", "b", "c", "d"];

function compTotals(c: Competency) {
  const caseMarks = c.cases.reduce((s, k) => s + k.parts.reduce((t, p) => t + p.marks, 0), 0);
  const explainMarks = c.explain.reduce((s, e) => s + e.marks, 0);
  const total = c.mcq.length + c.ar.length + caseMarks + explainMarks;
  // About 2 minutes a mark, rounded to 5 minutes, like a CBSE paper.
  const minutes = Math.max(10, Math.round((total * 1.8) / 5) * 5);
  return { caseMarks, explainMarks, total, minutes };
}

function sectionLabels(c: Competency) {
  const { caseMarks, explainMarks } = compTotals(c);
  const out: { key: string; title: string }[] = [];
  const letter = () => String.fromCharCode(65 + out.length);
  if (c.mcq.length) out.push({ key: "mcq", title: `Section ${letter()} · Real-life MCQs · ${c.mcq.length} × 1 = ${c.mcq.length} marks` });
  if (c.ar.length) out.push({ key: "ar", title: `Section ${letter()} · Assertion and reason · ${c.ar.length} × 1 = ${c.ar.length} marks` });
  if (c.cases.length) out.push({ key: "cases", title: `Section ${letter()} · Case-based questions · ${caseMarks} marks` });
  if (c.explain.length) out.push({ key: "explain", title: `Section ${letter()} · Think and explain · ${explainMarks} marks` });
  return out;
}

function numbering(c: Competency) {
  let n = 0;
  return {
    mcq: c.mcq.map(() => ++n),
    ar: c.ar.map(() => ++n),
    cases: c.cases.map(() => ++n),
    explain: c.explain.map(() => ++n),
  };
}

const esc = (t: string) => t.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

// A clean printable page (question paper, then the answer key on a new page).
// The student's browser turns it into a PDF with "Save as PDF", so the server does no work.
export function printHtml(c: Competency, docName: string) {
  const { total, minutes } = compTotals(c);
  const num = numbering(c);
  const secs = Object.fromEntries(sectionLabels(c).map(s => [s.key, s.title]));
  const pg = (p: number | null) => (p ? ` <span class="pg">p.${p}</span>` : "");
  const m = (k: number) => ` <span class="mk">[${k}]</span>`;
  const paper: string[] = [];
  const key: string[] = [];
  if (c.mcq.length) {
    paper.push(`<h2>${esc(secs.mcq)}</h2>`);
    key.push(`<h3>${esc(secs.mcq.split(" · ")[0])}</h3>`);
    c.mcq.forEach((q, i) => {
      paper.push(`<div class="q"><p><b>${num.mcq[i]}.</b> ${esc(q.q)}${m(1)}</p><ol class="opts">${q.options.map((o, j) => `<li>(${LETTERS[j]}) ${esc(o)}</li>`).join("")}</ol></div>`);
      key.push(`<p><b>${num.mcq[i]}. (${LETTERS[q.answer]}) ${esc(q.options[q.answer])}</b>${pg(q.page)}<br>${esc(q.why)}</p>`);
    });
  }
  if (c.ar.length) {
    paper.push(`<h2>${esc(secs.ar)}</h2><p class="note">For these, choose: ${AR_KEY.map(([l, t]) => `(${l}) ${esc(t)}`).join(" ")}</p>`);
    key.push(`<h3>${esc(secs.ar.split(" · ")[0])}</h3>`);
    c.ar.forEach((a, i) => {
      paper.push(`<div class="q"><p><b>${num.ar[i]}.</b> <b>Assertion (A):</b> ${esc(a.assertion)}</p><p class="ind"><b>Reason (R):</b> ${esc(a.reason)}${m(1)}</p></div>`);
      key.push(`<p><b>${num.ar[i]}. (${a.answer})</b>${pg(a.page)}<br>${esc(a.why)}</p>`);
    });
  }
  if (c.cases.length) {
    paper.push(`<h2>${esc(secs.cases)}</h2>`);
    key.push(`<h3>${esc(secs.cases.split(" · ")[0])}</h3>`);
    c.cases.forEach((k, i) => {
      paper.push(`<div class="q"><p><b>${num.cases[i]}. ${esc(k.title)}</b></p><p class="case">${esc(k.passage)}</p>${k.parts.map((p, j) => `<p class="ind">(${"i".repeat(j + 1).replace("iiii", "iv")}) ${esc(p.q)}${m(p.marks)}</p>`).join("")}</div>`);
      key.push(`<p><b>${num.cases[i]}. ${esc(k.title)}</b>${pg(k.page)}</p>${k.parts.map((p, j) => `<p class="ind">(${"i".repeat(j + 1).replace("iiii", "iv")}) ${esc(p.answer)}${m(p.marks)}</p>`).join("")}`);
    });
  }
  if (c.explain.length) {
    paper.push(`<h2>${esc(secs.explain)}</h2>`);
    key.push(`<h3>${esc(secs.explain.split(" · ")[0])}</h3>`);
    c.explain.forEach((e, i) => {
      paper.push(`<div class="q"><p><b>${num.explain[i]}.</b> ${esc(e.q)}${m(e.marks)}</p></div>`);
      key.push(`<p><b>${num.explain[i]}.</b>${pg(e.page)}</p><ul>${e.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul>`);
    });
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(c.title)} · Competency-based questions</title>
<style>
@page { size: A4; margin: 16mm 15mm; }
body { font-family: "Noto Sans", "Segoe UI", Arial, sans-serif; color: #111827; font-size: 12.5px; line-height: 1.5; margin: 0; }
.top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #F97316; padding-bottom: 6px; margin-bottom: 14px; font-size: 11px; color: #6B7280; }
.top b { color: #111827; font-size: 13px; }
h1 { font-size: 20px; margin: 0 0 4px; }
.meta { color: #4B5563; margin: 0 0 6px; }
h2 { font-size: 13px; background: #FFF7ED; color: #9A3412; padding: 6px 10px; border-radius: 6px; margin: 18px 0 8px; }
h3 { font-size: 13px; margin: 14px 0 4px; color: #9A3412; }
p { margin: 3px 0; } .ind { margin-left: 16px; } .note { color: #4B5563; font-size: 11.5px; }
.q { margin: 8px 0 10px; break-inside: avoid; }
.opts { list-style: none; margin: 3px 0 0 16px; padding: 0; }
.case { margin: 4px 0 6px 16px; padding: 6px 10px; border-left: 3px solid #FDBA74; background: #FAFAFA; }
.mk { color: #6B7280; white-space: nowrap; } .pg { color: #2563EB; font-size: 11px; }
.key { break-before: page; } ul { margin: 2px 0 6px 18px; padding-left: 14px; }
.foot { margin-top: 18px; border-top: 1px solid #E5E7EB; padding-top: 6px; font-size: 10.5px; color: #6B7280; }
</style></head><body>
<div class="top"><b>Intellixy</b><span>Competency-based questions</span></div>
<h1>${esc(c.title)}: Competency-based questions</h1>
<p class="meta">From ${esc(docName)} · Total ${total} marks · ${minutes} minutes</p>
<p class="note">These questions test whether you can use what you learnt in new situations, in the CBSE pattern.</p>
${paper.join("\n")}
<p><b>Total: ${total} marks.</b> Answer key and marking points on the next page.</p>
<div class="key"><h1>Answer key and marking points</h1><p class="note">Marks shown in brackets. Accept answers in the student's own words if the idea is right.</p>
${key.join("\n")}</div>
<div class="foot">Made with Intellixy · intellixy.originutech.in</div>
</body></html>`;
}

function printCompetency(c: Competency, docName: string) {
  const html = printHtml(c, docName);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);
  const w = frame.contentWindow;
  if (!w) { frame.remove(); return; }
  w.document.open(); w.document.write(html); w.document.close();
  const go = () => {
    try { w.focus(); w.print(); } catch {}
    setTimeout(() => frame.remove(), 60_000);
  };
  // Give the fonts a moment before the print dialog opens.
  setTimeout(go, 350);
}

function CompetencySet({ c, showKey }: { c: Competency; showKey: boolean }) {
  const { total, minutes } = compTotals(c);
  const num = numbering(c);
  const secs = Object.fromEntries(sectionLabels(c).map(s => [s.key, s.title]));
  const Pg = ({ p }: { p: number | null }) => (p ? <span className="ct-page">p.{p}</span> : null);
  const Mk = ({ m }: { m: number }) => <span className="ct-marks">[{m}]</span>;
  const roman = (j: number) => ["i", "ii", "iii", "iv"][j] || String(j + 1);
  return (
    <div className="ct-comp">
      <div className="ct-comp-head">
        <div className="ct-sheet-title">{c.title}</div>
        <div className="ct-comp-meta">Total {total} marks · about {minutes} minutes</div>
      </div>

      {c.mcq.length > 0 && (
        <div className="ct-comp-sec">
          <div className="ct-comp-sec-title">{secs.mcq}</div>
          {c.mcq.map((q, i) => (
            <div key={i} className="ct-comp-q">
              <div className="ct-q-text"><b>{num.mcq[i]}.</b> {q.q} <Mk m={1} /></div>
              <ol className="ct-opts">
                {q.options.map((o, j) => (
                  <li key={j} className={showKey && j === q.answer ? "right" : ""}>({LETTERS[j]}) {o}</li>
                ))}
              </ol>
              {showKey && <div className="ct-answer">({LETTERS[q.answer]}) {q.why} <Pg p={q.page} /></div>}
            </div>
          ))}
        </div>
      )}

      {c.ar.length > 0 && (
        <div className="ct-comp-sec">
          <div className="ct-comp-sec-title">{secs.ar}</div>
          <ul className="ct-ar-key">
            {AR_KEY.map(([l, t]) => <li key={l}><b>({l})</b> {t}</li>)}
          </ul>
          {c.ar.map((a, i) => (
            <div key={i} className="ct-comp-q">
              <div className="ct-q-text"><b>{num.ar[i]}.</b> <span className="ct-ar-tag">Assertion (A):</span> {a.assertion}</div>
              <div className="ct-q-text ct-ar-r"><span className="ct-ar-tag r">Reason (R):</span> {a.reason} <Mk m={1} /></div>
              {showKey && <div className="ct-answer"><b>({a.answer})</b> {a.why} <Pg p={a.page} /></div>}
            </div>
          ))}
        </div>
      )}

      {c.cases.length > 0 && (
        <div className="ct-comp-sec">
          <div className="ct-comp-sec-title">{secs.cases}</div>
          {c.cases.map((k, i) => (
            <div key={i} className="ct-comp-q">
              <div className="ct-q-text"><b>{num.cases[i]}. {k.title}</b> <Pg p={k.page} /></div>
              <div className="ct-case">{k.passage}</div>
              {k.parts.map((p, j) => (
                <div key={j} className="ct-ind">
                  <div className="ct-q-text">({roman(j)}) {p.q} <Mk m={p.marks} /></div>
                  {showKey && <div className="ct-answer">{p.answer}</div>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {c.explain.length > 0 && (
        <div className="ct-comp-sec">
          <div className="ct-comp-sec-title">{secs.explain}</div>
          {c.explain.map((e, i) => (
            <div key={i} className="ct-comp-q">
              <div className="ct-q-text"><b>{num.explain[i]}.</b> {e.q} <Mk m={e.marks} /> <Pg p={e.page} /></div>
              {showKey && (
                <div className="ct-answer">
                  <div className="ct-points-title">Marking points</div>
                  <ul className="ct-points">{e.points.map((p, j) => <li key={j}>{p}</li>)}</ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Main component ──────────────────────────────────────── */
// ── Audio lesson: slides read aloud with the device's own voice ─────────────

const VOICE_TAG: Record<string, string> = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
const VOICE_NAME: Record<string, string> = { te: "Telugu", hi: "Hindi" };

// undefined: the device has not listed its voices; null: it has, and none speaks this language.
function findVoice(lang: string): SpeechSynthesisVoice | null | undefined {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;
  const want = lang === "te" || lang === "hi" ? lang : "en";
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace("_", "-").toLowerCase();
  return voices.find(v => tag(v) === `${want}-in`) || voices.find(v => tag(v).startsWith(want)) || null;
}

// One sentence at a time: some browsers stop part-way through a long passage.
// A symbol that slipped into the spoken text is said as a word, not skipped.
const spokenParts = (text: string) => text
  .replace(/×/g, " times ").replace(/÷/g, " divided by ").replace(/=/g, " equals ").replace(/²/g, " squared").replace(/[*#_|•]/g, " ").replace(/ {2,}/g, " ")
  .replace(/([.!?।])\s+/g, "$1\n").split("\n").map(s => s.trim()).filter(Boolean);

function LessonPlayer({ lesson, lang }: { lesson: Lesson; lang: string }) {
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [canSpeak, setCanSpeak] = useState(true);
  const [noVoice, setNoVoice] = useState(false);
  const run = useRef(0);                                         // bumped to cancel whatever is being read
  const speaking = useRef<SpeechSynthesisUtterance | null>(null); // held so the browser keeps it until it ends

  const stop = useCallback(() => {
    run.current++;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setPlaying(false);
  }, []);

  useEffect(() => {
    const ok = "speechSynthesis" in window;
    setCanSpeak(ok);
    if (ok) window.speechSynthesis.getVoices(); // the first call makes the browser load its voice list
  }, []);
  useEffect(() => { setAt(0); setNoVoice(false); return stop; }, [lesson, lang, stop]);

  function play(from: number) {
    const synth = window.speechSynthesis;
    const voice = findVoice(lang);
    if (voice === null && lang !== "en") { stop(); setNoVoice(true); return; }
    const mine = ++run.current;
    const wasBusy = synth.speaking || synth.pending;
    synth.cancel();
    setNoVoice(false); setPlaying(true);

    const slide = (i: number) => {
      if (mine !== run.current) return;
      if (i >= lesson.slides.length) { setPlaying(false); return; }
      setAt(i);
      const parts = spokenParts(lesson.slides[i].say);
      const part = (k: number) => {
        if (mine !== run.current) return;
        if (k >= parts.length) { slide(i + 1); return; }
        const u = new SpeechSynthesisUtterance(parts[k]);
        if (voice) u.voice = voice;
        u.lang = voice ? voice.lang.replace("_", "-") : VOICE_TAG[lang] || "en-IN";
        u.rate = 0.95;
        u.onend = () => part(k + 1);
        u.onerror = () => { if (mine === run.current) setPlaying(false); };
        speaking.current = u;
        synth.speak(u);
      };
      part(0);
    };
    // Right after a cancel some browsers drop the next sentence: give them a moment.
    if (wasBusy) setTimeout(() => slide(from), 120); else slide(from);
  }

  const last = lesson.slides.length - 1;
  const now = lesson.slides[Math.min(at, last)];
  const go = (i: number) => { if (playing) play(i); else setAt(i); };

  return (
    <div className="ct-lesson">
      <div className="ct-sheet-head">
        <div className="ct-sheet-title">{lesson.title}</div>
        <span className="ct-muted">Slide {Math.min(at, last) + 1} of {lesson.slides.length}</span>
      </div>
      <div className="ct-slide" aria-live="polite">
        <div className="ct-slide-h">{now.heading}{now.page ? <span className="ct-page">p.{now.page}</span> : null}</div>
        {now.points.length > 0 && <ul className="ct-slide-points">{now.points.map((p, i) => <li key={i}>{p}</li>)}</ul>}
      </div>
      <div className="ct-lesson-steps" aria-hidden="true">{lesson.slides.map((_, i) => <span key={i} className={i <= at ? "on" : ""} />)}</div>
      <div className="ct-lesson-bar">
        <button className="ct-link" onClick={() => go(at - 1)} disabled={at <= 0}>Back</button>
        {canSpeak && (
          <button className="ix-btn-primary" onClick={() => (playing ? stop() : play(at))}>
            {playing ? "Pause" : at === 0 ? "Play lesson" : "Play from here"}
          </button>
        )}
        <button className="ct-link" onClick={() => go(at + 1)} disabled={at >= last}>Next</button>
      </div>
      {!canSpeak && <p className="ct-muted">This browser cannot read aloud. Read the lesson below and use Next.</p>}
      {noVoice && <p className="ct-muted">This device has no {VOICE_NAME[lang]} voice, so the lesson cannot be read aloud here. Read it below, or add a {VOICE_NAME[lang]} voice in the device&apos;s text-to-speech settings.</p>}
      <p className="ct-say">{now.say}</p>
    </div>
  );
}

export default function ChapterTools({ docs }: { docs: Doc[] }) {
  const [docId, setDocId] = useState("");
  const [kind, setKind] = useState<Kind>("mindmap");
  const [lang, setLang] = useState("en");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => { if (!docId && docs[0]) setDocId(docs[0].id); }, [docs, docId]);
  useEffect(() => {
    try { const s = localStorage.getItem("ix_answer_lang"); if (s === "te" || s === "hi") setLang(s); } catch {}
  }, []);

  // Show a saved result for this document and tool, if there is one.
  useEffect(() => {
    setErr(null); setOpen({}); setShowKey(false);
    if (!docId) { setResult(null); return; }
    try {
      const raw = localStorage.getItem(cacheKey(docId, kind, lang));
      setResult(raw ? JSON.parse(raw) : null);
    } catch { setResult(null); }
  }, [docId, kind, lang]);

  const tab = useMemo(() => TABS.find(t => t.kind === kind)!, [kind]);

  async function run() {
    if (!docId || busy) return;
    setBusy(true); setErr(null);
    try {
      const res = await fetch("/api/study/tools", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify({ documentId: docId, kind, lang }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "This tool isn't available right now.");
      setResult(data.result);
      try { localStorage.setItem(cacheKey(docId, kind, lang), JSON.stringify(data.result)); } catch {}
    } catch (e) {
      setErr(e instanceof Error ? e.message : "This tool isn't available right now.");
    } finally { setBusy(false); }
  }

  function copySheet(sheet: Sheet) {
    const text = [sheet.title, "", ...sheet.items.map(i => `• ${i.name}${i.formula ? `: ${i.formula}` : ""}${i.meaning ? ` (${i.meaning})` : ""}${i.page ? ` [p.${i.page}]` : ""}`)].join("\n");
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {});
  }

  return (
    <section className="ct-wrap" aria-label="Chapter tools">
      <div className="ix-doc-section-head">
        <div className="ix-section-title">Chapter tools</div>
      </div>
      <div className="ct-card">
        <div className="ct-top">
          <div className="ct-tabs" role="tablist">
            {TABS.map(t => (
              <button key={t.kind} role="tab" aria-selected={kind === t.kind} className={`ct-tab${kind === t.kind ? " on" : ""}`} onClick={() => setKind(t.kind)}>
                <span className={`ct-ico ct-ico-${t.kind}`} aria-hidden="true" />{t.label}
              </button>
            ))}
          </div>
          {docs.length > 0 && (
            <select className="ct-select" value={docId} onChange={e => setDocId(e.target.value)} aria-label="Document">
              {docs.slice(0, 30).map(d => <option key={d.id} value={d.id}>{shortName(d.file_name)}</option>)}
            </select>
          )}
        </div>

        {docs.length === 0 && <p className="ct-muted">Upload a file to make mind maps, formula sheets, likely exam questions, competency questions and audio lessons from it.</p>}

        {docs.length > 0 && !result && (
          <div className="ct-empty">
            <div className={`ct-hero-art ct-art-${kind}`} aria-hidden="true">
              <svg viewBox="0 0 120 80" width="120" height="80">
                {kind === "mindmap" && (<>
                  <path d="M60 40 L20 16 M60 40 L100 16 M60 40 L20 64 M60 40 L100 64" stroke="currentColor" strokeWidth="2.5" opacity=".45" />
                  <circle cx="60" cy="40" r="13" fill="currentColor" />
                  {[[20,16],[100,16],[20,64],[100,64]].map(([x,y],i)=><rect key={i} x={x-14} y={y-7} width="28" height="14" rx="7" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" />)}
                </>)}
                {kind === "formulas" && (<>
                  <rect x="22" y="8" width="76" height="64" rx="8" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" />
                  <text x="60" y="34" textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor" fontFamily="Georgia, serif">F = ma</text>
                  <text x="60" y="56" textAnchor="middle" fontSize="12" fill="currentColor" opacity=".7" fontFamily="Georgia, serif">p = mv</text>
                </>)}
                {kind === "competency" && (<>
                  <rect x="22" y="8" width="76" height="64" rx="8" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" />
                  <rect x="30" y="16" width="60" height="16" rx="4" fill="currentColor" opacity=".15" />
                  <text x="36" y="28" fontSize="10" fontWeight="700" fill="currentColor">A / R</text>
                  {[42, 54].map((y, i) => <g key={i}><circle cx="34" cy={y} r="4" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="44" y={y - 3} width="44" height="6" rx="3" fill="currentColor" opacity=".35" /></g>)}
                  <path d="M31 54 l2.5 2.5 l4.5 -5" stroke="currentColor" strokeWidth="1.8" fill="none" />
                  <circle cx="96" cy="66" r="9" fill="currentColor" /><text x="96" y="70" textAnchor="middle" fontSize="9" fill="#fff" fontWeight="700">✓</text>
                </>)}
                {kind === "lesson" && (<>
                  <rect x="18" y="10" width="84" height="52" rx="8" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" />
                  <path d="M53 26 L53 46 L71 36 Z" fill="currentColor" />
                  <path d="M24 72 h72" stroke="currentColor" strokeWidth="4" opacity=".25" strokeLinecap="round" />
                  <path d="M24 72 h28" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </>)}
                {kind === "questions" && (<>
                  <rect x="18" y="10" width="84" height="20" rx="6" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" />
                  <rect x="18" y="36" width="84" height="20" rx="6" fill="var(--bg, #fff)" stroke="currentColor" strokeWidth="2" opacity=".7" />
                  <text x="28" y="24" fontSize="11" fontWeight="700" fill="currentColor">Q1</text>
                  <text x="28" y="50" fontSize="11" fontWeight="700" fill="currentColor" opacity=".7">Q2</text>
                  <circle cx="96" cy="66" r="9" fill="currentColor" /><text x="96" y="70" textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">?</text>
                </>)}
              </svg>
            </div>
            <div>
              <div className="ct-empty-title">{tab.label}</div>
              <p className="ct-muted">{tab.blurb}</p>
              <button className="ix-btn-primary" onClick={run} disabled={busy}>{busy ? "Reading the chapter…" : tab.cta}</button>
              {err && <p className="ct-err">{err}</p>}
            </div>
          </div>
        )}

        {result && kind === "mindmap" && "branches" in result && (
          <div className="ct-map">
            <MindMapSvg map={result} />
            <MindMapList map={result} />
          </div>
        )}

        {result && kind === "formulas" && "items" in result && (
          <div className="ct-sheet">
            <div className="ct-sheet-head">
              <div className="ct-sheet-title">{result.title}</div>
              <button className="ct-link" onClick={() => copySheet(result)}>{copied ? "Copied" : "Copy sheet"}</button>
            </div>
            <div className="ct-sheet-grid">
              {result.items.map((it, i) => (
                <div key={i} className="ct-formula" style={{ borderTopColor: COLORS[i % COLORS.length] }}>
                  <div className="ct-formula-name">{it.name}{it.page ? <span className="ct-page">p.{it.page}</span> : null}</div>
                  {it.formula && <div className="ct-formula-eq">{it.formula}</div>}
                  {it.meaning && <div className="ct-formula-meaning">{it.meaning}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        {result && kind === "questions" && "questions" in result && (
          <ol className="ct-qs">
            {result.questions.map((q, i) => (
              <li key={i} className="ct-q">
                <div className="ct-q-row">
                  <span className={`ct-badge ct-badge-${q.type}`}>{q.type === "numerical" ? "Numerical" : q.type === "long" ? "Long answer" : "Short answer"}</span>
                  {q.marks ? <span className="ct-marks">{q.marks} mark{q.marks === 1 ? "" : "s"}</span> : null}
                  {q.page ? <span className="ct-page">p.{q.page}</span> : null}
                </div>
                <div className="ct-q-text">{q.q}</div>
                {open[i]
                  ? <div className="ct-answer">{q.answer}</div>
                  : <button className="ct-link" onClick={() => setOpen(o => ({ ...o, [i]: true }))}>Show model answer</button>}
              </li>
            ))}
          </ol>
        )}

        {result && kind === "lesson" && "slides" in result && <LessonPlayer lesson={result} lang={lang} />}

        {result && kind === "competency" && "mcq" in result && (
          <>
            <div className="ct-comp-actions">
              <button className="ix-btn-primary" onClick={() => setShowKey(k => !k)}>{showKey ? "Hide answer key" : "Show answer key"}</button>
              <button className="ct-link" onClick={() => printCompetency(result, shortName(docs.find(d => d.id === docId)?.file_name || "your document"))}>Print or save as PDF</button>
            </div>
            <CompetencySet c={result} showKey={showKey} />
          </>
        )}

        {result && (
          <div className="ct-foot">
            <span className="ct-muted">Made from {shortName(docs.find(d => d.id === docId)?.file_name || "your document")}. Check the page if anything looks off.</span>
            <button className="ct-link" onClick={run} disabled={busy}>{busy ? "Making a new one…" : "Make a new one"}</button>
          </div>
        )}
        {result && err && <p className="ct-err">{err}</p>}
      </div>
    </section>
  );
}
