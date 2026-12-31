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
          Intellixy ("we", "our", or "us") operates the website{" "}
          <a href="https://intellixy.originutech.in" style={S.a}>intellixy.originutech.in</a>.
          This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our website or use our service.
        </p>

        <hr style={S.divider} />

        <h2 style={S.h2}>1. Information We Collect</h2>
        <p style={S.p}>We collect the following categories of information:</p>
        <ul style={S.ul}>
          <li style={S.li}><strong style={{ color: "#101828" }}>Account information</strong> — email address and password when you register.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Uploaded documents</strong> — PDFs, photos, Word and text files, and web pages you add to use our service. These are stored securely and only accessible by you.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Usage data</strong> — pages visited, features used, questions asked, and timestamps.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Payment information</strong> — processed securely by Razorpay. We do not store card details on our servers.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Device/browser data</strong> — IP address, browser type, and operating system for security and analytics.</li>
          <li style={S.li}>We keep one word about how you found us, for example google or instagram.</li>
        </ul>

        <h2 style={S.h2}>2. How We Use Your Information</h2>
        <ul style={S.ul}>
          <li style={S.li}>To provide and operate the Intellixy service.</li>
          <li style={S.li}>To process payments and manage your subscription.</li>
          <li style={S.li}>To generate AI responses based on your uploaded documents.</li>
          <li style={S.li}>To send transactional emails (account confirmation, password reset).</li>
          <li style={S.li}>To monitor and improve performance, security, and reliability.</li>
          <li style={S.li}>To comply with legal obligations.</li>
        </ul>

        <h2 style={S.h2}>3. Document Storage & AI Processing</h2>
        <p style={S.p}>
          Files you upload are stored in Supabase secure cloud storage. Documents are private and accessible only to your account, or to your Team workspace if you share them there.
        </p>
        <p style={S.p}>
          To answer your questions and make study tools, the content of your documents is sent to AI services from two companies. Google (Gemini) reads scanned pages, photos and YouTube links, and makes some study tools, such as mind maps, formula sheets, the daily quiz and solved question papers. OpenAI writes the other answers.
        </p>
        <p style={S.p}>
          We do not use your documents to train AI models. By default, OpenAI does not train its models on content sent through its API. Google may use the content it receives to improve its products and AI models, and people at Google may read parts of it. Please do not upload documents with personal or secret details.
        </p>

        <h2 style={S.h2}>4. Data Sharing</h2>
        <p style={S.p}>We do not sell your personal data. We share data only with:</p>
        <ul style={S.ul}>
          <li style={S.li}><strong style={{ color: "#101828" }}>Supabase</strong> — database and storage provider.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>OpenAI</strong> — AI processing of document content.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Google</strong> — AI processing of document content (Gemini), and website statistics (Google Analytics).</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Meta</strong> — website and advert statistics (Meta pixel).</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Razorpay</strong> — payment processing.</li>
          <li style={S.li}><strong style={{ color: "#101828" }}>Vercel</strong> — hosting and deployment.</li>
          <li style={S.li}>Law enforcement, if required by applicable law.</li>
        </ul>

        <h2 style={S.h2}>5. Data Retention</h2>
        <p style={S.p}>
          We retain your account data and uploaded documents as long as your account is active. On the Pro and Team plans you can delete a document at any time from the dashboard. On the Free plan, email us and we delete it for you. Upon account deletion, all your data is permanently removed within 30 days.
        </p>

        <h2 style={S.h2}>6. Security</h2>
        <p style={S.p}>
          We implement industry-standard security measures including HTTPS encryption, secure cloud storage, and access controls. However, no method of transmission over the internet is 100% secure.
        </p>

        <h2 style={S.h2}>7. Cookies</h2>
        <p style={S.p}>
          We use essential cookies to keep you signed in. We also use Google Analytics and the Meta pixel, which set their own cookies. They show us how people find and use the website, and whether our adverts work. You can block or delete these cookies in your browser settings.
        </p>

        <h2 style={S.h2}>8. Your Rights</h2>
        <ul style={S.ul}>
          <li style={S.li}>Access or export your personal data.</li>
          <li style={S.li}>Correct inaccurate data.</li>
          <li style={S.li}>Request deletion of your account and data.</li>
          <li style={S.li}>Opt out of non-essential communications.</li>
        </ul>
        <p style={S.p}>To exercise these rights, email us at <a href="mailto:support@originutech.in" style={S.a}>support@originutech.in</a>.</p>

        <h2 style={S.h2}>9. Children's Privacy</h2>
        <p style={S.p}>
          Intellixy is not directed to children under 13. We do not knowingly collect personal information from children.
        </p>

        <h2 style={S.h2}>10. Changes to This Policy</h2>
        <p style={S.p}>
          We may update this Privacy Policy. We will notify you of significant changes by posting the new policy on this page with an updated date.
        </p>

        <h2 style={S.h2}>11. Contact Us</h2>
        <p style={S.p}>
          For privacy-related questions, contact us at:<br />
          📧 <a href="mailto:support@originutech.in" style={S.a}>support@originutech.in</a><br />
          🌐 <a href="https://intellixy.originutech.in" style={S.a}>intellixy.originutech.in</a>
        </p>
      </div>
    </div>
  );
}
