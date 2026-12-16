"use client";
// TEMPORARY preview of the dashboard study tools with sample data.
// Lives only on the dash-study-demo branch; never merged.
import "../dashboard.css";
import StudyBoard from "@/app/components/dashboard/StudyBoard";
import ChapterTools from "@/app/components/dashboard/ChapterTools";
import { useState } from "react";

const tools = {
  mindmap: { center: "Laws of Motion", branches: [
    { label: "Newton's first law", page: 37, children: ["Inertia of rest", "Inertia of motion", "Mass measures inertia"] },
    { label: "Momentum", page: 38, children: ["p = m × v", "Unit kg m/s", "A vector quantity"] },
    { label: "Newton's second law", page: 39, children: ["F = ma", "Force changes momentum", "Unit newton (N)"] },
    { label: "Impulse", page: 41, children: ["Impulse = F × t", "Catching a ball", "Seat belts and airbags"] },
    { label: "Newton's third law", page: 44, children: ["Action and reaction", "Act on different bodies", "Rocket propulsion"] },
    { label: "Friction", page: 48, children: ["Static and kinetic", "f = μN", "Rolling friction is least"] },
  ]},
  formulas: { title: "Laws of Motion: revision sheet", items: [
    { name: "Momentum", formula: "p = m × v", meaning: "m is mass in kg, v is velocity in m/s", page: 38 },
    { name: "Newton's second law", formula: "F = m × a", meaning: "Force equals mass times acceleration", page: 39 },
    { name: "Force from momentum", formula: "F = Δp ÷ Δt", meaning: "Rate of change of momentum", page: 39 },
    { name: "Impulse", formula: "J = F × t = Δp", meaning: "Same change in momentum over more time means less force", page: 41 },
    { name: "Friction", formula: "f = μ × N", meaning: "μ is the coefficient of friction, N the normal force", page: 48 },
    { name: "Inertia", formula: "", meaning: "A body's tendency to resist a change in its state of rest or motion", page: 37 },
  ]},
  questions: { questions: [
    { q: "State Newton's first law of motion and explain why passengers fall forward when a bus brakes suddenly.", type: "long", marks: 3, answer: "A body stays at rest or in uniform motion unless an external force acts on it. When the bus stops, the feet stop with it but the upper body keeps moving forward because of inertia of motion.", page: 37 },
    { q: "A 0.15 kg ball moving at 20 m/s is caught and stopped in 0.1 s. Find the average force on the hands.", type: "numerical", marks: 3, answer: "Δp = 0.15 × 20 = 3 kg m/s. F = Δp ÷ t = 3 ÷ 0.1 = 30 N.", page: 41 },
    { q: "Why does a cricketer pull the hands back while catching a fast ball?", type: "short", marks: 2, answer: "Pulling back increases the time of impact, so for the same change in momentum the force on the hands is smaller.", page: 41 },
    { q: "Define momentum and give its SI unit.", type: "short", marks: 1, answer: "Momentum is mass × velocity. SI unit: kg m/s.", page: 38 },
  ]},
};

const sample = {
  progress: { last84: Array.from({ length: 84 }, (_, i) => (i < 40 ? (i % 5 === 0 ? 2 : 0) : [0,3,1,5,2,0,4,6,2,1][i % 10])), streak: 4, best: 6, studiedToday: true, questionsThisWeek: 23, docsThisWeek: 3,
    last7: [["Thu",3],["Fri",0],["Sat",5],["Sun",2],["Mon",4],["Tue",6],["Wed",3]].map(([l,c],i)=>({date:String(i),label:l,count:c})) },
  quiz: { documentId: "d1", docName: "Physics_Class11_Ch5_Laws_of_Motion.pdf", questions: [
    { question: "A cricketer pulls the hands back while catching a fast ball. Why?", options: ["To increase the force on the hands","To increase the time of impact, so the force is less","To stop the ball faster","To increase the ball's momentum"], answer_index: 1, explanation: "Impulse = force × time. More time for the same change in momentum means less force.", page: 41 },
    { question: "Which property makes a body resist a change in its state of motion?", options: ["Momentum","Inertia","Acceleration","Weight"], answer_index: 1, explanation: "Inertia is the tendency to resist a change in rest or uniform motion.", page: 37 },
    { question: "The SI unit of momentum is", options: ["kg m/s","N/s","kg m/s²","J s"], answer_index: 0, explanation: "p = mv, so kg × m/s.", page: 38 },
    { question: "Newton's first law is also called the law of", options: ["Action and reaction","Inertia","Gravitation","Acceleration"], answer_index: 1, explanation: "The first law describes inertia.", page: 37 },
    { question: "A net force on a body changes its", options: ["Mass","Volume","Momentum","Density"], answer_index: 2, explanation: "Force equals the rate of change of momentum.", page: 39 },
  ]},
  report: { total: 23, summary: "You asked 23 questions this week, mostly about Laws of Motion. Momentum and impulse came up again and again, so that's the best place to revise.", generatedAt: new Date().toISOString(), topics: [
    { name: "Momentum and impulse", count: 9, examples: [], tip: "Practise numericals on impulse = force × time, especially catching and collision questions." },
    { name: "Newton's first law and inertia", count: 6, examples: [], tip: "Revise the three kinds of inertia with one everyday example each." },
    { name: "Friction", count: 5, examples: [], tip: "Compare static and kinetic friction in a small table." },
    { name: "Circular motion", count: 3, examples: [], tip: "Re-read the banking of roads derivation on page 52." },
  ]},
};

if (typeof window !== "undefined" && !(window as unknown as { __sbMock?: boolean }).__sbMock) {
  (window as unknown as { __sbMock?: boolean }).__sbMock = true;
  try {
    Object.keys(localStorage).filter(k => k.startsWith("ix_")).forEach(k => localStorage.removeItem(k));
    localStorage.setItem("ix_quiz_history", JSON.stringify({
      d1: { name: "Physics_Class11_Ch5_Laws_of_Motion.pdf", scores: [{ day: "2026-12-14", score: 4, total: 5 }, { day: "2026-12-15", score: 5, total: 5 }] },
      d2: { name: "Chemistry_Ch3_Periodic_Table.pdf", scores: [{ day: "2026-12-15", score: 3, total: 5 }] },
      d3: { name: "Maths_Ch7_Integrals.pdf", scores: [{ day: "2026-12-13", score: 2, total: 5 }] },
    }));
  } catch {}
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "Content-Type": "application/json" } });
    const wait = () => new Promise(r => setTimeout(r, 900));
    if (url.includes("/api/study/progress")) return json(sample.progress);
    if (url.includes("/api/study/daily-quiz")) { await wait(); return json(sample.quiz); }
    if (url.includes("/api/study/tools")) {
      await wait();
      const kind = JSON.parse(String(init?.body || "{}")).kind as keyof typeof tools;
      return json({ kind, documentId: "d1", docName: "Physics_Class11_Ch5_Laws_of_Motion.pdf", result: tools[kind] });
    }
    if (url.includes("/api/study/weekly-report")) { await wait(); return json(sample.report); }
    return real(input, init);
  };
}

const docs = [
  { id: "d1", file_name: "Physics_Class11_Ch5_Laws_of_Motion.pdf", file_url: "#", created_at: "" },
  { id: "d2", file_name: "Chemistry_Ch3_Periodic_Table.pdf", file_url: "#", created_at: "" },
];

export default function Page() {
  const [dark, setDark] = useState(false);
  return (
    <div className={`ds-dash${dark ? " dark" : ""}`} style={{ minHeight: "100vh", padding: 24 }}>
      <meta name="robots" content="noindex" />
      <p style={{ fontSize: 12, color: "var(--text-tertiary)", marginBottom: 12 }}>
        Sample data preview · <button onClick={() => setDark(!dark)} style={{ textDecoration: "underline", background: "none", border: 0, color: "inherit", cursor: "pointer" }}>toggle dark</button>
      </p>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <StudyBoard docs={docs} onOpenDoc={() => {}} />
        <div style={{ height: 20 }} />
        <ChapterTools docs={docs} />
      </div>
    </div>
  );
}
