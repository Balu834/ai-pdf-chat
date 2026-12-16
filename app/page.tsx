import type { Metadata } from "next";
import Link from "next/link";
import "./landing.css";
import "./lx.css";
import Nav from "@/app/components/landing/Nav";
import Footer from "@/app/components/landing/Footer";
import AppMockup from "@/app/components/landing/lx/AppMockup";
import Faq, { FAQS } from "@/app/components/landing/lx/Faq";
import { UploadArt, AskArt, CheckArt, ClassroomArt, MindMapArt } from "@/app/components/landing/lx/Art";

export const metadata: Metadata = {
  title: { absolute: "Intellixy – Doubts answered from your own notes, with the page number" },
  description:
    "Students upload class notes, textbooks and previous papers as PDFs, ask doubts any time and get answers with the exact page. Quizzes, flashcards and study plans from the same notes. Free to start.",
};

// Institute section settings. Left empty until they are confirmed:
// no price or phone number is shown while these are null.
const INSTITUTE_PRICE: string | null = "₹1,999"; // per batch, per month — chosen by Balu, 16 Dec 2026
const WHATSAPP_NUMBER: string | null = "919505141818"; // confirmed by Balu, 16 Dec 2026
const INSTITUTE_MAIL =
  "mailto:support@originutech.in?subject=" +
  encodeURIComponent("Intellixy for our institute") +
  "&body=" +
  encodeURIComponent("Institute name:\nCity:\nNumber of students:\nClasses / courses:\n");

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQS.map(f => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

function Arrow() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Tick() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden className="lx-tick">
      <circle cx="12" cy="12" r="10" fill="currentColor" opacity=".14" />
      <path d="M7.5 12.5l3 3 6-6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Page() {
  return (
    <div className="lp-page lx">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <Nav />
      <main>
        {/* ── Hero ───────────────────────────────────────────────── */}
        <section className="lx-hero">
          <div className="lx-wrap">
            <div className="lx-hero-center">
              <p className="lx-eyebrow">For students, coaching institutes and junior colleges</p>
              <h1 className="lx-h1">
                Every doubt, answered from <span className="lx-grad">your own notes.</span>
              </h1>
              <p className="lx-lead">
                Upload class notes, textbooks and previous papers as PDFs. Students ask doubts any time and get a clear
                answer with the page it came from, then practise with quizzes and flashcards made from the same notes.
              </p>
              <div className="lx-cta-row">
                <Link href="/login" className="lx-btn lx-btn-primary">Start free <Arrow /></Link>
                <a href="#institutes" className="lx-btn lx-btn-ghost">For institutes</a>
              </div>
              <ul className="lx-hero-facts">
                <li><Tick /> 10 PDFs and 50 questions free</li>
                <li><Tick /> No card needed</li>
                <li><Tick /> Made in Hyderabad</li>
              </ul>
            </div>
            <div className="lx-hero-shot">
              <AppMockup />
            </div>
          </div>
        </section>

        {/* ── Material strip ─────────────────────────────────────── */}
        <section className="lx-strip" aria-label="Works with">
          <div className="lx-wrap lx-strip-inner">
            <span className="lx-strip-label">Works with the material you already study from</span>
            <ul className="lx-chips">
              <li>Class notes</li>
              <li>NCERT and state board textbooks</li>
              <li>Intermediate MPC and BiPC</li>
              <li>JEE, NEET and EAMCET material</li>
              <li>Previous year papers</li>
            </ul>
          </div>
        </section>

        {/* ── How it works ───────────────────────────────────────── */}
        <section className="lx-section" id="how">
          <div className="lx-wrap">
            <div className="lx-head">
              <p className="lx-kicker">How it works</p>
              <h2 className="lx-h2">From PDF to a cleared doubt in under a minute</h2>
            </div>
            <ol className="lx-steps">
              <li className="lx-step">
                <div className="lx-step-art"><UploadArt /></div>
                <span className="lx-step-n">1</span>
                <h3>Upload a PDF</h3>
                <p>A chapter of notes, a textbook or a question paper. Up to 100 pages each on the Free plan.</p>
              </li>
              <li className="lx-step">
                <div className="lx-step-art"><AskArt /></div>
                <span className="lx-step-n">2</span>
                <h3>Ask the doubt in your own words</h3>
                <p>Type it the way you&apos;d ask your teacher. Ask for a simpler explanation, or one in Hinglish.</p>
              </li>
              <li className="lx-step">
                <div className="lx-step-art"><CheckArt /></div>
                <span className="lx-step-n">3</span>
                <h3>Check the page, then practise</h3>
                <p>Every answer shows the page it came from. Turn the same chapter into a quiz or flashcards.</p>
              </li>
            </ol>
          </div>
        </section>

        {/* ── Features with real-looking previews ────────────────── */}
        <section className="lx-section lx-section-tint" id="features">
          <div className="lx-wrap">
            <div className="lx-head">
              <p className="lx-kicker">What students get</p>
              <h2 className="lx-h2">Everything needed to revise a chapter, in one place</h2>
            </div>

            <div className="lx-feat-grid">
              <article className="lx-feat lx-feat-wide">
                <div className="lx-feat-copy">
                  <h3>Answers with the page number</h3>
                  <p>No guessing where an answer came from. Each one points to the page in the student&apos;s own PDF, so they can read it in context and check it.</p>
                </div>
                <div className="lx-mock lx-mock-chat" aria-hidden>
                  <div className="lx-msg-q sm">What is the SI unit of momentum?</div>
                  <div className="lx-msg-a sm">Momentum is mass × velocity, so its SI unit is kg m/s. <span className="lx-cite">Page 37 · 5.4</span></div>
                </div>
              </article>

              <article className="lx-feat">
                <div className="lx-feat-copy">
                  <h3>A doubt tutor that changes its style</h3>
                  <p>Simple, Explain like I&apos;m 5, Exam mode or Hinglish. Answers can be read aloud.</p>
                </div>
                <div className="lx-mock" aria-hidden>
                  <div className="lx-pills">
                    <span>Simple</span><span>Explain like I&apos;m 5</span><span className="on">Exam mode</span><span>Hinglish</span>
                  </div>
                </div>
              </article>

              <article className="lx-feat">
                <div className="lx-feat-copy">
                  <h3>Quizzes from any chapter</h3>
                  <p>Pick easy, medium or hard and how many questions. See the right answers after you submit.</p>
                </div>
                <div className="lx-mock lx-quiz" aria-hidden>
                  <p className="lx-quiz-q">Q3. Which property makes a body resist a change in its motion?</p>
                  <span className="lx-opt">Momentum</span>
                  <span className="lx-opt right">Inertia</span>
                  <span className="lx-opt">Acceleration</span>
                </div>
              </article>

              <article className="lx-feat">
                <div className="lx-feat-copy">
                  <h3>Flashcards that come back</h3>
                  <p>Cards are made from the notes, and the ones due for review come back until they stick.</p>
                </div>
                <div className="lx-mock lx-card" aria-hidden>
                  <span className="lx-card-tag">Due today · 6 cards</span>
                  <p>State Newton&apos;s first law of motion.</p>
                  <span className="lx-card-flip">Tap to see the answer</span>
                </div>
              </article>

              <article className="lx-feat">
                <div className="lx-feat-copy">
                  <h3>Short summaries</h3>
                  <p>A simple summary of a long chapter before class, or the night before the exam.</p>
                </div>
                <div className="lx-mock lx-sum" aria-hidden>
                  <p className="lx-sum-h">Chapter 5 in brief</p>
                  <p>• A body keeps its state of rest or motion unless a force acts on it.</p>
                  <p>• Inertia grows with mass.</p>
                  <p>• Momentum p = mv, unit kg m/s.</p>
                </div>
              </article>

              <article className="lx-feat lx-feat-full">
                <div className="lx-feat-copy">
                  <h3>Mind maps, formula sheets and likely exam questions</h3>
                  <p>Turn any chapter into a mind map with the page for each idea, a one-page formula sheet, or the questions exams usually ask, with model answers. In English, Telugu or Hindi.</p>
                </div>
                <div className="lx-mock lx-mindmap" aria-hidden><MindMapArt /></div>
              </article>

              <article className="lx-feat lx-feat-full">
                <div className="lx-feat-copy">
                  <h3>A study plan to the exam date</h3>
                  <p>Enter subjects, the exam date and hours a day, and get a day-by-day plan to tick off.</p>
                </div>
                <div className="lx-mock lx-sched" aria-hidden>
                  <span className="done">Mon · Physics, Ch 5</span>
                  <span className="done">Tue · Chemistry, Ch 3</span>
                  <span>Wed · Maths, Ch 7</span>
                  <span>Thu · Biology, Ch 2</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ── Demo video ─────────────────────────────────────────── */}
        <section className="lx-section" id="demo">
          <div className="lx-wrap">
            <div className="lx-head">
              <p className="lx-kicker">Demo</p>
              <h2 className="lx-h2">See it in 30 seconds</h2>
              <p className="lx-sub">Upload a PDF, ask a question and see the answer with the page it came from.</p>
            </div>
            <div className="lx-video">
              <video
                src="/intellixy-demo.mp4"
                poster="/intellixy-demo-poster.jpg"
                controls
                playsInline
                preload="none"
                aria-label="Intellixy demo: upload a PDF, ask a question, get an answer with its page"
              />
            </div>
          </div>
        </section>

        {/* ── For institutes ─────────────────────────────────────── */}
        <section className="lx-section lx-inst" id="institutes">
          <div className="lx-wrap lx-inst-grid">
            <div>
              <p className="lx-kicker light">For coaching institutes, schools and colleges</p>
              <h2 className="lx-h2 light">Give your whole batch a doubt helper that knows your material</h2>
              <p className="lx-inst-lead">
                Students study from the notes and modules you already give them. Doubts that come up at night or
                on a Sunday get an answer from those same pages, instead of waiting for the next class.
              </p>
              <ul className="lx-inst-list">
                <li><Tick /> Answers point to the page in your notes, so students go back to your material</li>
                <li><Tick /> Quizzes and flashcards from each chapter for revision before tests</li>
                <li><Tick /> Works in any phone&apos;s browser, nothing to install</li>
              </ul>
              <div className="lx-class-wrap"><ClassroomArt /></div>
            </div>
            <div className="lx-inst-card">
              <p className="lx-inst-card-k">Batch plan</p>
              <p className={`lx-inst-price${INSTITUTE_PRICE ? "" : " sm"}`}>
                {INSTITUTE_PRICE ?? "Priced for your batch"}
                {INSTITUTE_PRICE && <span className="lx-inst-per"> per batch / month</span>}
              </p>
              {INSTITUTE_PRICE && (
                <ul className="lx-inst-terms">
                  <li><Tick /> Up to 50 students per batch</li>
                  <li><Tick /> Free 2-week trial for one batch</li>
                </ul>
              )}
              <p className="lx-inst-card-p">Tell us your institute, city and number of students, and we&apos;ll help you get your batch started.</p>
              <div className="lx-inst-btns">
                {WHATSAPP_NUMBER && (
                  <a
                    className="lx-btn lx-btn-wa"
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi, I'd like to know about Intellixy for our institute.")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Chat on WhatsApp
                  </a>
                )}
                <a className={`lx-btn ${WHATSAPP_NUMBER ? "lx-btn-ghost-dark" : "lx-btn-primary"}`} href={INSTITUTE_MAIL}>
                  Email us
                </a>
              </div>
              <p className="lx-inst-mail">or write to support@originutech.in</p>
            </div>
          </div>
        </section>

        {/* ── Trust ──────────────────────────────────────────────── */}
        <section className="lx-section">
          <div className="lx-wrap lx-trust">
            <div className="lx-trust-item">
              <h3>You can check every answer</h3>
              <p>AI can misread a passage, so Intellixy never asks you to take an answer on faith. It shows the page, and you can open it.</p>
            </div>
            <div className="lx-trust-item">
              <h3>Your notes stay yours</h3>
              <p>Documents are private to your account, encrypted in transit and at rest, and never used to train AI models.</p>
            </div>
            <div className="lx-trust-item">
              <h3>A team you can reach</h3>
              <p>Built by OriginU Technologies in Hyderabad. Questions go to support@originutech.in.</p>
            </div>
          </div>
        </section>

        {/* ── Pricing ────────────────────────────────────────────── */}
        <section className="lx-section lx-section-tint" id="pricing">
          <div className="lx-wrap">
            <div className="lx-head">
              <p className="lx-kicker">Pricing</p>
              <h2 className="lx-h2">Start free. Upgrade when you need more.</h2>
            </div>
            <div className="lx-price-grid">
              <div className="lx-plan">
                <p className="lx-plan-name">Free</p>
                <p className="lx-plan-price">₹0</p>
                <p className="lx-plan-per">forever</p>
                <ul>
                  <li><Tick /> 10 PDFs, up to 100 pages each</li>
                  <li><Tick /> 50 questions</li>
                  <li><Tick /> Page numbers on every answer</li>
                </ul>
                <Link href="/login" className="lx-btn lx-btn-ghost lx-btn-block">Start free</Link>
              </div>
              <div className="lx-plan featured">
                <p className="lx-plan-name">Pro</p>
                <p className="lx-plan-price">₹299</p>
                <p className="lx-plan-per">per month</p>
                <ul>
                  <li><Tick /> Unlimited PDFs, up to 500 pages each</li>
                  <li><Tick /> Unlimited questions</li>
                  <li><Tick /> Page numbers on every answer</li>
                  <li><Tick /> Priority support</li>
                </ul>
                <Link href="/login" className="lx-btn lx-btn-primary lx-btn-block">Get Pro <Arrow /></Link>
              </div>
              <div className="lx-plan">
                <p className="lx-plan-name">Institutes</p>
                <p className={`lx-plan-price${INSTITUTE_PRICE ? "" : " sm"}`}>{INSTITUTE_PRICE ?? "Batch pricing"}</p>
                <p className="lx-plan-per">{INSTITUTE_PRICE ? "per batch, per month" : "for your students"}</p>
                <ul>
                  <li><Tick /> Up to 50 students per batch</li>
                  <li><Tick /> Free 2-week trial for one batch</li>
                  <li><Tick /> Message us on WhatsApp to get started</li>
                </ul>
                <a href="#institutes" className="lx-btn lx-btn-ghost lx-btn-block">Talk to us</a>
              </div>
            </div>
            <p className="lx-price-note">Cancel Pro any time from your dashboard. No setup fees.</p>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────────────── */}
        <section className="lx-section" id="faq">
          <div className="lx-wrap lx-faq-wrap">
            <div className="lx-head">
              <p className="lx-kicker">FAQ</p>
              <h2 className="lx-h2">Questions, answered</h2>
            </div>
            <Faq />
          </div>
        </section>

        {/* ── Final CTA ──────────────────────────────────────────── */}
        <section className="lx-final">
          <div className="lx-wrap lx-final-inner">
            <h2>Try it on tonight&apos;s chapter</h2>
            <p>Upload one PDF and ask your first doubt. It&apos;s free.</p>
            <div className="lx-cta-row center">
              <Link href="/login" className="lx-btn lx-btn-primary">Start free <Arrow /></Link>
              <a href="#institutes" className="lx-btn lx-btn-ghost-dark">For institutes</a>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
