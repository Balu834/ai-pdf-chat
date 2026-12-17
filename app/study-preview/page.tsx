"use client";
// TEMPORARY preview of the dashboard study tools with sample data.
// Lives only on a demo branch; never merged.
import "../dashboard.css";
import StudyBoard from "@/app/components/dashboard/StudyBoard";
import ChapterTools, { printHtml, type Competency } from "@/app/components/dashboard/ChapterTools";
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
  competency: { title: "Laws of Motion",
    mcq: [
      { q: "Riya is standing in a bus. When the bus starts suddenly, she falls backwards. Why?", options: ["The bus pushes her backwards", "Her body tends to stay at rest because of inertia", "Friction pulls her back", "Her weight increases suddenly"], answer: 1, why: "Her feet move with the bus but the upper body stays at rest because of inertia of rest.", page: 37 },
      { q: "A shopkeeper loads a 20 kg sack and a 40 kg sack on identical hand-carts and pushes both with the same force. Which statement is right?", options: ["Both carts speed up equally", "The 20 kg cart speeds up twice as much", "The 40 kg cart speeds up twice as much", "Neither cart moves"], answer: 1, why: "a = F ÷ m, so half the mass gives twice the acceleration.", page: 39 },
      { q: "Why are cricket helmets and car airbags padded?", options: ["To make them heavier", "To increase the time of impact so the force is smaller", "To increase the momentum of the head", "To reduce the mass of the ball"], answer: 1, why: "F = Δp ÷ t. More time for the same change in momentum means less force.", page: 41 },
      { q: "A boat moves away when a man jumps from it onto the shore. This is an example of", options: ["Newton's first law", "Newton's second law", "Newton's third law", "Law of gravitation"], answer: 2, why: "The man pushes the boat back and the boat pushes him forward: action and reaction.", page: 44 },
      { q: "A truck and a scooter move at the same speed. Which is harder to stop?", options: ["The scooter, as it is smaller", "Both are equally hard", "The truck, as it has more momentum", "Neither, as speed is the same"], answer: 2, why: "Momentum p = m × v; the truck has far more mass, so more momentum.", page: 38 },
    ],
    ar: [
      { assertion: "A passenger in a moving bus falls forward when the bus stops suddenly.", reason: "A body in motion tends to stay in motion because of inertia.", answer: "A", why: "Both true, and inertia of motion explains the fall.", page: 37 },
      { assertion: "Action and reaction forces cancel each other out.", reason: "Action and reaction are equal in size and opposite in direction.", answer: "D", why: "A is false: they act on different bodies, so they never cancel. R is true.", page: 44 },
      { assertion: "Rolling a heavy drum is easier than sliding it.", reason: "Friction always acts opposite to the direction of motion.", answer: "B", why: "Both true, but A is explained by rolling friction being smaller than sliding friction, not by R.", page: 48 },
    ],
    cases: [
      { title: "Catching a fast ball", page: 41, passage: "In a school match, Arjun catches a 0.15 kg cricket ball moving at 20 m/s. The first time, he holds his hands stiff and the ball stops in 0.02 s. The second time, he pulls his hands back and the ball stops in 0.1 s. His hands hurt much less the second time.", parts: [
        { q: "What is the momentum of the ball just before it is caught?", marks: 1, answer: "p = 0.15 × 20 = 3 kg m/s." },
        { q: "Name the quantity that stays the same in both catches.", marks: 1, answer: "The change in momentum (impulse), 3 kg m/s." },
        { q: "Find the average force on Arjun's hands in each catch and explain why pulling back helps.", marks: 2, answer: "Stiff: 3 ÷ 0.02 = 150 N. Pulling back: 3 ÷ 0.1 = 30 N. A longer stopping time gives a smaller force for the same change in momentum." },
      ]},
      { title: "Firing a toy rocket", page: 45, passage: "In a science fair, students fill a plastic bottle with water, pump air into it and release it. Water rushes out of the bottle's mouth downwards and the bottle shoots upwards. When they use more water and more pressure, the bottle rises faster.", parts: [
        { q: "Which law of motion explains why the bottle goes up?", marks: 1, answer: "Newton's third law of motion." },
        { q: "Name the action and the reaction force here.", marks: 1, answer: "Action: bottle pushes water down. Reaction: water pushes bottle up." },
        { q: "Why does the bottle rise faster when water is pushed out faster? Use momentum in your answer.", marks: 2, answer: "Water leaving faster carries more momentum downward each second, so by conservation of momentum the bottle gains more momentum upward, and a larger upward force acts on it." },
      ]},
    ],
    explain: [
      { q: "Meena says, \"If no force acts on a ball, it must be at rest.\" Do you agree? Explain with an example.", marks: 3, page: 37, points: ["No, she is not right.", "With no net force, a body stays at rest or keeps moving at a uniform speed in a straight line (first law).", "Example: a puck on smooth ice keeps sliding at nearly constant speed."] },
      { q: "Explain why a gun recoils when a bullet is fired.", marks: 3, page: 45, points: ["Before firing, total momentum of gun and bullet is zero.", "The bullet gains forward momentum when fired.", "To keep total momentum zero, the gun gets equal momentum backwards, so it recoils."] },
    ],
  },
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
        <div style={{ height: 24 }} />
        <p style={{ fontSize: 13, fontWeight: 700 }}>What &quot;Print or save as PDF&quot; produces (A4 pages):</p>
        <iframe title="Printable practice set" srcDoc={printHtml(tools.competency as unknown as Competency, "Physics Class11 Ch5 Laws of Motion")} style={{ width: "100%", maxWidth: 820, height: 1400, border: "1px solid #ddd", background: "#fff", display: "block" }} />
      </div>
    </div>
  );
}
