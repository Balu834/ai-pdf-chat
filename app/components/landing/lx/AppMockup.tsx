"use client";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion, useInView } from "framer-motion";
import { BusDiagram } from "./Art";

/*
 * A realistic picture of the Intellixy reading screen: the student's PDF on the
 * left, the chat on the right, and a phone with a quiz in front. A doubt is typed,
 * the answer streams in with its page, and the passage lights up on the page.
 * Sample content written for the demo; the layout follows the real viewer.
 */

const QUESTION = "Why do passengers fall forward when a bus stops suddenly?";
const ANSWER =
  "Because of inertia of motion. When the bus brakes, the passenger's feet stop with it, but the upper body keeps moving forward, because a body resists any change in its state of motion.";
const LOOP_MS = 12000;
const REST_MS = 8000; // the demo plays once, then rests on the finished answer
const T = { type: 500, ask: 3000, think: 3300, answer: 4000, cite: 7000, glow: 7300 };

export default function AppMockup() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-60px" });
  const [t, setT] = useState(reduce ? LOOP_MS - 600 : 0);
  const played = useRef(false);

  useEffect(() => {
    if (reduce || !inView || played.current) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const el = now - start;
      if (el >= REST_MS) { played.current = true; setT(REST_MS); return; }
      setT(Math.floor(el / 40) * 40);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce, inView]);

  const typed = QUESTION.slice(0, Math.max(0, Math.min(QUESTION.length, Math.floor((t - T.type) / 36))));
  const asked = t >= T.ask;
  const thinking = t >= T.think && t < T.answer;
  const words = ANSWER.split(" ");
  const shown = t >= T.answer ? Math.min(words.length, Math.floor((t - T.answer) / 75) + 1) : 0;
  const cited = t >= T.cite;
  const glow = t >= T.glow;
  const fading = !reduce && t > LOOP_MS - 450;

  return (
    <div className="lx-mock" ref={ref} role="img"
      aria-label="The Intellixy reading screen: physics class notes on the left, a student's doubt answered on the right with page 37 marked, and a quiz on a phone">
      <div className="lx-browser">
        <div className="lx-bar" aria-hidden>
          <span className="lx-dots"><i /><i /><i /></span>
          <span className="lx-url">intellixy.originutech.in/viewer</span>
        </div>
        <div className="lx-app">
          <aside className="lx-side" aria-hidden>
            <span className="lx-logo">I</span>
            <span className="lx-side-i on" />
            <span className="lx-side-i" />
            <span className="lx-side-i" />
            <span className="lx-side-i" />
          </aside>

          <section className="lx-doc" aria-hidden>
            <div className="lx-doc-top">
              <span className="lx-pdf-tag">PDF</span>
              <span className="lx-doc-name">Physics_Class11_Ch5_Laws_of_Motion.pdf</span>
              <span className="lx-doc-btns"><b>Summary</b><b>Quiz</b><b>Cards</b><b>Tutor</b></span>
            </div>
            <div className="lx-sheet">
              <p className="lx-ch">Chapter 5 · Laws of Motion</p>
              <p className="lx-h">5.3 Newton&apos;s First Law of Motion</p>
              <p>Every body continues in its state of rest or of uniform motion in a straight line unless an external force acts on it.</p>
              <p className={`lx-hl${glow ? " on" : ""}`}>
                The tendency of a body to resist any change in its state of rest or of uniform motion is called <b>inertia</b>. Mass is a measure of inertia.
              </p>
              <figure className="lx-figure"><BusDiagram /></figure>
              <p>When a moving bus brakes suddenly, the lower part of the passenger&apos;s body stops with the bus, while the upper part continues to move forward.</p>
            </div>
            <div className="lx-doc-foot"><span>Page 37 of 112</span><span>100%</span></div>
          </section>

          <section className="lx-chat">
            <div className="lx-tabs" aria-hidden><b className="on">Chat</b><b>Quiz</b><b>Cards</b><b>Tutor</b></div>
            <div className="lx-msgs">
              <AnimatePresence>
                {asked && (
                  <motion.div key="q" className="lx-q" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                    {QUESTION}
                  </motion.div>
                )}
                {thinking && (
                  <motion.div key="th" className="lx-think" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><span /><span /><span /></motion.div>
                )}
                {shown > 0 && (
                  <motion.div key="a" className="lx-a" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                    {words.slice(0, shown).join(" ")}
                    {shown < words.length && <span className="lx-caret" />}
                    {cited && (
                      <motion.span className="lx-cite" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: "spring", stiffness: 420, damping: 18 }}>
                        Page 37 · 5.3
                      </motion.span>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              {cited && (
                <div className="lx-follow" aria-hidden>
                  <span>Explain simply</span><span>In Hinglish</span><span>Make a quiz</span>
                </div>
              )}
            </div>
            <div className="lx-input">
              <span className={asked || !typed ? "lx-ph" : "lx-typed"}>
                {asked || !typed ? "Ask a doubt from this PDF…" : typed}
                {!asked && typed && <span className="lx-caret" />}
              </span>
              <span className="lx-send" aria-hidden>↑</span>
            </div>
          </section>
        </div>
      </div>

      {/* Phone with a quiz */}
      <div className="lx-phone" aria-hidden>
        <div className="lx-notch" />
        <div className="lx-phone-top">
          <span>Quiz · Laws of Motion</span>
          <span className="lx-pill">Medium</span>
        </div>
        <div className="lx-prog"><i style={{ width: "30%" }} /></div>
        <p className="lx-pq">Q3 of 10. A cricketer pulls the hands back while catching a fast ball. This is to</p>
        <span className="lx-opt">increase the force on the hands</span>
        <span className="lx-opt right">increase the time, so the force is less</span>
        <span className="lx-opt">stop the ball faster</span>
        <span className="lx-why">Page 41 · Impulse = force × time</span>
      </div>
    </div>
  );
}
