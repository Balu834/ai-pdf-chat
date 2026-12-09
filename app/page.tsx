import type { Metadata } from "next";
import "./landing.css";
import Nav             from "@/app/components/landing/Nav";
import Hero            from "@/app/components/landing/Hero";
import UseCases        from "@/app/components/landing/UseCases";
import Trust           from "@/app/components/landing/Trust";
import PricingSection  from "@/app/components/landing/PricingSection";
import FaqAccordion    from "@/app/components/landing/FaqAccordion";
import Footer          from "@/app/components/landing/Footer";

export const metadata: Metadata = {
  title: { absolute: "Intellixy – Stop reading PDFs. Get cited answers in seconds." },
  description:
    "Upload any PDF. Ask a question. Get an instant answer with the exact page it came from. For students, researchers, professionals and teams. Free to start.",
};

export default function Page() {
  return (
    <div className="lp-page">
      <Nav />
      <main>
        {/* 1–3. Headline, subheadline, primary CTA */}
        <Hero />

        {/* 4. Demo — upload → question → cited answer */}
        <section className="lp-demo-section" id="demo">
          <div className="lp-demo-inner">
            <div className="lp-section-head">
              <p className="lp-section-eyebrow">Demo</p>
              <h2 className="lp-section-title">Upload, ask, get a cited answer</h2>
              <p className="lp-section-sub">
                30 seconds: upload a PDF, ask a question, and see the answer with the page it came from.
              </p>
            </div>
            <video
              src="/intellixy-demo.mp4"
              poster="/intellixy-demo-poster.jpg"
              controls
              playsInline
              preload="none"
              aria-label="Intellixy demo: upload a PDF, ask a question, get a cited answer"
              style={{
                display: "block", width: "100%", maxWidth: 960, margin: "0 auto",
                aspectRatio: "16 / 9", borderRadius: 18, background: "#F5F1E8",
                boxShadow: "0 20px 60px rgba(0,0,0,0.12)",
              }}
            />
          </div>
        </section>

        {/* 5. Use cases */}
        <UseCases />

        {/* 6. Trust */}
        <Trust />

        {/* 7. Pricing */}
        <PricingSection />

        {/* 8. FAQ */}
        <section className="lp-testimonials-section" id="faq">
          <div className="lp-testimonials-inner" style={{ maxWidth: 760 }}>
            <div className="lp-section-head">
              <p className="lp-section-eyebrow">FAQ</p>
              <h2 className="lp-section-title">Questions, answered</h2>
            </div>
            <FaqAccordion />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
