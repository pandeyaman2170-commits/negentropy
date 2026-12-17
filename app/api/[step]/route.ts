import { NextResponse } from "next/server";
import { timingSafeEqual, createHash } from "crypto";
import { ANALYZE, GENERATE, UserError, askJson, resumeBlock } from "@/lib/ai";

export const maxDuration = 180;

const hash = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  const { step } = await params;
  if (step !== "analyze" && step !== "generate") return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const form = await req.formData();
    const code = process.env.ACCESS_CODE;
    if (!code) throw new UserError("ACCESS_CODE is not set on the server.");
    if (!timingSafeEqual(hash(code), hash(String(form.get("code") || ""))))
      return NextResponse.json({ error: "Wrong access code." }, { status: 401 });

    const file = form.get("resume");
    const jd = String(form.get("jd") || "").trim();
    if (!(file instanceof File) || !jd) throw new UserError("Add your resume and the job description.");
    if (jd.length > 300_000) throw new UserError("The job description is too long.");
    const answers = String(form.get("answers") || "[]").slice(0, 30000);

    const length = form.get("pages") === "1"
      ? "The CV MUST fit on ONE A4 page: at most about 450 words. Keep only what matters most for this job."
      : "The CV may use up to TWO A4 pages (about 900 words). Do not pad it.";
    const content = [
      await resumeBlock(file),
      { type: "text", text: `<job_description>\n${jd}\n</job_description>` },
      ...(step === "generate" ? [{ type: "text", text: `<candidate_answers>\n${answers}\n</candidate_answers>` }, { type: "text", text: length }] : []),
    ];
    return NextResponse.json(await askJson(step === "analyze" ? ANALYZE : GENERATE, content));
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
