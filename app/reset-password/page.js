"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import "../plain-page.css";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  // "verifying" | "error" | "ready" | "success"
  const [pageState, setPageState] = useState("verifying");
  const [errorMsg, setErrorMsg] = useState("");
  const [resendEmail, setResendEmail] = useState("");
  const [resendLoading, setResendLoading] = useState(false);
  const [resendStatus, setResendStatus] = useState(null);

  useEffect(() => {
    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const errorCode = params.get("error_code");
      const errorDesc = params.get("error_description");

      // Supabase redirected here with an error (expired / invalid link)
      if (errorCode || errorDesc) {
        setErrorMsg(errorDesc?.replace(/\+/g, " ") || "Link is invalid or expired.");
        setPageState("error");
        return;
      }

      // New PKCE flow: ?code=xxx — exchange it for a session
      if (code) {
        try {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setErrorMsg(error.message);
            setPageState("error");
          } else {
            setPageState("ready");
          }
        } catch (err) {
          setErrorMsg(err.message);
          setPageState("error");
        }
        return;
      }

      // Legacy flow: #access_token hash — listen for PASSWORD_RECOVERY event
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
        if (event === "PASSWORD_RECOVERY") setPageState("ready");
      });

      const timer = setTimeout(() => {
        setPageState((prev) => {
          if (prev === "verifying") {
            setErrorMsg("No valid reset link detected. Please request a new one.");
            return "error";
          }
          return prev;
        });
      }, 6000);

      return () => { subscription.unsubscribe(); clearTimeout(timer); };
    };

    run();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus(null);
    if (password.length < 6) {
      setStatus({ type: "error", msg: "Password must be at least 6 characters." });
      return;
    }
    if (password !== confirm) {
      setStatus({ type: "error", msg: "Passwords do not match." });
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPageState("success");
      setTimeout(() => { router.push("/login"); }, 2500);
    } catch (err) {
      setStatus({ type: "error", msg: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async (e) => {
    e.preventDefault();
    setResendStatus(null);
    if (!resendEmail.trim()) return;
    setResendLoading(true);
    try {
      const res = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resendEmail }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setResendStatus({ type: "success", msg: "New reset email sent! Check your inbox." });
    } catch (err) {
      setResendStatus({ type: "error", msg: err.message });
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="pp">
      <a href="/" className="pp-logo">
        <IntellixyBrainIcon size={28} />
        Intellixy
      </a>
      <div className="pp-card">
        {pageState === "verifying" && (
          <>
            <h1 className="pp-title">Verifying reset link…</h1>
            <p className="pp-sub">Please wait</p>
            <span className="pp-spin" />
          </>
        )}

        {pageState === "error" && (
          <>
            <h1 className="pp-title">Reset link expired</h1>
            <p className="pp-sub">Request a new one below.</p>
            <p className="pp-note error">{errorMsg || "This link is invalid or has expired."}</p>
            <form onSubmit={handleResend} className="pp-form">
              <label className="pp-label">
                Your email address
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  suppressHydrationWarning
                  autoComplete="email"
                  className="pp-input"
                />
              </label>
              {resendStatus && (
                <p className={`pp-note ${resendStatus.type === "error" ? "error" : "success"}`}>{resendStatus.msg}</p>
              )}
              <button type="submit" disabled={resendLoading} className="pp-btn">
                {resendLoading ? "Sending…" : "Send New Reset Email"}
              </button>
              <button type="button" className="pp-link" onClick={() => { router.push("/login"); }}>
                ← Back to Sign In
              </button>
            </form>
          </>
        )}

        {pageState === "ready" && (
          <>
            <h1 className="pp-title">Set a new password</h1>
            <p className="pp-sub">At least 6 characters.</p>
            <form onSubmit={handleSubmit} className="pp-form">
              <label className="pp-label">
                New Password
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  suppressHydrationWarning
                  autoComplete="new-password"
                  className="pp-input"
                />
              </label>
              <label className="pp-label">
                Confirm Password
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  suppressHydrationWarning
                  autoComplete="new-password"
                  className="pp-input"
                />
              </label>
              {status && (
                <p className={`pp-note ${status.type === "error" ? "error" : "success"}`}>{status.msg}</p>
              )}
              <button type="submit" disabled={loading} className="pp-btn">
                {loading ? "Updating…" : "Update Password"}
              </button>
              <button type="button" className="pp-link" onClick={() => { router.push("/login"); }}>
                ← Back to Sign In
              </button>
            </form>
          </>
        )}

        {pageState === "success" && (
          <>
            <div className="pp-icon ok"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><polyline points="20 6 9 17 4 12" /></svg></div>
            <h1 className="pp-title">Password updated!</h1>
            <p className="pp-sub">Your password has been updated.<br />Redirecting to login…</p>
          </>
        )}
      </div>
    </div>
  );
}
