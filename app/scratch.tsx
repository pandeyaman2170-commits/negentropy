export type Details = Record<string, string>;

const FIELDS: { key: string; label: string; placeholder: string; required?: boolean; rows?: number }[] = [
  { key: "name", label: "Full name", placeholder: "Priya Sharma", required: true },
  { key: "role", label: "Job you want", placeholder: "Data Analyst, HR Executive, Software Engineer...", required: true },
  { key: "email", label: "Email", placeholder: "priya@example.com", required: true },
  { key: "phone", label: "Phone", placeholder: "+91 ..." },
  { key: "location", label: "City, country", placeholder: "Bengaluru, India" },
  { key: "links", label: "Links", placeholder: "linkedin.com/in/...\ngithub.com/...\nportfolio", rows: 2 },
  { key: "education", label: "Education", placeholder: "B.Com, Mumbai University, 2022-2025, 8.4 CGPA", rows: 3 },
  { key: "experience", label: "Work experience or internships (leave empty if none)", placeholder: "Marketing intern at Acme, May-Jul 2025. Ran the Instagram page, grew followers from 2k to 5k.", rows: 5 },
  { key: "projects", label: "Projects or college work", placeholder: "What you made or did, what you used, and how it turned out", rows: 4 },
  { key: "skills", label: "Skills", placeholder: "Excel, SQL, Power BI, communication...", rows: 2 },
  { key: "extra", label: "Certifications, achievements, anything else", placeholder: "Awards, positions of responsibility, languages...", rows: 3 },
];

export function scratchInput(d: Details, jd: string): { error: string } | { file: File; jd: string } {
  const get = (k: string) => (d[k] || "").trim();
  const missing = FIELDS.filter(f => f.required && !get(f.key)).map(f => f.label);
  if (missing.length) return { error: `Please fill in: ${missing.join(", ")}.` };
  if (!["education", "experience", "projects"].some(get)) return { error: "Add at least one of education, experience or projects." };
  const text = "The candidate has no resume yet. These are the details they typed in, possibly rough notes.\n\n" +
    FIELDS.filter(f => get(f.key)).map(f => `${f.label}:\n${get(f.key)}`).join("\n\n");
  return {
    file: new File([text], "details.txt", { type: "text/plain" }),
    jd: jd.trim() || `No job description was provided. Target role: ${get("role")}. Judge against, and write for, what employers typically expect for this role.`,
  };
}

type Props = { details: Details; jd: string; disabled: boolean; onDetails: (d: Details) => void; onJd: (v: string) => void };

export default function Scratch({ details, jd, disabled, onDetails, onJd }: Props) {
  return <>
    <p className="muted">Rough notes are fine. We&apos;ll do the writing.</p>
    {FIELDS.map(f => <div key={f.key}>
      <label>{f.label}{f.required ? " *" : ""}</label>
      {f.rows
        ? <textarea style={{ minHeight: f.rows * 28 + 24 }} placeholder={f.placeholder} disabled={disabled} value={details[f.key] || ""} onChange={e => onDetails({ ...details, [f.key]: e.target.value })} />
        : <input placeholder={f.placeholder} disabled={disabled} value={details[f.key] || ""} onChange={e => onDetails({ ...details, [f.key]: e.target.value })} />}
    </div>)}
    <label>Job description (optional)</label>
    <textarea disabled={disabled} value={jd} onChange={e => onJd(e.target.value)} placeholder="Have a specific job in mind? Paste it and we'll tailor the resume to it." />
  </>;
}
