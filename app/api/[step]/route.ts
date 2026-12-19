import { NextResponse } from "next/server";
import { codeMatches, loggedIn } from "@/lib/guard";
import { focusJobDescription } from "@/lib/jd";
import { extractLinks, fillContactLinks } from "@/lib/links";
import { billingOn, returnCredit, useAnalysis, useCredit, userId } from "@/lib/billing";
import { ANALYZE, GENERATE, UserError, askJson, resumeBlock } from "@/lib/ai";

export const maxDuration = 180;

type Gap = { id: string; skill: string; why: string; type: "improve" | "ask"; current: string; suggestion: string; prompt: string };

// Whatever the AI returned, hand the page clean gaps it can show safely.
function cleanGaps(r: Record<string, unknown>): Gap[] {
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const raw = Array.isArray(r.gaps) ? r.gaps : Array.isArray(r.questions) ? (r.questions as unknown[]).map(q => ({ type: "ask", skill: "More detail", prompt: q })) : [];
  const out: Gap[] = [];
  for (const g of raw as Record<string, unknown>[]) {
    if (!g || typeof g !== "object") continue;
    const type = g.type === "improve" && str(g.suggestion, 1) && !/\[[^\]]*\]/.test(str(g.suggestion, 600)) ? "improve" : "ask";
    const gap = { id: `g${out.length + 1}`, skill: str(g.skill, 60) || "Improvement", why: str(g.why, 240), type, current: type === "improve" ? str(g.current, 300) : "", suggestion: type === "improve" ? str(g.suggestion, 600) : "", prompt: str(g.prompt, 500) } as Gap;
    if (type === "ask" && !gap.prompt) {
      if (!str(g.skill, 1)) continue; // nothing usable to ask about
      gap.prompt = `Tell us about ${gap.skill.toLowerCase()}: what did you do, and what came of it?`;
    }
    out.push(gap);
    if (out.length === 8) break;
  }
  return out;
}

export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  if (step !== "analyze" && step !== "generate") return NextResponse.json({ error: "Not found" }, { status: 404 });
  let charged: string | null = null;
  try {
    if (!(await loggedIn(req))) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const form = await req.formData();
    const code = process.env.ACCESS_CODE;
    if (!code && !billingOn()) throw new UserError("ACCESS_CODE is not set on the server.");
    if (code && !codeMatches(code, String(form.get("code") || "")))
      return NextResponse.json({ error: "Wrong access code." }, { status: 401 });

    const file = form.get("resume");
    const fullJd = String(form.get("jd") || "").trim();
    // A whole pasted careers page can be huge. Only the job part is needed, and less input means a faster answer.
    const jd = focusJobDescription(fullJd, 14_000);
    if (!(file instanceof File) || !fullJd) throw new UserError("Add your resume and the job description.");
    if (fullJd.length > 300_000) throw new UserError("The job description is too long.");
    const answers = String(form.get("answers") || "[]").slice(0, 30000);

    const length = form.get("pages") === "1"
      ? "The CV MUST fit on ONE A4 page: at most about 450 words. Keep only what matters most for this job."
      : "The CV may use up to TWO A4 pages (about 900 words). Do not pad it.";
    const links = step === "generate" ? await extractLinks(file) : [];
    const content = [
      await resumeBlock(file),
      { type: "text", text: `<job_description>\n${jd}\n</job_description>` },
      ...(step === "generate" ? [{ type: "text", text: `<candidate_answers>\n${answers}\n</candidate_answers>` }, { type: "text", text: length + (links.length ? `\nLinks embedded in the resume file (use the full URL for profile links):\n${links.join("\n")}` : "") }] : []),
    ];
    if (billingOn()) {
      const uid = await userId(req);
      if (!uid) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
      if (step === "analyze") {
        if (!(await useAnalysis(uid))) return NextResponse.json({ error: "You've reached today's limit of 20 analyses. Please come back tomorrow." }, { status: 429 });
      } else {
        if (!(await useCredit(uid))) return NextResponse.json({ error: "You've used all your resumes. Get more to continue.", needCredits: true }, { status: 402 });
        charged = uid;
      }
    }
    const result = await askJson(step === "analyze" ? ANALYZE : GENERATE, content, step === "generate" ? { think: "low" } : {});
    if (step === "generate") result.contact = fillContactLinks(result.contact, links);
    else { result.gaps = cleanGaps(result); delete result.questions; }
    return NextResponse.json(result);
  } catch (e) {
    if (charged) await returnCredit(charged).catch(err => console.error("Could not return credit", charged, err));
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
