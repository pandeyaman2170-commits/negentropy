"use client";
import Shield from "./shield";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { CV } from "@/lib/pdf";
import Editor from "./editor";
import Scratch, { scratchInput, type Details } from "./scratch";
import Gaps, { type Decision, type Gap } from "./gaps";
import { supabase } from "@/lib/supabase";
import { auth } from "@/lib/auth-bus";
import { cachedStatus, rememberStatus } from "@/lib/billing-client";

type Analysis = { score: number; role: string; level: string; verdict: string; parameters: { name: string; score: number; reason: string }[]; problems: string[]; gaps: Gap[] };
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
const tone = (n: number) => (n >= 75 ? "ok" : n >= 50 ? "warn" : "bad");

export default function Builder() {
  const [file, setFile] = useState<File | null>(null);
  const [jd, setJd] = useState("");
  const [mode, setMode] = useState<"upload" | "scratch">("upload");
  const [details, setDetails] = useState<Details>({});
  const [scratchJd, setScratchJd] = useState("");
  const reset = () => { setA(null); setCv(null); setSavedId(null); setError(""); };
  const [code, setCode] = useState("");
  const [a, setA] = useState<Analysis | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [run, setRun] = useState(0);
  const [cv, setCv] = useState<CV | null>(null);
  const [busy, setBusy] = useState("");
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!busy) return setSecs(0);
    const t = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [onePage, setOnePage] = useState(true);
  const [pdf, setPdf] = useState<{ url: string; pages: number } | null>(null);
  const [pdfError, setPdfError] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState("");
  const [draft, setDraft] = useState<CV | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setLoggedIn(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem("negentropy:resume") || "null");
      if (d && typeof d === "object" && Array.isArray(d.sections)) setDraft(d);
    } catch {}
  }, []);

  const cvTop = useRef<HTMLDivElement>(null);
  const openSaved = useCallback((id: string, saved: CV) => {
    setSavedId(id); setCv(saved); setSaveMsg("");
    setTimeout(() => cvTop.current?.scrollIntoView({ behavior: "smooth" }), 100);
  }, []);
  // The header's login and "My resumes" talk to the builder through this bridge.
  useEffect(() => {
    auth.setBridge({ cv, savedId, onSaved: setSavedId, onOpen: openSaved });
  }, [cv, savedId, openSaved]);
  useEffect(() => {
    const p = auth.takePendingOpen();
    if (p) openSaved(p.id, p.cv);
    return () => auth.setBridge(null);
  }, [openSaved]);

  const [billing, setBilling] = useState(() => cachedStatus());
  const [needCredits, setNeedCredits] = useState(false);
  const refreshBilling = useCallback(async () => {
    try {
      const t = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      const r = await fetch("/api/billing?lite=1", { headers: t ? { authorization: `Bearer ${t}` } : {} });
      if (r.ok) return setBilling(rememberStatus(await r.json()));
    } catch {}
    // Couldn't ask the server: show the code box, so a site that needs it still works.
    setBilling(b => b ?? { enabled: false, payments: false, codeRequired: true });
  }, []);
  useEffect(() => {
    refreshBilling();
    window.addEventListener("focus", refreshBilling);
    return () => window.removeEventListener("focus", refreshBilling);
  }, [refreshBilling, loggedIn, cv]);

  async function saveToAccount(asNew: boolean) {
    setSaveMsg("Saving...");
    const m = await auth.save(asNew);
    if (m) return setSaveMsg(m);
    if (supabase) { setSaveMsg(""); auth.ask({ onLogin: () => saveToAccount(asNew), onCancel: () => {} }); return; }
    try { localStorage.setItem("negentropy:resume", JSON.stringify(cv)); setDraft(cv); setSaveMsg("Saved in this browser."); }
    catch { setSaveMsg("Your browser blocked saving. Download the PDF instead."); }
  }
  async function saveEdits() {
    const m = await auth.save(false);
    if (m) return m;
    if (supabase) { auth.ask({ onLogin: () => saveToAccount(false), onCancel: () => {} }); return "Log in to save your resume."; }
    try { localStorage.setItem("negentropy:resume", JSON.stringify(cv)); setDraft(cv); return "Saved in this browser."; }
    catch { return "Your browser blocked saving. Download the PDF instead."; }
  }
  const showForm = !a || editing;

  useEffect(() => { if (a) { window.scrollTo({ top: 0, behavior: "smooth" }); import("@/lib/pdf"); } }, [a]); // the PDF code loads while they answer
  const hasCv = !!cv;
  useEffect(() => { if (hasCv) cvTop.current?.scrollIntoView({ behavior: "smooth" }); }, [hasCv]);
  useEffect(() => {
    setPdf(null); setPdfError("");
    if (!cv) return;
    let stale = false, url = "";
    const t = setTimeout(() => {
      import("@/lib/pdf").then(m => m.buildPdf(cv, onePage)).then(({ bytes, pages }) => {
        if (stale) return;
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
        setPdf({ url, pages });
      }).catch(e => { console.error(e); if (!stale) setPdfError("Could not create the PDF. Please try again."); });
    }, 500);
    return () => { stale = true; clearTimeout(t); if (url) URL.revokeObjectURL(url); };
  }, [cv, onePage]);

  // What the person approved, in the shape the writer expects.
  function answersFor() {
    const approved: { topic: string; replaces: string; line: string }[] = [], notes: { topic: string; text: string }[] = [];
    for (const g of a?.gaps ?? []) {
      const d = decisions[g.id];
      if (d?.status !== "accepted" || !d.line) continue;
      if (d.raw) notes.push({ topic: g.skill, text: d.line });
      else approved.push({ topic: g.skill, replaces: g.current, line: d.line });
    }
    return { approved, notes };
  }

  async function refine(gap: Gap, note: string) {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { auth.ask({ onLogin: () => {}, onCancel: () => {} }); throw new Error("Please log in to continue."); }
      headers.authorization = `Bearer ${data.session.access_token}`;
    }
    const res = await fetch("/api/refine", { method: "POST", headers, body: JSON.stringify({ skill: gap.skill, why: gap.why, current: gap.current, note, code }) });
    const out = await res.json().catch(() => ({ error: "The server took too long. Please try again." }));
    if (!res.ok || out.error) throw new Error(out.error || "Something went wrong.");
    return String(out.line || "");
  }

  async function call(step: "analyze" | "generate") {
    let input: { file: File; jd: string };
    if (mode === "scratch") {
      const r = scratchInput(details, scratchJd);
      if ("error" in r) return setError(r.error);
      input = r;
    } else {
      if (!file || !jd.trim()) return setError("Add your resume and the job description.");
      input = { file, jd };
    }
    setError(""); setNeedCredits(false);
    const headers: Record<string, string> = {};
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { auth.ask({ onLogin: () => call(step), onCancel: () => {} }); return; }
      headers.authorization = `Bearer ${data.session.access_token}`;
    }
    setBusy(step === "analyze" ? "Reading your resume like a recruiter..." : "Writing your CV. This can take up to a minute...");
    try {
      const f = new FormData();
      f.set("resume", input.file); f.set("pages", onePage ? "1" : "2"); f.set("jd", input.jd); f.set("code", code);
      if (step === "generate") f.set("answers", JSON.stringify(answersFor()));
      const res = await fetch(`/api/${step}`, { method: "POST", headers, body: f });
      const data = await res.json().catch(() => ({ error: "The server took too long or failed. Please try again." }));
      if (data.needCredits) setNeedCredits(true);
      if (!res.ok || data.error) throw new Error(data.error);
      if (step === "analyze") { setA(data); setDecisions({}); setRun(r => r + 1); setCv(null); setSavedId(null); setEditing(false); } else { setCv(data); setSavedId(null); setSaveMsg(""); window.dispatchEvent(new Event("credits-changed")); }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy("");
  }

  const stage = cv ? 3 : a && !editing ? 2 : 1;
  const stale = () => { setA(null); setCv(null); setSavedId(null); };

  return (
    <main className="page builder">
      {draft && !cv && !busy && (!supabase || loggedIn) && <div className="notice row-between">
        <span>You have a resume saved in this browser{draft.name ? ` (${draft.name})` : ""}.</span>
        <span className="row">
          <button className="ghost sm" onClick={() => { setSavedId(null); setCv(draft); }}>Open</button>
          <button className="ghost sm" onClick={() => { if (!confirm("Delete the resume saved in this browser?")) return; try { localStorage.removeItem("negentropy:resume"); } catch {} setDraft(null); }}>Delete</button>
        </span>
      </div>}

      {!showForm && <div className="flowbar">
        <ol className="steps" aria-label="Progress">
          {["Resume and job", "Improve", "Download"].map((s, i) => <li key={s} className={stage === i + 1 ? "now" : stage > i + 1 ? "done" : ""} aria-current={stage === i + 1 ? "step" : undefined}><i>{stage > i + 1 ? "✓" : i + 1}</i>{s}</li>)}
        </ol>
        <button className="ghost sm" disabled={!!busy} onClick={() => setEditing(true)}>{mode === "scratch" ? "Edit my details" : "Change resume or job"}</button>
      </div>}

      <section className="hero" hidden={!showForm}>
        <h1>Your resume isn&apos;t bad.<br /><span className="grad">It just isn&apos;t<br className="sm-only" /> for this job.</span></h1>
        <div className="hero-copy">
          <p className="lede">Negentropy rewrites your resume for the exact job you paste in. You see what recruiters would reject, fix the gaps in your own words, and download a clean PDF.</p>
          <ul className="points">
            <li><Icon d="M4 19V9m6 10V5m6 14v-7m4 7H2" /><span><b>A score with reasons.</b> See what a recruiter would reject, and why.</span></li>
            <li><Icon d="M5 12.5l4.5 4.5L19 7.5" /><span><b>Fix gaps one at a time.</b> Accept a suggested line, or say it in your own words.</span></li>
            <li><Icon d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" /><span><b>A PDF set in LaTeX type.</b> Clean for applicant tracking systems, one page if you want it.</span></li>
          </ul>
          <div className="guarantee mini"><span className="shieldicon"><Shield size={22} /></span><div><b>Money-back guarantee</b><p>Buy a pack. If it isn&apos;t right, get a full refund within 7 days. No questions asked.</p></div></div>
        </div>

        <div className="card formcard">
          <div className="seg tabs">
            <button type="button" className={mode === "upload" ? "on" : ""} disabled={!!busy} onClick={() => { if (mode !== "upload") { setMode("upload"); reset(); } }}>I have a resume</button>
            <button type="button" className={mode === "scratch" ? "on" : ""} disabled={!!busy} onClick={() => { if (mode !== "scratch") { setMode("scratch"); reset(); } }}>Start from scratch</button>
          </div>
          <div hidden={mode !== "upload"}>
            <label>Your resume (PDF, DOCX or TXT, under 3 MB)</label>
            <input type="file" accept=".pdf,.docx,.txt" disabled={!!busy} onChange={e => { setFile(e.target.files?.[0] || null); stale(); }} />
            <label>Job description</label>
            <textarea value={jd} disabled={!!busy} onChange={e => { setJd(e.target.value); stale(); }} placeholder="Paste the job description, or the whole job page. We'll find the relevant part." />
          </div>
          {mode === "scratch" && <Scratch details={details} jd={scratchJd} disabled={!!busy}
            onDetails={d => { setDetails(d); stale(); }}
            onJd={v => { setScratchJd(v); stale(); }} />}
          {billing?.codeRequired === true && <>
            <label>Access code (private beta)</label>
            <input type="password" value={code} disabled={!!busy} onChange={e => setCode(e.target.value)} />
          </>}
          <button className="wide" disabled={!!busy} onClick={() => call("analyze")}>{busy && !a ? "Reading your resume..." : mode === "scratch" ? "Continue" : "Analyze my resume"}</button>
          <p className="freeline"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>Your first resume is free</p>
          <p className="freeline guar"><Shield size={16} />7-day money-back guarantee on every pack</p>
        </div>
      </section>

      {a && !showForm && <section className="analysis">
        {mode === "upload" && <div className="card report">
          <div className="scorebox">
            <div className={`score ${tone(a.score)}`}>{a.score}<small>/100</small></div>
            <div>
              <b>{a.role}</b>
              <div className="muted">{a.level}</div>
            </div>
          </div>
          <p>{a.verdict}</p>
          <h3>What would get you rejected</h3>
          <ul>{a.problems?.map((p, i) => <li key={i}>{p}</li>)}</ul>
          <h3>How each part scores</h3>
          {a.parameters?.map(p => <div className="param" key={p.name}>
            <div className="param-row"><span>{p.name}</span><span className="muted">{p.score}</span></div>
            <div className="meter"><i className={tone(p.score)} style={{ width: `${p.score}%` }} /></div>
            <small className="muted">{p.reason}</small>
          </div>)}
        </div>}
        <Gaps key={run} gaps={a.gaps ?? []} decisions={decisions} busy={!!busy} onePage={onePage}
          onDecide={(id, d) => setDecisions(x => ({ ...x, [id]: d }))} onOnePage={setOnePage}
          onBuild={() => call("generate")} refine={refine} />
      </section>}

      {busy && <p className="status" role="status"><span className="spin" aria-hidden />{busy}{secs >= 3 ? ` ${secs}s` : ""}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {needCredits && <Link className="btn" href="/pricing">Get more resumes</Link>}
      {billing?.enabled && loggedIn && billing.credits === 0 && !needCredits && !cv && <p className="muted">You have no resumes left. <Link className="link" href="/pricing">See plans</Link></p>}
      <div ref={cvTop} />
      {cv && <>
        {cv.warnings?.length > 0 && <div className="notice warn"><b>Check before sending</b><ul>{cv.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
        <section className="deliver">
          <div className="paper">
            {pdfError ? <p className="error">{pdfError}</p> : !pdf ? <p className="muted pad">Creating your PDF...</p> : <iframe className="preview" src={pdf.url} title="Resume preview" />}
          </div>
          <aside className="card side">
            <h3>Your resume</h3>
            {pdf && <>
              {onePage && pdf.pages > 1 && <p className="error">This is too long for 1 page at a readable font size. Delete a few bullets in the editor, or choose Up to 2 pages.</p>}
              <a className="btn wide" href={pdf.url} download={`${(cv.name || "resume").replace(/[^\p{L}\p{N}]+/gu, "-")}-resume.pdf`}>Download PDF</a>
              <p className="muted small">{pdf.pages} {pdf.pages === 1 ? "page" : "pages"}, set in Latin Modern, the LaTeX font.</p>
            </>}
            <div className="seg">
              <button type="button" className={onePage ? "on" : ""} onClick={() => setOnePage(true)}>1 page</button>
              <button type="button" className={onePage ? "" : "on"} onClick={() => setOnePage(false)}>Up to 2 pages</button>
            </div>
            <button className="ghost wide" onClick={() => saveToAccount(false)}>{savedId ? "Save changes" : "Save to my account"}</button>
            {savedId && <button className="ghost wide" onClick={() => saveToAccount(true)}>Save as new copy</button>}
            {saveMsg && <p className="muted small" role="status">{saveMsg}</p>}
          </aside>
        </section>
        <Editor cv={cv} onChange={setCv} onSave={saveEdits} />
      </>}
    </main>
  );
}
