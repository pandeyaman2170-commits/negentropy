import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { extractLinks, fillContactLinks } from "@/lib/links";
import { billingOn, returnCredit, useAnalysis, useCredit, userId } from "@/lib/billing";
import { ANALYZE, GENERATE, UserError, askJson, resumeBlock } from "@/lib/ai";

export const maxDuration = 180;

// When Supabase is configured, only logged-in users may spend AI quota.
async function loggedIn(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return true;
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return false;
  const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/user`, {
    headers: { apikey: key, authorization: auth }, cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return true;
  if (res.status === 401 || res.status === 403) return false;
  throw new Error(`Supabase auth check failed: ${res.status}`);
}

const hash = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  if (step !== "analyze" && step !== "generate") return NextResponse.json({ error: "Not found" }, { status: 404 });
  let charged: string | null = null;
  try {
    if (!(await loggedIn(req))) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const form = await req.formData();
    const code = process.env.ACCESS_CODE;
    if (!code && !billingOn()) throw new UserError("ACCESS_CODE is not set on the server.");
    if (code && !timingSafeEqual(hash(code), hash(String(form.get("code") || ""))))
      return NextResponse.json({ error: "Wrong access code." }, { status: 401 });

    const file = form.get("resume");
    const jd = String(form.get("jd") || "").trim();
    if (!(file instanceof File) || !jd) throw new UserError("Add your resume and the job description.");
    if (jd.length > 300_000) throw new UserError("The job description is too long.");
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
    const result = await askJson(step === "analyze" ? ANALYZE : GENERATE, content);
    if (step === "generate") result.contact = fillContactLinks(result.contact, links);
    return NextResponse.json(result);
  } catch (e) {
    if (charged) await returnCredit(charged).catch(err => console.error("Could not return credit", charged, err));
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
