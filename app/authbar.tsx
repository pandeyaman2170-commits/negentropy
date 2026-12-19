"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { CV } from "@/lib/pdf";
import { auth } from "@/lib/auth-bus";
import { cleanEmail, emailError, friendly, nameError, passwordError, strength } from "@/lib/validate";
import GoogleButton from "./google";

type Row = { id: string; title: string; updated_at: string; cv: CV };
type Cb = { onLogin: () => void; onCancel: () => void };
type Mode = "login" | "signup" | "forgot" | "reset";
type Errs = { name?: string; email?: string; password?: string };

export default function AuthBar() {
  const router = useRouter();
  const path = usePathname();
  const bridge = useSyncExternalStore(auth.subscribe, auth.getBridge, () => null);
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [panel, setPanel] = useState<"" | "auth" | "list">("");
  const [mode, setMode] = useState<Mode>("login");
  const signup = mode === "signup";
  const [name, setName] = useState("");
  const [errs, setErrs] = useState<Errs>({});
  const [showPw, setShowPw] = useState(false);
  const [info, setInfo] = useState("");
  const [waiting, setWaiting] = useState(""); // an address that still has to confirm
  const [cool, setCool] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const cb = useRef<Cb | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s); setReady(true);
      // Opened from a password-reset email: ask for the new password.
      if (event === "PASSWORD_RECOVERY") { setMode("reset"); setPanel("auth"); }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // However the person signs in (email here, or Google in another window), close the dialog and carry on.
  useEffect(() => {
    if (panel !== "auth" || !supabase || mode === "reset") return;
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
  }, [panel, session, mode]);

  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool(cool - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);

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

  const open = (asSignup: boolean, callbacks: Cb | null = null) => {
    cb.current = callbacks; setMode(asSignup ? "signup" : "login"); setMsg(""); setInfo(""); setErrs({}); setWaiting(""); setShowPw(false); setPanel("auth");
  };
  const go = (m: Mode) => { setMode(m); setMsg(""); setInfo(""); setErrs({}); setWaiting(""); setShowPw(false); };
  function close() {
    if (panel === "auth") { const c = cb.current; cb.current = null; setPassword(""); setMsg(""); setInfo(""); c?.onCancel(); }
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
  const who = String(session?.user.user_metadata?.full_name || session?.user.email || "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(""); setInfo("");
    const em = cleanEmail(email);
    if (mode === "forgot") {
      const ee = emailError(em);
      if (ee) return setErrs({ email: ee });
      setErrs({}); setBusy(true);
      const { error } = await db.auth.resetPasswordForEmail(em, { redirectTo: window.location.origin });
      setBusy(false);
      return error ? setMsg(friendly(error.message)) : setInfo("If an account exists for that email, we've sent a reset link. Check your inbox and spam folder.");
    }
    if (mode === "reset") {
      const pe = passwordError(password);
      if (pe) return setErrs({ password: pe });
      setErrs({}); setBusy(true);
      const { error } = await db.auth.updateUser({ password });
      setBusy(false);
      if (error) return setMsg(friendly(error.message));
      setPassword(""); setPanel(""); setMode("login");
      return;
    }
    const next: Errs = {};
    if (signup) { const ne = nameError(name); if (ne) next.name = ne; }
    const ee = emailError(em, signup); if (ee) next.email = ee;
    const pe = signup ? passwordError(password, em) : password ? null : "Enter your password."; if (pe) next.password = pe;
    setErrs(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    if (signup) {
      const { data, error } = await db.auth.signUp({ email: em, password, options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim().replace(/\s+/g, " ") } } });
      setBusy(false);
      if (error) return setMsg(friendly(error.message));
      // With "Confirm email" on, an address that already has an account comes back with no identities.
      if (data.user && data.user.identities?.length === 0) { go("login"); return setMsg("An account with this email already exists. Log in instead."); }
      setPassword("");
      if (!data.session) { setWaiting(em); setCool(30); setInfo(`We sent a confirmation link to ${em}. Open it to finish signing up. Check spam if you don't see it.`); }
      return;
    }
    const { error } = await db.auth.signInWithPassword({ email: em, password });
    setBusy(false);
    if (error) { if (/not confirmed/i.test(error.message)) { if (em !== waiting) setCool(0); setWaiting(em); } return setMsg(friendly(error.message)); }
    setPassword("");
  }

  async function resend() {
    setBusy(true); setMsg("");
    const { error } = await db.auth.resend({ type: "signup", email: waiting, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) return setMsg(friendly(error.message));
    setCool(30); setInfo(`We sent another link to ${waiting}.`);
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
        <span className="avatar" title={`${who} (${session.user.email})`} aria-hidden>{who.trim().charAt(0).toUpperCase()}</span>
        <span className="who">{who.split(" ")[0]}</span>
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

      {panel === "auth" && (mode === "reset" || !session) && createPortal(<div className="modal" role="dialog" aria-modal="true" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
        <form className="card" onSubmit={submit} noValidate>
          <button type="button" className="ghost close" aria-label="Close" onClick={close}>✕</button>
          <h2>{{ login: "Log in", signup: "Create your account", forgot: "Reset your password", reset: "Set a new password" }[mode]}</h2>
          {(mode === "login" || mode === "signup") && <GoogleButton />}
          {mode === "signup" && <>
            <label htmlFor="a-name">Full name</label>
            <input id="a-name" autoFocus autoComplete="name" value={name} aria-invalid={!!errs.name} aria-describedby="e-name" onChange={e => setName(e.target.value)} onBlur={() => name && setErrs(x => ({ ...x, name: nameError(name) ?? undefined }))} />
            <p className="fielderr" id="e-name" role="alert">{errs.name}</p>
          </>}
          {mode !== "reset" && <>
            <label htmlFor="a-email">Email</label>
            <input id="a-email" type="email" autoFocus={mode !== "signup"} autoComplete="email" inputMode="email" value={email} aria-invalid={!!errs.email} aria-describedby="e-email" onChange={e => setEmail(e.target.value)} onBlur={() => email && setErrs(x => ({ ...x, email: emailError(email, signup) ?? undefined }))} />
            <p className="fielderr" id="e-email" role="alert">{errs.email}</p>
          </>}
          {mode !== "forgot" && <>
            <label htmlFor="a-pw">{mode === "reset" ? "New password" : "Password"}</label>
            <div className="pw">
              <input id="a-pw" type={showPw ? "text" : "password"} autoFocus={mode === "reset"} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} aria-invalid={!!errs.password} aria-describedby="e-pw" onChange={e => setPassword(e.target.value)} />
              <button type="button" className="eye" aria-pressed={showPw} onClick={() => setShowPw(!showPw)}>{showPw ? "Hide" : "Show"}</button>
            </div>
            <p className="fielderr" id="e-pw" role="alert">{errs.password}</p>
            {(signup || mode === "reset") && !errs.password && <p className="hint">At least 8 characters, with a letter and a number.{password && <> Strength: <b className={`str ${strength(password)}`}>{strength(password)}</b></>}</p>}
            {mode === "login" && <p className="hint"><button type="button" className="linkbtn" onClick={() => go("forgot")}>Forgot password?</button></p>}
          </>}
          {msg && <p className="error" role="alert">{msg}</p>}
          {info && <p className="notice" role="status">{info}</p>}
          {waiting && <p className="hint"><button type="button" className="linkbtn" disabled={busy || cool > 0} onClick={resend}>{cool > 0 ? `Resend email in ${cool}s` : "Resend the email"}</button></p>}
          <div className="row">
            <button disabled={busy}>{busy ? "One moment..." : { login: "Log in", signup: "Create account", forgot: "Send reset link", reset: "Save password" }[mode]}</button>
            {mode === "login" && <button type="button" className="ghost" onClick={() => go("signup")}>New here? Sign up</button>}
            {mode === "signup" && <button type="button" className="ghost" onClick={() => go("login")}>I have an account</button>}
            {mode === "forgot" && <button type="button" className="ghost" onClick={() => go("login")}>Back to log in</button>}
          </div>
          {signup && <p className="hint">By signing up you agree to our <Link className="link" href="/terms" onClick={close}>Terms</Link> and <Link className="link" href="/privacy" onClick={close}>Privacy Policy</Link>.</p>}
        </form>
      </div>, document.body)}
    </div>
  );
}
