"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";
import { Events } from "@/lib/analytics";
import { reportClientAuthError } from "@/lib/auth-logger";
import InAppBrowserNotice, { detectInAppBrowser, chromeIntentUrl } from "@/app/components/InAppBrowserNotice";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import { NoteWall, TypedAsk } from "@/app/components/landing/hm/NoteWall";
import "./login.css";

/* ─── Feature highlights shown in left panel ─────────────────────────────── */
const FEATURES = [
  {
    icon: (
      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
      </svg>
    ),
    title: "Answers with the page number",
    desc: "Ask any doubt and get a clear answer from your own notes, with the page it came from.",
  },
  {
    icon: (
      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
      </svg>
    ),
    title: "Quizzes and flashcards",
    desc: "Practise with quizzes and flashcards made from the same notes.",
  },
  {
    icon: (
      <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
      </svg>
    ),
    title: "English, Telugu or Hindi",
    desc: "Pick the language you want your answers in.",
  },
];

export default function LoginPage() {
  const router = useRouter();

  const [loading, setLoading]   = useState(false);
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode]         = useState("login"); // "login" | "signup" | "forgot"
  const [status, setStatus]     = useState(null);
  const [showPass, setShowPass] = useState(false);
  const [hasPendingRef, setHasPendingRef] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err    = params.get("error");
    const ref    = params.get("ref");

    if (err) {
      window.history.replaceState({}, document.title, "/login");
      setStatus({ type: "error", msg: decodeURIComponent(err) });
    }

    if (ref && /^[A-Z0-9]{4,12}$/i.test(ref)) {
      try { sessionStorage.setItem("pendingRefCode", ref.toUpperCase()); } catch {}
      setMode("signup");
    }

    // "Start free" links open the sign-up form; "Sign in" links open /login as before.
    if (params.get("mode") === "signup") setMode("signup");

    try {
      setHasPendingRef(!!sessionStorage.getItem("pendingRefCode"));
    } catch {}
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) router.push("/dashboard");
    });
  }, [router]);

  const handleGoogleLogin = async () => {
    // Google refuses sign-in inside Instagram/Facebook's in-app browsers.
    // On Android, hand the page to Chrome instead of starting a sign-in that will fail.
    const inApp = detectInAppBrowser();
    if (inApp?.android) {
      window.location.href = chromeIntentUrl(window.location.href);
      return;
    }
    Events.loginStart();
    setLoading(true);
    setStatus(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setStatus({ type: "error", msg: error.message });
      reportClientAuthError({ route: "login", error: error.message, provider: "google", email });
      setLoading(false);
    }
  };

  const handleEmailLogin = async () => {
    if (!email || !password) return setStatus({ type: "error", msg: "Enter your email and password." });
    setLoading(true);
    setStatus(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setStatus({ type: "error", msg: error.message });
      reportClientAuthError({ route: "login", error: error.message, provider: "email", email });
    } else {
      Events.loginComplete("email");
      router.push("/dashboard");
    }
    setLoading(false);
  };

  const handleEmailSignup = async () => {
    if (!email || !password) return setStatus({ type: "error", msg: "Enter your email and password." });
    setLoading(true);
    setStatus(null);
    Events.signupStart();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setStatus({ type: "error", msg: error.message });
      reportClientAuthError({ route: "signup", error: error.message, provider: "email", email });
    } else {
      Events.signupComplete("email");
      setStatus({ type: "success", msg: "Check your email to confirm your account." });
    }
    setLoading(false);
  };

  const handleForgotPassword = async () => {
    if (!email) return setStatus({ type: "error", msg: "Enter your email address first." });
    setLoading(true);
    setStatus(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      setStatus({ type: "error", msg: error.message });
    } else {
      setStatus({ type: "success", msg: "Password reset email sent. Check your inbox." });
    }
    setLoading(false);
  };

  const handleKeyDown = (e) => {
    if (e.key !== "Enter") return;
    if (mode === "forgot") handleForgotPassword();
    else if (mode === "signup") handleEmailSignup();
    else handleEmailLogin();
  };

  const isLogin  = mode === "login";
  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";

  return (
    <div className="lg">
      {/* ── The dark side: moving note pages and the typed line ───── */}
      <div className="lg-brand">
        <NoteWall />
        <div className="lg-shade" aria-hidden />

        <a href="/" className="lg-logo">
          <IntellixyBrainIcon size={28} />
          Intellixy
        </a>

        <div className="lg-copy">
          <h1 className="lg-line">Every doubt, answered from your own notes</h1>
          <TypedAsk className="lg-ask" />

          <ul className="lg-feats">
            {FEATURES.map((f, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.1, duration: 0.5 }}
              >
                <div className="lg-feat-ic">{f.icon}</div>
                <div>
                  <b>{f.title}</b>
                  <span>{f.desc}</span>
                </div>
              </motion.li>
            ))}
          </ul>
        </div>

        <p className="lg-free">Free plan: 10 PDFs and 50 questions. No card needed.</p>
      </div>

      {/* ── The form side ────────────────────────────────────────── */}
      <div className="lg-side">
        <motion.div
          className="lg-card"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Mode heading */}
          <AnimatePresence mode="wait">
            <motion.div
              key={mode + "-heading"}
              className="lg-head"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <h2 className="lg-title">
                {isLogin ? "Welcome to Intellixy" : isSignup ? "Create your account" : "Reset password"}
              </h2>
              <p className="lg-sub">
                {isLogin  ? "Enter your email and password to continue"
                : isSignup ? "Start for free — no credit card needed"
                :            "We'll send a reset link to your email"}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Referral bonus banner */}
          <AnimatePresence>
            {isSignup && hasPendingRef && (
              <motion.div
                className="lg-ref"
                initial={{ opacity: 0, height: 0, marginBottom: 0 }}
                animate={{ opacity: 1, height: "auto", marginBottom: 16 }}
                exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              >
                <span style={{ fontSize: 16 }}>🎁</span>
                <span>
                  <strong>+20 free credits</strong> waiting — create your account to claim!
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Status message */}
          <AnimatePresence>
            {status && (
              <motion.div
                key={status.msg}
                className={`lg-note ${status.type === "error" ? "error" : "success"}`}
                role={status.type === "error" ? "alert" : "status"}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                {status.msg}
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.22 }}
            >
              {/* Google OAuth */}
              {!isForgot && (
                <>
                  <InAppBrowserNotice />
                  <button className="lg-google" onClick={handleGoogleLogin} disabled={loading}>
                    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
                      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.5 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
                      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 16 19 13 24 13c3.1 0 5.8 1.1 7.9 3l5.7-5.7C34.5 6.5 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                      <path fill="#4CAF50" d="M24 44c5.2 0 10-1.9 13.7-5l-6.3-5.3C29.5 35.5 26.9 36.5 24 36.5c-5.3 0-9.7-3.1-11.3-7.4l-6.6 5.1C9.6 39.6 16.3 44 24 44z"/>
                      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.4 4.2-4.4 5.5l6.3 5.3C42.9 34.9 44 29.8 44 24c0-1.3-.1-2.6-.4-3.9z"/>
                    </svg>
                    {loading ? "Loading…" : isLogin ? "Continue with Google" : "Sign up with Google"}
                  </button>

                  <div className="lg-or">or continue with email</div>
                </>
              )}

              {/* Email */}
              <div className={`lg-field${isForgot ? " last" : ""}`}>
                <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/>
                </svg>
                <input
                  className="lg-input"
                  type="email"
                  placeholder="Email address"
                  aria-label="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={handleKeyDown}
                  autoComplete="email"
                />
              </div>

              {/* Password */}
              {!isForgot && (
                <div className="lg-field last">
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
                  </svg>
                  <input
                    className="lg-input"
                    type={showPass ? "text" : "password"}
                    placeholder="Password"
                    aria-label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={handleKeyDown}
                    autoComplete={isLogin ? "current-password" : "new-password"}
                  />
                  <button
                    type="button"
                    className="lg-eye"
                    aria-label={showPass ? "Hide password" : "Show password"}
                    onClick={() => setShowPass((v) => !v)}
                  >
                    {showPass ? (
                      <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"/>
                      </svg>
                    ) : (
                      <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                      </svg>
                    )}
                  </button>
                </div>
              )}

              {/* Primary button */}
              <motion.button
                className="lg-submit"
                onClick={isForgot ? handleForgotPassword : isSignup ? handleEmailSignup : handleEmailLogin}
                disabled={loading}
                whileTap={loading ? {} : { scale: 0.99 }}
              >
                {loading ? (
                  <>
                    <span className="lg-spin" />
                    Please wait…
                  </>
                ) : isForgot ? "Send Reset Link"
                  : isSignup  ? "Create Account"
                  : "Sign In"}
              </motion.button>

              {/* Shown on "Sign in" too: Google makes a new account there as well */}
              {!isForgot && (
                <p className="lg-agree">
                  By continuing, you agree to our{" "}
                  <a href="/terms" target="_blank" rel="noopener">Terms</a> and{" "}
                  <a href="/privacy-policy" target="_blank" rel="noopener">Privacy Policy</a>.{" "}
                  <b>If you are under 18, a parent or guardian must agree too.</b>
                </p>
              )}

              {/* Mode switcher */}
              <div className="lg-switch">
                {isLogin && (
                  <>
                    <button className="lg-link" onClick={() => { setMode("forgot"); setStatus(null); }}>
                      Forgot password?
                    </button>
                    <span>
                      Don&apos;t have an account?{" "}
                      <button className="lg-link" onClick={() => { setMode("signup"); setStatus(null); }}>
                        Sign up free
                      </button>
                    </span>
                  </>
                )}
                {isSignup && (
                  <span>
                    Already have an account?{" "}
                    <button className="lg-link" onClick={() => { setMode("login"); setStatus(null); }}>
                      Sign in
                    </button>
                  </span>
                )}
                {isForgot && (
                  <button className="lg-link" onClick={() => { setMode("login"); setStatus(null); }}>
                    ← Back to sign in
                  </button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
