"use client";
import { useCallback, useEffect, useImperativeHandle, useState, type Ref } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { CV } from "@/lib/pdf";
import GoogleButton from "./google";

type Row = { id: string; title: string; updated_at: string; cv: CV };
export type AccountHandle = { save: () => Promise<string | null>; ask: () => void };
type Props = { ref?: Ref<AccountHandle>; onLogin: () => void; onCancel: () => void; cv: CV | null; savedId: string | null; onSaved: (id: string | null) => void; onOpen: (id: string, cv: CV) => void; onSignOut: () => void };

export default function Account({ ref, onLogin, onCancel, cv, savedId, onSaved, onOpen, onSignOut }: Props) {
  const [session, setSession] = useState<Session | null>(null);
  const [panel, setPanel] = useState<"" | "auth" | "list">("");
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // However the user signs in (email here, or Google in another window), close the dialog and resume.
  useEffect(() => {
    if (panel !== "auth" || !supabase) return;
    if (session) { setPanel(""); setMsg(""); onLogin(); return; }
    const t = setInterval(async () => {
      const { data } = await supabase!.auth.getSession();
      if (data.session) setSession(data.session);
    }, 700);
    return () => clearInterval(t);
  }, [panel, session, onLogin]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("resumes").select("id,title,updated_at,cv").order("updated_at", { ascending: false });
    if (error) return setMsg(error.message);
    setRows(data as Row[]);
  }, []);

  // Resolves to a status message, or null when there is no account to save to.
  useImperativeHandle(ref, () => ({
    save: async () => (session ? save(false) : null),
    ask: () => { setSignup(true); setMsg(""); setPanel("auth"); },
  }));

  const openAuth = (asSignup: boolean) => { setSignup(asSignup); setMsg(""); setPanel("auth"); };
  const closeAuth = () => { setPanel(""); setMsg(""); setPassword(""); onCancel(); };

  if (!supabase) return null;
  const db = supabase;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const creds = { email, password };
    const { data, error } = signup
      ? await db.auth.signUp({ ...creds, options: { emailRedirectTo: window.location.origin } })
      : await db.auth.signInWithPassword(creds);
    setBusy(false);
    if (error) return setMsg(error.message);
    setPassword("");
    if (!data.session) setMsg("Check your email for a confirmation link, then log in.");
  }

  async function save(asNew: boolean): Promise<string> {
    if (!cv || !supabase) return "Nothing to save.";
    const db = supabase;
    setBusy(true); setMsg("");
    const row = { title: [cv.name, cv.headline].filter(Boolean).join(" · ").slice(0, 200) || "Resume", cv, updated_at: new Date().toISOString() };
    const q = savedId && !asNew ? db.from("resumes").update(row).eq("id", savedId) : db.from("resumes").insert(row);
    const { data, error } = await q.select("id").single();
    setBusy(false);
    if (error) { const m = `Could not save: ${error.message}`; setMsg(m); return m; }
    onSaved(data.id); setMsg("Saved.");
    if (panel === "list") load();
    return "Saved to your account.";
  }

  async function remove(id: string) {
    if (!confirm("Delete this resume permanently?")) return;
    const { error } = await db.from("resumes").delete().eq("id", id);
    if (error) return setMsg(error.message);
    if (id === savedId) onSaved(null);
    load();
  }

  return (
    <div className="account">
      <div className="actions">
        {session ? <>
          {cv && <button disabled={busy} onClick={() => save(false)}>{savedId ? "Save changes" : "Save resume"}</button>}
          {cv && savedId && <button className="ghost" disabled={busy} onClick={() => save(true)}>Save as new</button>}
          <button className="ghost" onClick={() => { setMsg(""); if (panel !== "list") load(); setPanel(panel === "list" ? "" : "list"); }}>My resumes</button>
          <button className="ghost" onClick={async () => { await db.auth.signOut({ scope: "local" }); setRows([]); setPanel(""); setMsg(""); onSignOut(); }}>Log out</button>
        </> : <>
          <button className="ghost" onClick={() => openAuth(false)}>Log in</button>
          <button onClick={() => openAuth(true)}>Sign up</button>
        </>}
      </div>
      {msg && panel !== "auth" && <p className="muted" role="status">{msg}</p>}
      {!session && panel === "auth" && <div className="modal" role="dialog" aria-modal="true"><form className="card" onSubmit={submit}>
        <button type="button" className="ghost close" aria-label="Close" onClick={closeAuth}>✕</button>
        <b>{signup ? "Create your account" : "Log in"}</b>
        <GoogleButton />
        <label>Email</label>
        <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <label>Password</label>
        <input type="password" required minLength={6} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} />
        <div>
          <button disabled={busy}>{signup ? "Sign up" : "Log in"}</button>
          <button type="button" className="ghost" onClick={() => { setSignup(!signup); setMsg(""); }}>{signup ? "I have an account" : "New here? Sign up"}</button>
        </div>
        {msg && <p className="muted" role="status">{msg}</p>}
      </form></div>}
      {session && panel === "list" && <div className="card">
        <b>My resumes</b>
        {rows.length === 0 && <p className="muted">Nothing saved yet.</p>}
        {rows.map(r => <div className="saved" key={r.id}>
          <div>{r.title}<br /><small className="muted">{new Date(r.updated_at).toLocaleString()}</small></div>
          <div>
            <button className="ghost" onClick={() => { onOpen(r.id, r.cv); setPanel(""); setMsg(""); }}>Open</button>
            <button className="ghost" onClick={() => remove(r.id)}>Delete</button>
          </div>
        </div>)}
      </div>}
    </div>
  );
}
