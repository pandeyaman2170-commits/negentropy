import { NextResponse } from "next/server";
import { billingOn, getCredits, razorpayOn, userId } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const base = { enabled: billingOn(), payments: razorpayOn(), codeRequired: !billingOn() || !!process.env.ACCESS_CODE };
  if (!billingOn()) return NextResponse.json(base);
  try {
    const uid = await userId(req);
    return NextResponse.json({ ...base, credits: uid ? await getCredits(uid) : null });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ...base, credits: null });
  }
}
