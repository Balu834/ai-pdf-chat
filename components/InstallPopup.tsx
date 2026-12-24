"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePWAInstall } from "@/hooks/usePWAInstall";

const DISMISSED_KEY = "pwa-install-dismissed";

export default function InstallPopup() {
  const { isInstallable, installApp } = usePWAInstall();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isInstallable) return;
    if (sessionStorage.getItem(DISMISSED_KEY)) return;

    // Show after 4 seconds — enough time for the page to feel stable
    const timer = setTimeout(() => setVisible(true), 4000);
    return () => clearTimeout(timer);
  }, [isInstallable]);

  function dismiss() {
    setVisible(false);
    sessionStorage.setItem(DISMISSED_KEY, "1");
  }

  async function handleInstall() {
    setVisible(false);
    await installApp();
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          // x: "-50%" lives in the animation: a CSS transform here would be
          // overwritten by framer-motion's y animation and push the card off-centre.
          initial={{ x: "-50%", y: 120, opacity: 0 }}
          animate={{ x: "-50%", y: 0, opacity: 1 }}
          exit={{ x: "-50%", y: 120, opacity: 0 }}
          transition={{ type: "spring", stiffness: 340, damping: 30 }}
          style={{
            position: "fixed",
            bottom: 20,
            left: "50%",
            width: "calc(100% - 32px)",
            maxWidth: 420,
            zIndex: 9999,
            background: "#FFFFFF",
            border: "1px solid #EBDDD2",
            borderRadius: 16,
            padding: "18px 20px",
            boxShadow: "0 12px 40px rgba(71,42,31,0.14)",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
            {/* Icon */}
            <div style={{
              width: 46, height: 46, borderRadius: 12, flexShrink: 0,
              background: "#F7E8DC",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 22,
            }}>
              📄
            </div>

            {/* Text */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 14.5, fontWeight: 600, color: "#472A1F", letterSpacing: "-0.2px" }}>
                Install Intellixy
              </p>
              <p style={{ margin: "3px 0 0", fontSize: 12.5, color: "#475467", lineHeight: 1.5 }}>
                Get faster access — chat with PDFs right from your home screen.
              </p>
            </div>

            {/* Close */}
            <button
              onClick={dismiss}
              aria-label="Dismiss"
              style={{
                background: "none", border: "none", cursor: "pointer",
                color: "#9AA0A6", fontSize: 18, padding: "0 0 0 4px",
                lineHeight: 1, flexShrink: 0,
              }}
            >
              ×
            </button>
          </div>

          {/* Actions */}
          <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
            <button
              onClick={dismiss}
              style={{
                flex: 1, padding: "10px 0", fontSize: 13, fontWeight: 600,
                background: "transparent", border: "1px solid #D9C4B6",
                borderRadius: 8, color: "#472A1F", cursor: "pointer",
              }}
            >
              Not now
            </button>
            <button
              onClick={handleInstall}
              style={{
                flex: 2, padding: "10px 0", fontSize: 13, fontWeight: 600,
                background: "#644231",
                border: "none", borderRadius: 8, color: "#FFFFFF", cursor: "pointer",
                letterSpacing: "-0.1px",
              }}
            >
              Install App
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
