"use client";
// DEMO BRANCH ONLY — never merge. Sample page for the "Solve this paper" sheet.
import { useState } from "react";
import "../viewer/viewer.css";
import SolvePaper from "@/app/components/viewer/SolvePaper";

export default function SolvePreview() {
  const [open, setOpen] = useState(true);
  const [lang, setLang] = useState<"en" | "te" | "hi">("en");
  return (
    <div className="vw-root" style={{ padding: 24, gap: 16, overflow: "auto" }}>
      <div style={{ fontSize: 13, color: "var(--text-2)" }}>
        Preview of the viewer button on your MathsStandard-SQP. Answer language:
        {(["en", "te", "hi"] as const).map(l => (
          <button key={l} onClick={() => setLang(l)} className="ch-explain-btn" style={{ marginLeft: 6, ...(lang === l ? { background: "var(--accent)", color: "#fff" } : {}) }}>
            {l === "en" ? "English" : l === "te" ? "తెలుగు" : "हिंदी"}
          </button>
        ))}
      </div>
      <div><button className="vw-topbar-btn vw-solve-btn" onClick={() => setOpen(true)}>Solve this paper</button></div>
      <SolvePaper open={open} onClose={() => setOpen(false)} documentId="demo-sqp-gemini6" docName="MathsStandard-SQP.pdf" lang={lang} endpoint="/api/demo/solve-paper" />
    </div>
  );
}
