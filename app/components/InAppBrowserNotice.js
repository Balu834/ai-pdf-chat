"use client";
import { useEffect, useState } from "react";
import { STORAGE_KEY, carryWord } from "@/lib/signup-source.mjs";

// Google blocks sign-in inside the built-in browsers of apps like Instagram and
// Facebook ("disallowed_useragent"). People who tap our link in those apps see
// Google fail. This notice spots those browsers and helps them open the page in
// Chrome or Safari, where Google sign-in works. Email sign-in works anywhere.

const APPS = [
  { re: /Instagram/i, name: "Instagram" },
  { re: /FBAN|FBAV|FB_IAB|FBIOS|FB4A|MessengerForiOS|\bOrca-Android/i, name: "Facebook" },
  { re: /LinkedInApp/i, name: "LinkedIn" },
  { re: /Snapchat/i, name: "Snapchat" },
  { re: /\bLine\//i, name: "LINE" },
  { re: /Twitter|TwitterAndroid/i, name: "X" },
];

export function detectInAppBrowser() {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent || "";
  const app = APPS.find(a => a.re.test(ua));
  if (!app) return null;
  return { name: app.name, android: /Android/i.test(ua), ios: /iPhone|iPad|iPod/i.test(ua) };
}

// Android: an intent link opens the same page in Chrome.
export function chromeIntentUrl(href) {
  // Chrome starts with empty storage: the one word about where this visitor
  // came from (lib/signup-source.mjs) goes along in the address.
  try { href = carryWord(href, localStorage.getItem(STORAGE_KEY)); } catch {}
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}

export default function InAppBrowserNotice() {
  const [info, setInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { setInfo(detectInAppBrowser()); }, []);
  if (!info) return null;

  const href = typeof window !== "undefined" ? window.location.href : "";

  const copy = async () => {
    try { await navigator.clipboard.writeText(href); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt("Copy this link and open it in Chrome or Safari:", href); }
  };

  return (
    <div role="note" style={{
      background: "#FFF7ED", border: "1px solid #FDBA74", borderRadius: 12,
      padding: "12px 14px", marginBottom: 14, color: "#7C2D12", fontSize: 13.5, lineHeight: 1.5,
    }}>
      <strong style={{ display: "block", marginBottom: 4, fontSize: 14 }}>
        Google sign-in doesn&apos;t work inside the {info.name} app
      </strong>
      {info.android
        ? "Open this page in Chrome to continue with Google, or sign in with your email below."
        : info.ios
          ? "Tap the ••• menu and choose Open in browser (or Open in Safari), or sign in with your email below."
          : "Open this page in your phone's browser to continue with Google, or sign in with your email below."}
      <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        {info.android && (
          <a href={chromeIntentUrl(href)} style={{
            background: "#EA580C", color: "#fff", fontWeight: 700, fontSize: 13.5,
            padding: "8px 14px", borderRadius: 10, textDecoration: "none",
          }}>Open in Chrome</a>
        )}
        <button type="button" onClick={copy} style={{
          background: "#fff", color: "#7C2D12", fontWeight: 700, fontSize: 13.5,
          padding: "8px 14px", borderRadius: 10, border: "1px solid #FDBA74", cursor: "pointer",
        }}>{copied ? "Link copied" : "Copy link"}</button>
      </div>
    </div>
  );
}
