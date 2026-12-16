"use client";
import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion, useInView } from "framer-motion";

/*
 * Hero product demo: a page of class notes and the Intellixy chat side by side.
 * A student's doubt is typed, the answer streams in, a page chip appears and the
 * passage it came from lights up on the page. Sample content written for the demo.
 */

const QUESTION = "Why do passengers fall forward when a bus stops suddenly?";
const ANSWER =
  "Because of inertia. When the bus brakes, the passenger's feet stop with it, but the upper body keeps moving forward. A body resists any change in its state of motion.";
const LOOP_MS = 11000;
const T = { type: 400, ask: 2900, think: 3200, answer: 3900, cite: 6600, glow: 6900 };

export default function IxHeroDemo() {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-60px" });
  const [t, setT] = useState(reduce ? LOOP_MS - 600 : 0);

  useEffect(() => {
    if (reduce || !inView) return;
    let start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      let el = now - start;
      if (el > LOOP_MS) { start = now; el = 0; }
      setT(Math.floor(el / 40) * 40);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce, inView]);

  const typed = QUESTION.slice(0, Math.max(0, Math.min(QUESTION.length, Math.floor((t - T.type) / 38))));
  const asked = t >= T.ask;
  const thinking = t >= T.think && t < T.answer;
  const words = ANSWER.split(" ");
  const shown = t >= T.answer ? Math.min(words.length, Math.floor((t - T.answer) / 80) + 1) : 0;
  const cited = t >= T.cite;
  const glow = t >= T.glow;
  const fading = !reduce && t > LOOP_MS - 450;

  return (
    <div className="ix-demo" ref={ref} role="img"
      aria-label="Example: a student asks a doubt about Newton's first law and Intellixy answers from page 37 of the class notes">
      <motion.div className="ix-demo-stage" animate={{ opacity: fading ? 0 : 1 }} transition={{ duration: 0.4 }}>
        {/* Page of class notes */}
        <div className="ix-page" aria-hidden>
          <div className="ix-page-bar">
            <span className="ix-page-tag">PDF</span>
            <span className="ix-page-name">Physics_Ch5_Laws_of_Motion.pdf</span>
          </div>
          <div className="ix-page-body">
            <p className="ix-page-ch">Chapter 5 · Laws of Motion</p>
            <p className="ix-page-h">5.3 Newton&apos;s First Law</p>
            <p>An object stays at rest, or keeps moving in a straight line at a constant speed, unless an external force acts on it.</p>
            <p className={`ix-page-hl${glow ? " on" : ""}`}>
              This tendency of a body to resist any change in its state of rest or of uniform motion is called <b>inertia</b>. The greater the mass, the greater the inertia.
            </p>
            <p><b>Example:</b> when a moving bus brakes suddenly, the passenger&apos;s feet stop with the bus while the upper body continues to move forward.</p>
            <p className="ix-page-h">5.4 Momentum</p>
            <p>Momentum <i>p</i> of a body is the product of its mass and velocity: <i>p = mv</i>. Its SI unit is kg m/s.</p>
          </div>
          <div className="ix-page-foot">37</div>
        </div>

        {/* Chat */}
        <div className="ix-chat">
          <div className="ix-chat-hdr">
            <span className="ix-chat-avatar" aria-hidden>I</span>
            <div>
              <div className="ix-chat-title">Intellixy</div>
              <div className="ix-chat-sub">Physics_Ch5_Laws_of_Motion.pdf</div>
            </div>
          </div>
          <div className="ix-chat-msgs">
            <AnimatePresence>
              {asked && (
                <motion.div key="q" className="ix-msg-q"
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
                  {QUESTION}
                </motion.div>
              )}
              {thinking && (
                <motion.div key="th" className="ix-thinking" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <span /><span /><span />
                </motion.div>
              )}
              {shown > 0 && (
                <motion.div key="a" className="ix-msg-a" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  {words.slice(0, shown).join(" ")}
                  {shown < words.length && <span className="ix-caret" />}
                  {cited && (
                    <motion.span className="ix-cite" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ type: "spring", stiffness: 420, damping: 18 }}>
                      Page 37 · 5.3
                    </motion.span>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="ix-chat-input">
            <span className={asked || !typed ? "ix-ph" : "ix-typed"}>
              {asked || !typed ? "Ask a doubt from this PDF…" : typed}
              {!asked && typed && <span className="ix-caret" />}
            </span>
            <span className="ix-send" aria-hidden>↑</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
