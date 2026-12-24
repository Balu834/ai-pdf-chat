"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import "../plain-page.css";

export default function SuccessPage() {
  const router = useRouter();
  const [count, setCount] = useState(5);

  useEffect(() => {
    if (count <= 0) { router.push("/dashboard?upgraded=1"); return; }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [count]);

  return (
    <div className="pp">
      <a href="/" className="pp-logo">
        <IntellixyBrainIcon size={28} />
        Intellixy
      </a>
      <div className="pp-card">
        <div className="pp-icon ok"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="20 6 9 17 4 12" /></svg></div>
        <p className="pp-kicker">Intellixy Pro Activated</p>
        <h1 className="pp-title">Welcome to Pro!</h1>
        <p className="pp-sub">
          Your payment was successful. You now have unlimited PDF uploads and questions.
        </p>

        <ul className="pp-list">
          {[
            "Unlimited PDF uploads",
            "Unlimited questions per day",
            "AI Insights panel",
            "PDF Compare feature",
            "Priority support",
          ].map((f) => (
            <li key={f}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="20 6 9 17 4 12" /></svg>
              {f}
            </li>
          ))}
        </ul>

        <a href="/dashboard?upgraded=1" className="pp-btn">Go to Dashboard</a>
        <p className="pp-fine">Redirecting in {count}s…</p>
      </div>
    </div>
  );
}
