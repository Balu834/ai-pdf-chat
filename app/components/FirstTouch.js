"use client";
import { useEffect } from "react";
import { STORAGE_KEY, OWN_HOSTS, afterSignIn, firstTouchWord } from "@/lib/signup-source.mjs";

// The sign-in cookie of this browser (and its numbered parts), not the one that only starts a sign-in.
const SIGNED_IN = /(?:^|;\s*)sb-[^=;]+-auth-token(?:\.\d+)?=/;

/**
 * Works out, once, the one word that says where this visitor came from
 * (lib/signup-source.mjs) and keeps only that word in this browser, until the
 * dashboard hands it to the new account. A stored word is never replaced.
 *
 * Nothing is worked out and nothing is stored when the browser sends Global
 * Privacy Control, when a word is there already, on the way back from sign-in,
 * or when the browser is signed in already: the account then has no word.
 *
 * It shows nothing, and whatever goes wrong in it ends in "no word".
 */
export default function FirstTouch() {
  useEffect(() => {
    try {
      if (navigator.globalPrivacyControl === true) return;
      if (localStorage.getItem(STORAGE_KEY)) return;
      const { pathname, search, hostname } = window.location;
      if (afterSignIn(pathname, search) || SIGNED_IN.test(document.cookie)) return;
      localStorage.setItem(STORAGE_KEY, firstTouchWord(search, document.referrer, [...OWN_HOSTS, hostname]));
    } catch {}
  }, []);
  return null;
}
