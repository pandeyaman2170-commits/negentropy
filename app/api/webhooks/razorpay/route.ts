import { NextResponse } from "next/server";
import { creditOrder, razorpayOn, signed } from "@/lib/billing";

// Safety net: credits the buyer even if they closed the tab right after paying.
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!razorpayOn() || !secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const raw = await req.text();
  if (!signed(raw, req.headers.get("x-razorpay-signature") || "", secret))
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  try {
    const event = JSON.parse(raw);
    if (event.event === "order.paid") {
      const status = await creditOrder(String(event.payload?.order?.entity?.id || ""));
      if (status === "pending") return NextResponse.json({ error: "Not paid yet" }, { status: 503 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Retry later" }, { status: 500 });
  }
}
