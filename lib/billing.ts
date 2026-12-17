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
export async function getPayments(uid: string) {
  const { data, error } = await admin().from("payments").select("pack,credits,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error(`payments: ${error.message}`);
  return data;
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
