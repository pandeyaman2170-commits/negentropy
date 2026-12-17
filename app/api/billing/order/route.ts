import { NextResponse } from "next/server";
import { razorpay, razorpayOn, userId } from "@/lib/billing";
import { PACKS, isPack } from "@/lib/packs";

export async function POST(req: Request) {
  if (!razorpayOn()) return NextResponse.json({ error: "Payments aren't open yet." }, { status: 503 });
  try {
    const uid = await userId(req);
    if (!uid) return NextResponse.json({ error: "Please log in first." }, { status: 401 });
    const { pack } = await req.json().catch(() => ({}));
    if (!isPack(pack)) return NextResponse.json({ error: "Unknown plan." }, { status: 400 });
    const order = await razorpay("orders", { amount: PACKS[pack].amount, currency: "INR", notes: { user_id: uid, pack } });
    return NextResponse.json({ orderId: order.id, amount: order.amount, key: process.env.RAZORPAY_KEY_ID, name: PACKS[pack].name });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Could not start the payment. Please try again." }, { status: 502 });
  }
}
