import { NextResponse } from "next/server";
import { creditOrder, razorpayOn, signed } from "@/lib/billing";

export async function POST(req: Request) {
  if (!razorpayOn()) return NextResponse.json({ error: "Payments aren't open yet." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const order = String(b.razorpay_order_id || ""), payment = String(b.razorpay_payment_id || "");
  if (!signed(`${order}|${payment}`, String(b.razorpay_signature || ""), process.env.RAZORPAY_KEY_SECRET!))
    return NextResponse.json({ error: "Payment could not be verified." }, { status: 400 });
  try {
    const status = await creditOrder(order);
    if (status === "invalid") return NextResponse.json({ error: "Payment could not be verified." }, { status: 400 });
    return NextResponse.json({ status });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ status: "pending" });
  }
}
