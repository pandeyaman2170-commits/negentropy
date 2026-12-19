"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { CV } from "@/lib/pdf";
import { auth } from "@/lib/auth-bus";
import GoogleButton from "./google";

type Row = { id: string; title: string; updated_at: string; cv: CV };
type Cb = { onLogin: () => void; onCancel: () => void };

export default function AuthBar() {
  const router = useRouter();
  const path = usePathname();
  const bridge = useSyncExternalStore(auth.subscribe, auth.getBridge, () => null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [panel, setPanel] = useState<"" | "auth" | "list">("");
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const cb = useRef<Cb | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  // However the person signs in (email here, or Google in another window), close the dialog and carry on.
  useEffect(() => {
    if (panel !== "auth" || !supabase) return;
    if (session) {
      const done = cb.current; cb.current = null;
      setPanel(""); setMsg(""); done?.onLogin();
      return;
    }
    const t = setInterval(async () => {
      const { data } = await supabase!.auth.getSession();
      if (data.session) setSession(data.session);
    }, 700);
    return () => clearInterval(t);
  }, [panel, session]);

  useEffect(() => {
    if (!panel) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const click = (e: MouseEvent) => { if (panel === "list" && box.current && !box.current.contains(e.target as Node)) setPanel(""); };
    document.addEventListener("keydown", key); document.addEventListener("mousedown", click);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("mousedown", click); };
  });
  useEffect(() => { setPanel(p => (p === "list" ? "" : p)); }, [path]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("resumes").select("id,title,updated_at,cv").order("updated_at", { ascending: false });
    if (error) { setRows([]); return setMsg(error.message); }
    setRows(data as Row[]);
  }, []);

  const open = (asSignup: boolean, callbacks: Cb | null = null) => { cb.current = callbacks; setSignup(asSignup); setMsg(""); setPanel("auth"); };
  function close() {
    if (panel === "auth") { const c = cb.current; cb.current = null; setPassword(""); setMsg(""); c?.onCancel(); }
    setPanel("");
  }

  async function save(asNew: boolean): Promise<string | null> {
    if (!session || !supabase) return null;
    const b = auth.getBridge();
    if (!b?.cv) return "Nothing to save.";
    const row = { title: [b.cv.name, b.cv.headline].filter(Boolean).join(" · ").slice(0, 200) || "Resume", cv: b.cv, updated_at: new Date().toISOString() };
    const q = b.savedId && !asNew ? supabase.from("resumes").update(row).eq("id", b.savedId) : supabase.from("resumes").insert(row);
    const { data, error } = await q.select("id").single();
    if (error) return `Could not save: ${error.message}`;
    b.onSaved(data.id);
    return "Saved to your account.";
  }

  // The latest functions, so the one registration below never goes stale.
  const live = useRef({ ask: (c: Cb) => open(true, c), save });
  live.current = { ask: (c: Cb) => open(true, c), save };
  useEffect(() => {
    auth.register({ ask: c => live.current.ask(c), save: a => live.current.save(a) });
    return () => auth.register(null);
  }, []);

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

  async function remove(id: string) {
    if (!confirm("Delete this resume permanently?")) return;
    const { error } = await db.from("resumes").delete().eq("id", id);
    if (error) return setMsg(error.message);
    if (id === auth.getBridge()?.savedId) auth.getBridge()?.onSaved(null);
    load();
  }

  return (
    <div className="authbar" ref={box}>
      {!ready ? <span className="authwait" aria-hidden /> : session ? <>
        <button className="ghost" aria-expanded={panel === "list"} onClick={() => { setMsg(""); if (panel !== "list") { setRows(null); load(); } setPanel(panel === "list" ? "" : "list"); }}>My resumes</button>
        <button className="ghost" onClick={async () => {
          await db.auth.signOut({ scope: "local" });
          // Leave nothing behind for the next person on this device.
          try { localStorage.removeItem("negentropy:resume"); } catch {}
          window.location.reload();
        }}>Log out</button>
      </> : <>
        <button className="ghost" onClick={() => open(false)}>Log in</button>
        <button onClick={() => open(true)}>Sign up</button>
      </>}

      {session && panel === "list" && <div className="popover" role="dialog" aria-label="My resumes">
        <b>My resumes</b>
        {rows === null && <p className="muted">Loading...</p>}
        {rows?.length === 0 && <p className="muted">Nothing saved yet. Build a resume and choose Save to my account.</p>}
        {msg && <p className="error">{msg}</p>}
        {rows?.map(r => <div className="saved" key={r.id}>
          <div><span className="rt">{r.title}</span><small className="muted">{new Date(r.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small></div>
          <div>
            <button className="ghost sm" onClick={() => { setPanel(""); if (path !== "/") router.push("/"); auth.open(r.id, r.cv); }}>Open</button>
            <button className="ghost sm" onClick={() => remove(r.id)}>Delete</button>
          </div>
        </div>)}
      </div>}

      {!session && panel === "auth" && <div className="modal" role="dialog" aria-modal="true" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
        <form className="card" onSubmit={submit}>
          <button type="button" className="ghost close" aria-label="Close" onClick={close}>✕</button>
          <h2>{signup ? "Create your account" : "Log in"}</h2>
          <GoogleButton />
          <label>Email</label>
          <input type="email" required autoFocus autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
          <label>Password</label>
          <input type="password" required minLength={6} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} />
          {msg && <p className="notice" role="status">{msg}</p>}
          <div className="row">
            <button disabled={busy}>{signup ? "Sign up" : "Log in"}</button>
            <button type="button" className="ghost" onClick={() => { setSignup(!signup); setMsg(""); }}>{signup ? "I have an account" : "New here? Sign up"}</button>
          </div>
        </form>
      </div>}
    </div>
  );
}
