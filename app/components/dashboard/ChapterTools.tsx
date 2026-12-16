"use client";

// Chapter tools on the dashboard: pick a document and get a mind map,
// a formula sheet or likely exam questions. Results are kept in the browser,
// so opening a tool again for the same document costs nothing on the server.

import { useEffect, useMemo, useState } from "react";
import "./chapter-tools.css";

interface Doc { id: string; file_name: string; file_url: string; created_at: string }
type Kind = "mindmap" | "formulas" | "questions";
interface Branch { label: string; page: number | null; children: string[] }
interface MindMap { center: string; branches: Branch[] }
interface Formula { name: string; formula: string; meaning: string; page: number | null }
interface Sheet { title: string; items: Formula[] }
interface Q { q: string; type: "short" | "long" | "numerical"; marks: number | null; answer: string; page: number | null }
interface Questions { questions: Q[] }
type Result = MindMap | Sheet | Questions;

const TABS: { kind: Kind; label: string; blurb: string; cta: string }[] = [
  { kind: "mindmap",   label: "Mind map",        blurb: "The whole chapter on one screen, with the page for each idea.", cta: "Draw the mind map" },
  { kind: "formulas",  label: "Formula sheet",   blurb: "Every formula, law and definition in one place for last-minute revision.", cta: "Make the formula sheet" },
  { kind: "questions", label: "Likely exam questions", blurb: "Questions the way board and entrance exams ask them, with model answers.", cta: "Find likely questions" },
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

/* ── Main component ──────────────────────────────────────── */
export default function ChapterTools({ docs }: { docs: Doc[] }) {
  const [docId, setDocId] = useState("");
  const [kind, setKind] = useState<Kind>("mindmap");
  const [lang, setLang] = useState("en");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (!docId && docs[0]) setDocId(docs[0].id); }, [docs, docId]);
  useEffect(() => {
    try { const s = localStorage.getItem("ix_answer_lang"); if (s === "te" || s === "hi") setLang(s); } catch {}
  }, []);

  // Show a saved result for this document and tool, if there is one.
  useEffect(() => {
    setErr(null); setOpen({});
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

        {docs.length === 0 && <p className="ct-muted">Upload a PDF to make mind maps, formula sheets and likely exam questions from it.</p>}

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
