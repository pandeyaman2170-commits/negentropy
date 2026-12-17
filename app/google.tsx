"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function GoogleButton() {
  const [enabled, setEnabled] = useState(false);
  const [msg, setMsg] = useState("");

  // Only show the button once Google is switched on in Supabase.
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "" } })
      .then(r => r.json()).then(s => setEnabled(!!s?.external?.google)).catch(() => {});
  }, []);

  if (!enabled || !supabase) return null;

  async function start() {
    setMsg("");
    // Open the window synchronously, or the browser's popup blocker stops it.
    const popup = window.open("", "negentropy-google", "width=500,height=650");
    if (!popup) return setMsg("Your browser blocked the Google window. Allow popups for this site and try again.");
    const { data, error } = await supabase!.auth.signInWithOAuth({
      provider: "google",
      options: { skipBrowserRedirect: true, redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
    });
    if (error || !data.url) { popup.close(); return setMsg(error?.message || "Could not start Google sign in."); }
    popup.location.href = data.url;
  }

  return <>
    <button type="button" className="google" onClick={start}>
      <b>G</b> Continue with Google
    </button>
    {msg && <p className="error">{msg}</p>}
    <div className="or">or use email</div>
  </>;
}
