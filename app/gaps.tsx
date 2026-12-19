"use client";
import { useState } from "react";

export type Gap = { id: string; skill: string; why: string; type: "improve" | "ask"; current: string; suggestion: string; prompt: string };
export type Decision = { status: "accepted" | "skipped"; line?: string; own?: boolean; raw?: boolean };

type Props = {
  gaps: Gap[]; decisions: Record<string, Decision>; busy: boolean; onePage: boolean;
  onDecide: (id: string, d: Decision) => void;
  onOnePage: (v: boolean) => void;
  onBuild: () => void;
  refine: (gap: Gap, note: string) => Promise<string>;
};

const placeholder = /\[[^\]]*\]/;
// "I don't know Kafka" is a fine answer. It means skip, not "try again".
const noExperience = /^\s*(i\s+)?(do\s*n['’]?t|dont|do not|did\s*n['’]?t|have\s*n['’]?t|haven['’]?t|never)\b|^\s*(no|none|nope|nothing|n\/?a|na|not really)\b|no experience|not (yet|used|worked)|have not|i have no/i;

function Card({ gap, saved, busy, onDecide, refine, onBack, onBuild, added }: {
  gap: Gap; saved?: Decision; busy: boolean; added: number;
  onDecide: (d: Decision) => void; refine: (note: string) => Promise<string>; onBack?: () => void; onBuild: () => void;
}) {
  const [mode, setMode] = useState<"choose" | "own" | "review">(gap.type === "ask" ? "own" : "choose");
  const [note, setNote] = useState("");
  const [line, setLine] = useState("");
  const [working, setWorking] = useState(false);
  const [err, setErr] = useState("");
  const [rawOk, setRawOk] = useState(false);
  const [empty, setEmpty] = useState(false);
  const stop = busy || working;

  async function done() {
    setErr(""); setRawOk(false);
    if (noExperience.test(note) && note.trim().length < 80) return onDecide({ status: "skipped" });
    setWorking(true);
    try {
      const out = await refine(note);
      if (!out) { setEmpty(true); setErr("There's nothing we can add from that. If you haven't done this, that's fine. Skip it, and we won't claim it."); }
      else { setLine(out); setMode("review"); }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
      setRawOk(true);
    }
    setWorking(false);
  }

  return <div className="gapcard">
    <div className="muted small">{gap.skill}</div>
    <p className="why">{gap.why}</p>
    {saved && <p className="saved-note">{saved.status === "skipped" ? "You skipped this one." : <>You added: <i>{saved.line}</i></>} You can change it below.</p>}

    {mode === "choose" && <>
      {gap.current && <div className="now"><span className="muted small">Now in your resume</span><br />{gap.current}</div>}
      <div className="suggest"><span className="small">Suggested</span><br />{gap.suggestion}</div>
      <p className="muted small">Uses only what your resume already says. Add it only if it&apos;s accurate.</p>
      <div className="row">
        <button disabled={stop} onClick={() => onDecide({ status: "accepted", line: gap.suggestion })}>Accept</button>
        <button className="ghost" disabled={stop} onClick={() => setMode("own")}>Write my own</button>
        <button className="ghost" disabled={stop} onClick={() => onDecide({ status: "skipped" })}>Skip</button>
      </div>
    </>}

    {mode === "own" && <>
      {gap.type === "ask" && <p><b>{gap.prompt}</b></p>}
      {gap.type === "improve" && <p className="muted small">Tell us in your own words. Rough notes are fine, we&apos;ll word it properly.</p>}
      <textarea style={{ minHeight: 80 }} autoFocus maxLength={800} value={note} disabled={stop} onChange={e => { setNote(e.target.value); setEmpty(false); }}
        placeholder={gap.type === "ask" ? "A line or two, with a number if you have one" : "What you did and what came of it"} />
      {err && <p className="error">{err}</p>}
      <div className="row">
        <button className={empty ? "ghost" : ""} disabled={stop || !note.trim()} onClick={done}>{working ? "Working..." : "Done"}</button>
        {rawOk && <button className="ghost" disabled={stop} onClick={() => onDecide({ status: "accepted", line: note.trim(), own: true, raw: true })}>Use my words as written</button>}
        {gap.type === "improve" && <button className="ghost" disabled={stop} onClick={() => { setMode("choose"); setErr(""); }}>Back</button>}
        <button className={empty ? "" : "ghost"} disabled={stop} onClick={() => onDecide({ status: "skipped" })}>{gap.type === "ask" ? "I don't have this" : "Skip"}</button>
      </div>
    </>}

    {mode === "review" && <>
      <label>Your line. Edit it if you like.</label>
      <textarea style={{ minHeight: 80 }} maxLength={400} value={line} disabled={stop} onChange={e => setLine(e.target.value)} />
      {placeholder.test(line)
        ? <p className="error">Replace the [bracketed] part with the real detail before adding.</p>
        : <p className="muted small">Check that it&apos;s true. This is what goes on your resume.</p>}
      <div className="row">
        <button disabled={stop || !line.trim() || placeholder.test(line)} onClick={() => onDecide({ status: "accepted", line: line.trim(), own: true })}>Add to resume</button>
        <button className="ghost" disabled={stop} onClick={() => setMode("own")}>Change my answer</button>
      </div>
    </>}

    <div className="row nav2">
      {onBack && <button className="ghost" disabled={stop} onClick={onBack}>← Back</button>}
      <button className="ghost" disabled={stop} onClick={onBuild}>{added ? `Build my resume now (${added} added)` : "Build my resume now"}</button>
    </div>
  </div>;
}

export default function Gaps({ gaps, decisions, busy, onePage, onDecide, onOnePage, onBuild, refine }: Props) {
  const [step, setStep] = useState(0);
  const [fromSummary, setFromSummary] = useState(false); // after changing one item, go straight back to the summary
  const added = gaps.filter(g => decisions[g.id]?.status === "accepted");
  const summary = step >= gaps.length;

  if (!gaps.length) return <div className="card gaps">
    <h3>Your resume is already well matched</h3>
    <p className="muted">We found nothing major to add. Build the resume, then fine-tune it in the editor.</p>
    <Length onePage={onePage} busy={busy} onOnePage={onOnePage} />
    <button disabled={busy} onClick={onBuild}>Build my resume PDF</button>
  </div>;

  return <div className="card gaps">
    <div className="gaphead">
      <h3>{summary ? "Ready to build" : "Make it stronger"}</h3>
      {!summary && <span className="muted small">{step + 1} of {gaps.length}</span>}
    </div>
    <div className="dots" aria-hidden>
      {gaps.map((g, i) => <i key={g.id} className={`${decisions[g.id]?.status === "accepted" ? "yes" : decisions[g.id] ? "no" : ""}${i === step ? " cur" : ""}`} />)}
    </div>

    {!summary && <Card key={`${gaps[step].id}-${decisions[gaps[step].id]?.line ?? decisions[gaps[step].id]?.status ?? ""}`} gap={gaps[step]} saved={decisions[gaps[step].id]} busy={busy} added={added.length}
      onDecide={d => { onDecide(gaps[step].id, d); setStep(fromSummary ? gaps.length : step + 1); setFromSummary(false); }}
      refine={note => refine(gaps[step], note)}
      onBack={fromSummary ? () => { setFromSummary(false); setStep(gaps.length); } : step > 0 ? () => setStep(step - 1) : undefined} onBuild={onBuild} />}

    {summary && <>
      <p className="muted">{added.length ? `${added.length} ${added.length === 1 ? "improvement" : "improvements"} will be added:` : "You haven't added anything. We'll build from your resume as it is."}</p>
      {added.map(g => <div className="saved" key={g.id}>
        <span><b>{g.skill}</b><br /><span className="muted">{decisions[g.id]?.line}</span></span>
        <button className="ghost" disabled={busy} onClick={() => { setFromSummary(true); setStep(gaps.indexOf(g)); }}>Change</button>
      </div>)}
      <Length onePage={onePage} busy={busy} onOnePage={onOnePage} />
      <div className="row">
        <button disabled={busy} onClick={onBuild}>Build my resume PDF</button>
        <button className="ghost" disabled={busy} onClick={() => { setFromSummary(false); setStep(0); }}>Review again</button>
      </div>
    </>}
  </div>;
}

function Length({ onePage, busy, onOnePage }: { onePage: boolean; busy: boolean; onOnePage: (v: boolean) => void }) {
  return <>
    <label>Resume length</label>
    <div className="seg">
      <button type="button" className={onePage ? "on" : ""} disabled={busy} onClick={() => onOnePage(true)}>1 page</button>
      <button type="button" className={onePage ? "" : "on"} disabled={busy} onClick={() => onOnePage(false)}>Up to 2 pages</button>
    </div>
  </>;
}
