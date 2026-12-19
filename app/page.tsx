"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildPdf, type CV } from "@/lib/pdf";
import Editor from "./editor";
import Scratch, { scratchInput, type Details } from "./scratch";
import Account, { type AccountHandle } from "./account";
import Gaps, { type Decision, type Gap } from "./gaps";
import { supabase } from "@/lib/supabase";

type Analysis = { score: number; role: string; level: string; verdict: string; parameters: { name: string; score: number; reason: string }[]; problems: string[]; gaps: Gap[] };

export default function Home() {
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
  const account = useRef<AccountHandle>(null);
  const pending = useRef<"analyze" | "generate" | null>(null);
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

  const [billing, setBilling] = useState<{ enabled: boolean; codeRequired: boolean; credits?: number | null } | null>(null);
  const [needCredits, setNeedCredits] = useState(false);
  const refreshBilling = useCallback(async () => {
    try {
      const t = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
      const r = await fetch("/api/billing", { headers: t ? { authorization: `Bearer ${t}` } : {} });
      if (r.ok) setBilling(await r.json());
    } catch {}
  }, []);
  useEffect(() => {
    refreshBilling();
    window.addEventListener("focus", refreshBilling);
    return () => window.removeEventListener("focus", refreshBilling);
  }, [refreshBilling, loggedIn, cv]);
  async function saveEdits() {
    const cloud = await account.current?.save();
    if (cloud) return cloud;
    if (supabase) { account.current?.ask(); return "Log in to save your resume."; }
    try {
      localStorage.setItem("negentropy:resume", JSON.stringify(cv));
      setDraft(cv);
      return "Saved in this browser.";
    } catch { return "Your browser blocked saving. Download the PDF instead."; }
  }
  const cvTop = useRef<HTMLDivElement>(null);
  const showForm = !a || editing;

  useEffect(() => { if (a) window.scrollTo({ top: 0, behavior: "smooth" }); }, [a]);
  const hasCv = !!cv;
  useEffect(() => { if (hasCv) cvTop.current?.scrollIntoView({ behavior: "smooth" }); }, [hasCv]);
  useEffect(() => {
    setPdf(null); setPdfError("");
    if (!cv) return;
    let stale = false, url = "";
    const t = setTimeout(() => {
      buildPdf(cv, onePage).then(({ bytes, pages }) => {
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
      if (!data.session) { account.current?.ask(); throw new Error("Please log in to continue."); }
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
      if (!data.session) { pending.current = step; account.current?.ask(); return; }
      headers.authorization = `Bearer ${data.session.access_token}`;
    }
    setBusy(step === "analyze" ? "Reading your resume like a recruiter..." : "Writing your CV. This can take a minute...");
    try {
      const f = new FormData();
      f.set("resume", input.file); f.set("pages", onePage ? "1" : "2"); f.set("jd", input.jd); f.set("code", code);
      if (step === "generate") f.set("answers", JSON.stringify(answersFor()));
      const res = await fetch(`/api/${step}`, { method: "POST", headers, body: f });
      const data = await res.json().catch(() => ({ error: "The server took too long or failed. Please try again." }));
      if (data.needCredits) setNeedCredits(true);
      if (!res.ok || data.error) throw new Error(data.error);
      if (step === "analyze") { setA(data); setDecisions({}); setRun(r => r + 1); setCv(null); setSavedId(null); setEditing(false); } else { setCv(data); setSavedId(null); }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy("");
  }

  return (
    <main className={showForm ? "" : "wide"}>
      <div className="noprint">
        <Account ref={account}
          onLogin={() => { const step = pending.current; pending.current = null; if (step) call(step); }}
          onCancel={() => { pending.current = null; }} cv={cv} savedId={savedId} onSaved={setSavedId}
          onOpen={(id, saved) => { setSavedId(id); setCv(saved); setTimeout(() => cvTop.current?.scrollIntoView({ behavior: "smooth" }), 100); }}
          onSignOut={() => {
            // Leave nothing behind for the next person on this device.
            try { localStorage.removeItem("negentropy:resume"); } catch {}
            window.location.reload();
          }} />
        {draft && !cv && !busy && (!supabase || loggedIn) && <div className="topbar">
          <span className="muted">You have a resume saved in this browser{draft.name ? ` (${draft.name})` : ""}.</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button className="ghost" onClick={() => { setSavedId(null); setCv(draft); }}>Open</button>
            <button className="ghost" onClick={() => { if (!confirm("Delete the resume saved in this browser?")) return; try { localStorage.removeItem("negentropy:resume"); } catch {} setDraft(null); }}>Delete</button>
          </span>
        </div>}
        <div className="brand">Negentropy</div>
        {!showForm && <div className="topbar">
          <span className="muted">{mode === "scratch" ? "Built from your details" : file?.name}</span>
          <button className="ghost" disabled={!!busy} onClick={() => setEditing(true)}>{mode === "scratch" ? "Edit my details" : "Change resume or job"}</button>
        </div>}
        <div hidden={!showForm}>
        <h1>Order from chaos.<br /><span>Offers from order.</span></h1>
        <p className="muted">Upload your resume, paste the job, and get a CV built for that exact role.</p>

        <div className="card">
          <div className="seg tabs">
            <button type="button" className={mode === "upload" ? "on" : ""} disabled={!!busy} onClick={() => { if (mode !== "upload") { setMode("upload"); reset(); } }}>I have a resume</button>
            <button type="button" className={mode === "scratch" ? "on" : ""} disabled={!!busy} onClick={() => { if (mode !== "scratch") { setMode("scratch"); reset(); } }}>Start from scratch</button>
          </div>
          <div hidden={mode !== "upload"}>
          <label>1. Your resume (PDF, DOCX or TXT, under 3 MB)</label>
          <input type="file" accept=".pdf,.docx,.txt" disabled={!!busy} onChange={e => { setFile(e.target.files?.[0] || null); setA(null); setCv(null); setSavedId(null); }} />
          <label>2. Job description</label>
          <textarea value={jd} disabled={!!busy} onChange={e => { setJd(e.target.value); setA(null); setCv(null); setSavedId(null); }} placeholder="Paste the job description, or the whole job page. We'll find the relevant part." />
          </div>
          {mode === "scratch" && <Scratch details={details} jd={scratchJd} disabled={!!busy}
            onDetails={d => { setDetails(d); setA(null); setCv(null); setSavedId(null); }}
            onJd={v => { setScratchJd(v); setA(null); setCv(null); setSavedId(null); }} />}
          {billing?.codeRequired !== false && <>
          <label>{mode === "upload" ? "3. " : ""}Access code (private beta)</label>
          <input type="password" value={code} disabled={!!busy} onChange={e => setCode(e.target.value)} />
          </>}
          <button disabled={!!busy} onClick={() => call("analyze")}>{mode === "scratch" ? "Continue" : "Analyze my resume"}</button>
        </div>
        </div>

        {a && <>
          {mode === "upload" && <div className="card result">
            <div>
            <div className="score">{a.score}</div>
            <div className="muted">{a.role} · {a.level}</div>
            <p>{a.verdict}</p>
            <h3>What would get you rejected</h3>
            <ul>{a.problems?.map((p, i) => <li key={i}>{p}</li>)}</ul>
            </div>
            <div>
            {a.parameters?.map(p => <div className="param" key={p.name}>
              <div>{p.name} <span className="muted">{p.score}/100</span></div>
              <div className="bar"><i style={{ width: `${p.score}%` }} /></div>
              <small className="muted">{p.reason}</small>
            </div>)}
            </div>
          </div>}
          <Gaps key={run} gaps={a.gaps ?? []} decisions={decisions} busy={!!busy} onePage={onePage}
            onDecide={(id, d) => setDecisions(x => ({ ...x, [id]: d }))} onOnePage={setOnePage}
            onBuild={() => call("generate")} refine={refine} />
        </>}

        {busy && <p className="muted">{busy}{secs >= 3 ? ` ${secs}s` : ""}</p>}
        {error && <p className="error">{error}</p>}
        {needCredits && <a className="btn" href="/pricing" target="_blank" rel="noopener">Get more resumes</a>}
        {billing?.enabled && loggedIn && billing.credits === 0 && !needCredits && !cv && <p className="muted">You have no resumes left. <a className="link" href="/pricing" target="_blank" rel="noopener">See plans</a></p>}
        <div ref={cvTop} />
        {cv && <>
          {cv.warnings?.length > 0 && <div className="card"><b>Check before sending</b><ul>{cv.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
          <div className="card">
            {pdfError ? <p className="error">{pdfError}</p> : !pdf ? <p className="muted">Creating your PDF...</p> : <>
              {onePage && pdf.pages > 1 && <p className="error">This is too long for 1 page at a readable font size. Delete a few bullets below, or click Build again.</p>}
              <iframe className="preview" src={pdf.url} title="Resume preview" />
              <a className="btn" href={pdf.url} download={`${(cv.name || "resume").replace(/[^\p{L}\p{N}]+/gu, "-")}-resume.pdf`}>Download PDF</a>
              <span className="muted"> {pdf.pages} {pdf.pages === 1 ? "page" : "pages"} · Latin Modern (LaTeX font)</span>
            </>}
          </div>
          <Editor cv={cv} onChange={setCv} onSave={saveEdits} />
        </>}
      </div>
    </main>
  );
}
