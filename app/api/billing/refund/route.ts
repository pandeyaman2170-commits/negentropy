import { NextResponse } from "next/server";
import { razorpayOn, refundPurchase, userId } from "@/lib/billing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WORDS = {
  not_found: ["We couldn't find that purchase on your account.", 404],
  already: ["This purchase has already been refunded, or a refund is in progress.", 409],
  expired: ["The 7-day refund window for this purchase has ended. Contact us if something went wrong.", 410],
  limit: ["This account has used its refunds. Contact us and we'll look into it.", 429],
  setup: ["Refunds aren't switched on yet. Contact us and we'll refund you by hand.", 503],
} as const;

export async function POST(req: Request) {
  if (!razorpayOn()) return NextResponse.json({ error: "Payments aren't open yet." }, { status: 503 });
  const uid = await userId(req);
  if (!uid) return NextResponse.json({ error: "Log in to request a refund." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  try {
    const out = await refundPurchase(uid, String(b.ref || ""));
    if (out.ok) return NextResponse.json({ ok: true });
    const [error, status] = WORDS[out.code];
    return NextResponse.json({ error }, { status });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "We couldn't start the refund just now. Nothing was changed. Try again in a minute, or contact us." }, { status: 502 });
  }
}
