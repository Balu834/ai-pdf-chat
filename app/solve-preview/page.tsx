"use client";
// DEMO BRANCH ONLY — never merge. Sample page for the "Solve this paper" sheet.
import { useState } from "react";
import "../viewer/viewer.css";
import SolvePaper from "@/app/components/viewer/SolvePaper";

const PAPERS = [
  { id: "maths", label: "Maths Standard SQP (yours)", file: "MathsStandard-SQP.pdf" },
  { id: "heredity", label: "Science: Heredity set", file: "heredity-competency.pdf" },
  { id: "physics", label: "Physics test, no sections", file: "physics-unit-test.pdf" },
];

export default function SolvePreview() {
  const [open, setOpen] = useState(true);
  const [lang, setLang] = useState<"en" | "te" | "hi">("en");
  const [paper, setPaper] = useState(PAPERS[0]);
  return (
    <div className="vw-root" style={{ padding: 24, gap: 16, overflow: "auto" }}>
      <div style={{ fontSize: 13, color: "var(--text-2)" }}>
        Paper:
        {PAPERS.map(p => (
          <button key={p.id} onClick={() => { setOpen(false); setPaper(p); setTimeout(() => setOpen(true), 0); }} className="ch-explain-btn" style={{ marginLeft: 6, ...(paper.id === p.id ? { background: "var(--accent)", color: "#fff" } : {}) }}>
            {p.label}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 13, color: "var(--text-2)" }}>
        Answer language:
        {(["en", "te", "hi"] as const).map(l => (
          <button key={l} onClick={() => setLang(l)} className="ch-explain-btn" style={{ marginLeft: 6, ...(lang === l ? { background: "var(--accent)", color: "#fff" } : {}) }}>
            {l === "en" ? "English" : l === "te" ? "తెలుగు" : "हिंदी"}
          </button>
        ))}
      </div>
      <div><button className="vw-topbar-btn vw-solve-btn" onClick={() => setOpen(true)}>Solve this paper</button></div>
      <SolvePaper key={paper.id} open={open} onClose={() => setOpen(false)} documentId={`demo8-${paper.id}`} docName={paper.file} lang={lang} endpoint={`/api/demo/solve-paper?paper=${paper.id}`} />
    </div>
  );
}
