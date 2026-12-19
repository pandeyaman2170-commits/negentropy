import { createHash, timingSafeEqual } from "crypto";

// When Supabase is configured, only logged-in users may spend AI quota.
export async function loggedIn(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return true;
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return false;
  const res = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/user`, {
    headers: { apikey: key, authorization: auth }, cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return true;
  if (res.status === 401 || res.status === 403) return false;
  throw new Error(`Supabase auth check failed: ${res.status}`);
}

const hash = (s: string) => createHash("sha256").update(s).digest();
export const codeMatches = (expected: string, given: string) => timingSafeEqual(hash(expected), hash(given));
