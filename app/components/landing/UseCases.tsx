"use client";
import { motion } from "framer-motion";
import { GraduationCap, FlaskConical, Briefcase, Users } from "lucide-react";

const CASES = [
  { icon: GraduationCap, val: "Students",      desc: "Ask your notes and textbooks before an exam, and jump straight to the page that has the answer." },
  { icon: FlaskConical,  val: "Researchers",   desc: "Pull findings, methods and figures out of long papers without reading them end to end." },
  { icon: Briefcase,     val: "Professionals", desc: "Find the clause, date or number you need in a contract or report, with the page to check it." },
  { icon: Users,         val: "Teams",         desc: "Everyone can ask questions of the same policy or contract. Shared team workspaces are coming soon." },
];

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.10 } } };
const cardVariant = {
  hidden: { opacity: 0, y: 30 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.70, ease: [0.22, 1, 0.36, 1] as const } },
};

export default function UseCases() {
  return (
    <section className="lp-strip-section" id="use-cases">
      <div className="lp-strip-inner">
        <div className="lp-section-head">
          <p className="lp-section-eyebrow">Use cases</p>
          <h2 className="lp-section-title">Built for anyone who reads PDFs</h2>
        </div>
        <motion.div
          className="lp-stats-grid"
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
        >
          {CASES.map(({ icon: Icon, val, desc }) => (
            <motion.div key={val} className="lp-stat-card" variants={cardVariant}>
              <div className="lp-stat-card-icon">
                <Icon size={24} strokeWidth={1.75} />
              </div>
              <div className="lp-stat-card-label">{val}</div>
              <p className="lp-stat-card-desc">{desc}</p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
