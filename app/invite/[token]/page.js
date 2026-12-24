"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { IntellixyBrainIcon } from "@/app/components/IntellixyBrainIcon";
import "../../plain-page.css";

function Logo() {
  return (
    <a href="/" className="pp-logo">
      <IntellixyBrainIcon size={28} />
      Intellixy
    </a>
  );
}

const ROLE_LABELS = { owner: "Owner", admin: "Admin", member: "Member" };

export default function InvitePage() {
  const { token } = useParams();
  const router = useRouter();

  const [meta, setMeta]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState(null);
  const [joining, setJoining] = useState(false);
  const [joined, setJoined]   = useState(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/invite/${token}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.error) setError(json.error);
        else setMeta(json);
      })
      .catch(() => setError("Failed to load invite."))
      .finally(() => setLoading(false));
  }, [token]);

  // The sign-in page always ends on the dashboard, which sends the visitor back here once
  function rememberInvite() {
    try { localStorage.setItem("ix_return_share", JSON.stringify({ path: `/invite/${token}`, at: Date.now() })); } catch {}
  }

  async function handleAccept() {
    setJoining(true);
    try {
      const res = await fetch(`/api/invite/${token}`, { method: "POST" });
      const json = await res.json();

      if (!res.ok) {
        if (res.status === 401) {
          // Redirect to login, preserve token in returnUrl
          rememberInvite();
          router.push(`/login?returnUrl=/invite/${token}`);
          return;
        }
        setError(json.error || "Failed to accept invite");
        return;
      }

      setJoined(true);
      setTimeout(() => router.push("/dashboard?view=team"), 1800);
    } catch (e) {
      setError("Network error — please try again.");
    } finally {
      setJoining(false);
    }
  }

  if (loading) return (
    <div className="pp">
      <span className="pp-spin" />
    </div>
  );

  if (error) return (
    <div className="pp">
      <Logo />
      <div className="pp-card">
        <div className="pp-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        </div>
        <h1 className="pp-title">Invite unavailable</h1>
        <p className="pp-sub">{error}</p>
        <a href="/" className="pp-btn">Go to Intellixy →</a>
      </div>
    </div>
  );

  const roleLabel = ROLE_LABELS[meta.role] || meta.role;

  return (
    <div className="pp">
      <Logo />
      <div className="pp-card">
        <div className="pp-icon">
          <svg width="28" height="28" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="1.6" aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/>
          </svg>
        </div>

        {joined ? (
          <>
            <h1 className="pp-title">You're in!</h1>
            <p className="pp-sub">Redirecting to your workspace…</p>
          </>
        ) : (
          <>
            <p className="pp-kicker">You're invited to join</p>
            <h1 className="pp-title">{meta.workspaceName}</h1>
            <div className="pp-badge">{roleLabel}</div>

            {meta.inviterEmail && (
              <p className="pp-sub">
                Invited by <strong>{meta.inviterEmail}</strong>
              </p>
            )}

            <button onClick={handleAccept} disabled={joining} className="pp-btn">
              {joining ? "Joining…" : `Join ${meta.workspaceName} →`}
            </button>

            <p className="pp-fine">
              You need an Intellixy account to join.
              {" "}<a href="/login" onClick={rememberInvite} className="pp-link">Sign in</a>
            </p>
            <p className="pp-fine">
              Expires {new Date(meta.expiresAt).toLocaleDateString()}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
