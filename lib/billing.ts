import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "crypto";
import { PACKS, isPack } from "./packs";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL;

// Credits are enforced only once the Supabase secret key is added.
export const billingOn = () => !!(url() && process.env.SUPABASE_SECRET_KEY);
export const razorpayOn = () => !!(billingOn() && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

const admin = () => createClient(url()!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

export async function userId(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  return error ? null : data.user?.id ?? null;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await admin().rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}

export const getCredits = (uid: string) => rpc<number>("get_credits", { uid });
// The money-back guarantee: how long it lasts and how many times one account can use it.
export const REFUND_DAYS = 7;
export const MAX_REFUNDS = 2;

export type Purchase = { ref: string; pack: string; credits: number; created_at: string; refunded: boolean; refund_by: string; refundable: boolean };

export async function getPayments(uid: string): Promise<Purchase[]> {
  const q = (cols: string) => admin().from("payments").select(cols).eq("user_id", uid).order("created_at", { ascending: false }).limit(20);
  let ready = true;
  let r = await q("ref,pack,credits,created_at,refund_status");
  // Before supabase/refunds.sql has been run the refund columns don't exist: show purchases, hide refunds.
  if (r.error && /refund_status/.test(r.error.message)) { ready = false; r = await q("ref,pack,credits,created_at"); }
  if (r.error) throw new Error(`payments: ${r.error.message}`);
  const now = Date.now();
  return (r.data as unknown as { ref: string; pack: string; credits: number; created_at: string; refund_status?: string | null }[]).map(p => {
    const by = new Date(p.created_at).getTime() + REFUND_DAYS * 86_400_000;
    return { ref: p.ref, pack: p.pack, credits: p.credits, created_at: p.created_at, refunded: p.refund_status === "done", refund_by: new Date(by).toISOString(), refundable: ready && !p.refund_status && now < by };
  });
}

export type RefundResult = { ok: true } | { ok: false; code: "not_found" | "expired" | "already" | "limit" | "setup" };

// Refunds the whole payment through Razorpay. The database reserves the refund first, so it happens at most once.
export async function refundPurchase(uid: string, ref: string): Promise<RefundResult> {
  if (!/^order_[A-Za-z0-9]+$/.test(ref)) return { ok: false, code: "not_found" };
  let began: string;
  try {
    began = await rpc<string>("begin_refund", { uid, order_ref: ref, window_days: REFUND_DAYS, max_refunds: MAX_REFUNDS });
  } catch (e) {
    if (/begin_refund|schema cache|does not exist/i.test(String(e))) return { ok: false, code: "setup" };
    throw e;
  }
  if (began !== "ok") return { ok: false, code: began as "not_found" | "expired" | "already" | "limit" };
  try {
    const list = await razorpay(`orders/${ref}/payments`);
    const pay = (list.items || []).find((x: { status: string }) => x.status === "captured" || x.status === "refunded");
    if (!pay) throw new Error("no captured payment for " + ref);
    const left = pay.amount - (pay.amount_refunded || 0);
    let id = "already_refunded";
    if (left > 0) id = (await razorpay(`payments/${pay.id}/refund`, { amount: left, notes: { reason: "7-day money-back guarantee", user_id: uid, order: ref } })).id;
    await rpc<void>("finish_refund", { uid, order_ref: ref, refund: id });
    return { ok: true };
  } catch (e) {
    await rpc<void>("abort_refund", { uid, order_ref: ref }).catch(() => {});
    throw e;
  }
}

export const useCredit = (uid: string) => rpc<boolean>("use_credit", { uid });
export const returnCredit = (uid: string) => rpc<void>("return_credit", { uid });
export const useAnalysis = (uid: string) => rpc<boolean>("use_analysis", { uid, daily_limit: 20 });

export function signed(payload: string, signature: string, secret: string) {
  const expected = Buffer.from(createHmac("sha256", secret).update(payload).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export async function razorpay(path: string, body?: unknown) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(`${process.env.RAZORPAY_BASE_URL || "https://api.razorpay.com"}/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Razorpay ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Asks Razorpay for the order itself, and credits the buyer only if it is fully paid at our price.
export async function creditOrder(orderId: string): Promise<"credited" | "pending" | "invalid"> {
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) return "invalid";
  const order = await razorpay(`orders/${orderId}`);
  const { user_id, pack } = order.notes || {};
  if (!user_id || !isPack(pack)) return "invalid";
  const p = PACKS[pack];
  if (order.currency !== "INR" || order.amount !== p.amount) return "invalid";
  if (order.status !== "paid") return "pending";
  await rpc<boolean>("grant_credits", { uid: user_id, order_ref: orderId, pay_provider: "razorpay", pack_id: pack, amount: p.credits });
  return "credited";
}
