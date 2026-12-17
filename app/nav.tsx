"use client";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function Nav() {
  const path = usePathname();
  const [credits, setCredits] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const t = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      if (!t) return setCredits(null);
      const r = await fetch("/api/billing?lite=1", { headers: { authorization: `Bearer ${t}` } });
      if (r.ok) { const d = await r.json(); setCredits(typeof d.credits === "number" ? d.credits : null); }
    } catch {}
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("credits-changed", refresh);
    // Deferred: supabase-js deadlocks if its own methods are awaited inside this callback.
    const sub = supabase?.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("credits-changed", refresh);
      sub?.data.subscription.unsubscribe();
    };
  }, [refresh]);

  if (path.startsWith("/auth/")) return null;
  // From the builder, open Pricing in a new tab so an unfinished resume is not lost.
  const away = path === "/" ? { target: "_blank", rel: "noopener" } : {};
  return (
    <nav className="nav noprint" aria-label="Main">
      <a className="logo" href="/">Negentropy</a>
      <a className={path === "/" ? "on" : ""} href="/">Build</a>
      <a className={path === "/pricing" ? "on" : ""} href="/pricing" {...away}>Pricing</a>
      {credits !== null && <a className={`chip${credits === 0 ? " empty" : ""}`} href="/pricing" {...away}>{credits} {credits === 1 ? "resume" : "resumes"} left</a>}
    </nav>
  );
}
