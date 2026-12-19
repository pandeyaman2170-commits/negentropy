import { NextResponse } from "next/server";
import { codeMatches, loggedIn } from "@/lib/guard";
import { REFINE, UserError, askJson } from "@/lib/ai";

export const maxDuration = 60;

// Turns a rough note into one resume line. Sends no resume and uses no credit.
export async function POST(req: Request) {
  try {
    if (!(await loggedIn(req))) return NextResponse.json({ error: "Please log in to continue." }, { status: 401 });
    const b = await req.json().catch(() => null) as Record<string, unknown> | null;
    const code = process.env.ACCESS_CODE;
    if (code && !codeMatches(code, String(b?.code || ""))) return NextResponse.json({ error: "Wrong access code." }, { status: 401 });
    const cap = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
    const note = cap(b?.note, 800);
    if (!note) throw new UserError("Type a few words first.");
    const data = { skill: cap(b?.skill, 80), why: cap(b?.why, 240), existing_text: cap(b?.current, 300), candidate_note: note };
    const out = await askJson(REFINE, [{ type: "text", text: `<data>\n${JSON.stringify(data)}\n</data>` }], { fast: true, think: "minimal" });
    const line = typeof out.line === "string" ? out.line.trim().slice(0, 400) : "";
    return NextResponse.json({ line });
  } catch (e) {
    if (e instanceof UserError) return NextResponse.json({ error: e.message }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
