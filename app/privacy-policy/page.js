import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";

export const metadata = {
  title: "Privacy Policy — Intellixy",
  description: "How Intellixy collects, uses, and protects your personal data.",
};

const S = {
  page: { background: "#FFFFFF", minHeight: "100vh", color: "#101828", fontFamily: "var(--font-geist), var(--font-inter), system-ui, 'Segoe UI', sans-serif" },
  nav: { borderBottom: "1px solid #EBDDD2", padding: "0 24px", height: 56, display: "flex", alignItems: "center", justifyContent: "space-between" },
  logo: { display: "flex", alignItems: "center", gap: 10, textDecoration: "none", fontSize: 18, fontWeight: 600, letterSpacing: "-0.02em", color: "#472A1F" },
  body: { maxWidth: 760, margin: "0 auto", padding: "64px 24px 96px" },
  h1: { fontSize: "clamp(1.8rem,4vw,2.4rem)", fontWeight: 600, color: "#472A1F", margin: "0 0 8px", letterSpacing: "-0.5px" },
  meta: { fontSize: 13, color: "#75675F", margin: "0 0 48px" },
  h2: { fontSize: 18, fontWeight: 600, color: "#101828", margin: "36px 0 10px" },
  p: { fontSize: 14, color: "#475467", lineHeight: 1.8, margin: "0 0 14px" },
  ul: { paddingLeft: 20, margin: "0 0 14px" },
  li: { fontSize: 14, color: "#475467", lineHeight: 1.8, marginBottom: 6 },
  divider: { border: "none", borderTop: "1px solid #EBDDD2", margin: "40px 0" },
  a: { color: "#644231", textDecoration: "underline", textUnderlineOffset: 3 },
};

export default function PrivacyPolicy() {
  return (
    <div style={S.page}>
      <nav style={S.nav}>
        <a href="/" style={S.logo}>
          <IntellixyBrainIcon size={26} />
          Intellixy
        </a>
        <a href="/" style={{ fontSize: 14, color: "#475467", textDecoration: "none" }}>← Back to home</a>
      </nav>

      <div style={S.body}>
        <h1 style={S.h1}>Privacy Policy</h1>
        <p style={S.meta}>Last updated: December 2026 &nbsp;·&nbsp; Effective immediately</p>

        <p style={S.p}>
          This page says what Intellixy (<a href="https://intellixy.originutech.in" style={S.a}>intellixy.originutech.in</a>) collects, why, and who gets it.
        </p>

        <hr style={S.divider} />

        <h2 style={S.h2}>1. What we collect</h2>
        <ul style={S.ul}>
          <li style={S.li}><strong style={{ color: "#101828" }}>Account</strong> — your email address and password, or your name, email address and picture if you use Google to sign in.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Documents</strong> — the files, photos and web pages you add.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Use</strong> — the questions you ask, the pages and features you use, and when.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Device</strong> — IP address, browser and operating system.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Payments</strong> — Razorpay handles them. We do not store card details.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>How you found us</strong> — one word, for example google or instagram.</li>
        </ul>

        <h2 style={S.h2}>2. Why we use it</h2>
        <p style={S.p}>
          To run Intellixy, answer your questions, take payments, send account emails, keep the service safe, make it better, and follow the law.
        </p>

        <h2 style={S.h2}>3. Your documents and AI</h2>
        <p style={S.p}>
          Your documents are private. Only your account can open them, or your Team workspace if you share them there.
        </p>
        <p style={S.p}>
          To answer you and make study tools, we send your questions and the content of your documents to one AI company, OpenAI. We do not use your documents to train AI models. By default, OpenAI does not train its models on content sent through its API.
        </p>
        <p style={S.p}>
          Please do not upload documents with personal or secret details.
        </p>

        <h2 style={S.h2}>4. Students under 18</h2>
        <p style={S.p}>
          You must be at least 13 to use Intellixy. If you are under 18, a parent or guardian must agree before you use it. A parent or guardian can email us to see or delete their child&apos;s data.
        </p>

        <h2 style={S.h2}>5. Who gets data</h2>
        <p style={S.p}>
          We do not sell your data. We share it only with:
        </p>
        <ul style={S.ul}>
          <li style={S.li}><strong style={{ color: "#101828" }}>Supabase</strong> — database and file storage.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>OpenAI</strong> — answers and study tools.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Google</strong> — sign-in and website statistics (Google Analytics).</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Meta</strong> — website and advert statistics (Meta pixel).</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Razorpay</strong> — payments.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Vercel</strong> — hosting.</li>
          <li style={S.li}>The authorities, if the law requires it.</li>
        </ul>

        <h2 style={S.h2}>6. Cookies</h2>
        <p style={S.p}>
          We use cookies to keep you signed in. Google Analytics and the Meta pixel set their own cookies. They show us how people find and use the website, and whether our adverts work. You can block or delete cookies in your browser settings.
        </p>

        <h2 style={S.h2}>7. Keeping and deleting</h2>
        <p style={S.p}>
          We keep your data while your account is active. On the Pro and Team plans you can delete a document at any time from the dashboard. On the Free plan, email us and we delete it for you. When your account is deleted, all your data is removed within 30 days.
        </p>

        <h2 style={S.h2}>8. Security</h2>
        <p style={S.p}>
          We use HTTPS, secure cloud storage and access controls. No website is 100% secure.
        </p>

        <h2 style={S.h2}>9. Your rights and contact</h2>
        <p style={S.p}>
          You can ask to see, export, correct or delete your data, and to stop emails you do not need. Email us at <a href="mailto:support@originutech.in" style={S.a}>support@originutech.in</a>.
        </p>

        <h2 style={S.h2}>10. Changes</h2>
        <p style={S.p}>
          If this policy changes, we put the new text and date on this page.
        </p>
      </div>
    </div>
  );
}
