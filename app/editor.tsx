import { useState } from "react";
import type { CV } from "@/lib/pdf";

export default function Editor({ cv, onChange, onSave }: { cv: CV; onChange: (cv: CV) => void; onSave: () => Promise<string> }) {
  const [msg, setMsg] = useState<{ text: string; for: CV } | null>(null);
  const [busy, setBusy] = useState(false);
  const edit = (fn: (c: CV) => void) => { const c = structuredClone(cv); fn(c); onChange(c); };
  return (
    <details className="card editor">
      <summary>Edit text (the PDF updates as you type)</summary>
      <label>Name</label>
      <input value={cv.name || ""} onChange={e => edit(c => { c.name = e.target.value; })} />
      <label>Headline</label>
      <input value={cv.headline || ""} onChange={e => edit(c => { c.headline = e.target.value; })} />
      <label>Contact (one per line)</label>
      <textarea value={(cv.contact || []).join("\n")} onChange={e => edit(c => { c.contact = e.target.value.split("\n"); })} />
      <label>Summary</label>
      <textarea value={cv.summary || ""} onChange={e => edit(c => { c.summary = e.target.value; })} />
      {cv.sections?.map((s, i) => <div key={i}>
        <label>Section</label>
        <input value={s.title} onChange={e => edit(c => { c.sections[i].title = e.target.value; })} />
        {s.items?.map((it, j) => <div key={j}>
          <label>Heading</label>
          <input value={it.heading || ""} onChange={e => edit(c => { c.sections[i].items[j].heading = e.target.value; })} />
          <label>Dates / location</label>
          <input value={it.meta || ""} onChange={e => edit(c => { c.sections[i].items[j].meta = e.target.value; })} />
          <label>Bullets (one per line)</label>
          <textarea value={(it.bullets || []).join("\n")} onChange={e => edit(c => { c.sections[i].items[j].bullets = e.target.value.split("\n"); })} />
        </div>)}
      </div>)}
      <div className="row mt">
        <button disabled={busy} onClick={async () => { setBusy(true); setMsg({ text: await onSave(), for: cv }); setBusy(false); }}>Save changes</button>
        {msg?.for === cv && <p className="muted" role="status">{msg.text}</p>}
      </div>
    </details>
  );
}
