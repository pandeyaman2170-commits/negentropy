import { NextResponse } from "next/server";
import { billingOn, getCredits, getPayments, razorpayOn, userId } from "@/lib/billing";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const base = { enabled: billingOn(), payments: razorpayOn(), codeRequired: !billingOn() || !!process.env.ACCESS_CODE };
  if (!billingOn()) return NextResponse.json(base);
  try {
    const uid = await userId(req);
    if (!uid) return NextResponse.json({ ...base, credits: null });
    const [credits, history] = await Promise.all([getCredits(uid), new URL(req.url).searchParams.has("lite") ? [] : getPayments(uid).catch(e => { console.error(e); return []; })]);
    return NextResponse.json({ ...base, credits, history });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ ...base, credits: null });
  }
}
