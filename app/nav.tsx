"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { cachedStatus, rememberStatus } from "@/lib/billing-client";
import AuthBar from "./authbar";

export default function Nav() {
  const path = usePathname();
  const [credits, setCredits] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const t = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      if (!t) { setCredits(null); return; }
      const r = await fetch("/api/billing?lite=1", { headers: { authorization: `Bearer ${t}` } });
      if (r.ok) { const d = rememberStatus(await r.json()); setCredits(typeof d.credits === "number" ? d.credits : null); }
    } catch {}
  }, []);

  useEffect(() => {
    const c = cachedStatus()?.credits;
    if (typeof c === "number") setCredits(c);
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
  return (
    <header className="topnav noprint">
      <div className="topnav-in">
        <Link className="logo" href="/" aria-label="Negentropy home">Negentropy<i>.</i></Link>
        <nav aria-label="Main">
          <Link className={path === "/" ? "on" : ""} href="/">Build</Link>
          <Link className={path === "/pricing" ? "on" : ""} href="/pricing">Pricing</Link>
          {credits !== null && <Link className={`chip${credits === 0 ? " empty" : ""}`} href="/pricing">{credits} {credits === 1 ? "resume" : "resumes"} left</Link>}
        </nav>
        <AuthBar />
      </div>
    </header>
  );
}
