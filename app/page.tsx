"use client";
import { useEffect, useRef, useState } from "react";

type Analysis = { score: number; role: string; level: string; verdict: string; parameters: { name: string; score: number; reason: string }[]; problems: string[]; questions: string[] };
type CV = { name: string; headline: string; contact: string[]; summary: string; sections: { title: string; items: { heading: string; meta: string; bullets: string[] }[] }[]; warnings: string[] };

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [jd, setJd] = useState("");
  const [code, setCode] = useState("");
  const [a, setA] = useState<Analysis | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [cv, setCv] = useState<CV | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const cvTop = useRef<HTMLDivElement>(null);
  const showForm = !a || editing;

  useEffect(() => { if (a) window.scrollTo({ top: 0, behavior: "smooth" }); }, [a]);
  useEffect(() => { if (cv) cvTop.current?.scrollIntoView({ behavior: "smooth" }); }, [cv]);

  async function call(step: "analyze" | "generate") {
    if (!file || !jd.trim()) return setError("Add your resume and the job description.");
    setError("");
    setBusy(step === "analyze" ? "Reading your resume like a recruiter..." : "Writing your CV. This can take a minute...");
    try {
      const f = new FormData();
      f.set("resume", file); f.set("jd", jd); f.set("code", code);
      if (step === "generate") f.set("answers", JSON.stringify(a?.questions.map((q, i) => ({ question: q, answer: answers[i] || "" }))));
      const res = await fetch(`/api/${step}`, { method: "POST", body: f });
      const data = await res.json().catch(() => ({ error: "The server took too long or failed. Please try again." }));
      if (!res.ok || data.error) throw new Error(data.error);
      if (step === "analyze") { setA(data); setAnswers([]); setCv(null); setEditing(false); } else setCv(data);
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy("");
  }

  return (
    <main className={showForm ? "" : "wide"}>
      <div className="noprint">
        <div className="brand">Negentropy</div>
        {!showForm && <div className="topbar">
          <span className="muted">{file?.name}</span>
          <button className="ghost" disabled={!!busy} onClick={() => setEditing(true)}>Change resume or job</button>
        </div>}
        <div hidden={!showForm}>
        <h1>Order from chaos.<br /><span>Offers from order.</span></h1>
        <p className="muted">Upload your resume, paste the job, and get a CV built for that exact role.</p>

        <div className="card">
          <label>1. Your resume (PDF, DOCX or TXT, under 3 MB)</label>
          <input type="file" accept=".pdf,.docx,.txt" disabled={!!busy} onChange={e => { setFile(e.target.files?.[0] || null); setA(null); setCv(null); }} />
          <label>2. Job description</label>
          <textarea value={jd} disabled={!!busy} onChange={e => { setJd(e.target.value); setA(null); setCv(null); }} placeholder="Paste the full job description" />
          <label>3. Access code (private beta)</label>
          <input type="password" value={code} disabled={!!busy} onChange={e => setCode(e.target.value)} />
          <button disabled={!!busy} onClick={() => call("analyze")}>Analyze my resume</button>
        </div>
        </div>

        {a && <>
          <div className="card result">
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
          </div>
          <div className="card">
            <h3>Help us make it stronger</h3>
            <p className="muted">Answer what you can and skip the rest. We never invent facts.</p>
            {a.questions?.map((q, i) => <div key={q}>
              <label>{q}</label>
              <textarea style={{ minHeight: 70 }} value={answers[i] || ""} disabled={!!busy} onChange={e => { const n = [...answers]; n[i] = e.target.value; setAnswers(n); }} />
            </div>)}
            <button disabled={!!busy} onClick={() => call("generate")}>Build my CV</button>
          </div>
        </>}

        {busy && <p className="muted">{busy}</p>}
        {error && <p className="error">{error}</p>}
        <div ref={cvTop} />
        {cv && <>
          {cv.warnings?.length > 0 && <div className="card"><b>Check before sending</b><ul>{cv.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
          <p className="muted">Click any text in the CV to edit it.</p>
          <button onClick={() => window.print()}>Download PDF</button>
        </>}
      </div>

      {cv && <div className="cv" contentEditable suppressContentEditableWarning>
        <h2>{cv.name}</h2>
        <div><b>{cv.headline}</b></div>
        <div className="meta">{cv.contact?.join("  |  ")}</div>
        {cv.summary && <p>{cv.summary}</p>}
        {cv.sections?.map((s, i) => <section key={i}>
          <h3>{s.title}</h3>
          {s.items?.map((it, j) => <div className="item" key={j}>
            {it.heading && <b>{it.heading}</b>}
            {it.meta && <div className="meta">{it.meta}</div>}
            {it.bullets?.length > 0 && <ul>{it.bullets.map((b, k) => <li key={k}>{b}</li>)}</ul>}
          </div>)}
        </section>)}
      </div>}
    </main>
  );
}
