"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// Google sends the login popup back here. supabase-js reads the session from the URL, then we close.
export default function Callback() {
  const [msg, setMsg] = useState("Signing you in...");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search + "&" + window.location.hash.slice(1));
    if (!supabase || params.get("error")) return setMsg(params.get("error_description") || "Sign in didn't complete. Close this window and try again.");
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return setMsg("Sign in didn't complete. Close this window and try again.");
      setMsg("You're signed in. You can close this window.");
      window.close();
    });
  }, []);
  return <main><p>{msg}</p></main>;
}
