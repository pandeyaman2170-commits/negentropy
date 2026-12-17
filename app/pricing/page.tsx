"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Account, { type AccountHandle } from "../account";
import { supabase } from "@/lib/supabase";
import { PACKS, type PackId } from "@/lib/packs";

type Status = { payments: boolean; enabled: boolean; credits?: number | null };
type RazorpayCtor = new (o: Record<string, unknown>) => { open: () => void };

function loadCheckout() {
  return new Promise<RazorpayCtor>((resolve, reject) => {
    const w = window as unknown as { Razorpay?: RazorpayCtor };
    if (w.Razorpay) return resolve(w.Razorpay);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error()));
    s.onerror = () => { s.remove(); reject(new Error()); };
    document.body.appendChild(s);
  });
}

async function token() {
  return supabase ? (await supabase.auth.getSession()).data.session?.access_token ?? null : null;
}

export default function Pricing() {
  const [status, setStatus] = useState<Status | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const account = useRef<AccountHandle>(null);
  const pending = useRef<PackId | null>(null);

  const refresh = useCallback(async () => {
    const t = await token();
    const r = await fetch("/api/billing", { headers: t ? { authorization: `Bearer ${t}` } : {} });
    if (r.ok) setStatus(await r.json());
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function buy(pack: PackId) {
    setMsg("");
    const t = await token();
    if (!t) { pending.current = pack; account.current?.ask(); return; }
    setBusy(true);
    try {
      const [Razorpay, res] = await Promise.all([loadCheckout(),
        fetch("/api/billing/order", { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ pack }) })]);
      const order = await res.json();
      if (!res.ok) { setBusy(false); return setMsg(order.error || "Could not start the payment."); }
      new Razorpay({
        key: order.key, order_id: order.orderId, amount: order.amount, currency: "INR",
        name: "Negentropy", description: order.name, theme: { color: "#07080c" },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (r: Record<string, string>) => {
          setMsg("Confirming your payment...");
          try {
            const v = await fetch("/api/billing/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) });
            const out = await v.json();
            setMsg(out.status === "credited" ? "Payment successful. Your resumes are added. You can go back and build."
              : v.ok ? "Payment received. It's still being confirmed, refresh this page in a minute."
              : out.error || "We couldn't confirm the payment. If money was deducted, contact us.");
          } catch { setMsg("We couldn't confirm the payment yet. If money was deducted, refresh in a minute or contact us."); }
          setBusy(false);
          refresh();
        },
      }).open();
    } catch {
      setBusy(false);
      setMsg("Could not open the payment window. Check your connection or ad blocker and try again.");
    }
  }

  return (
    <main className="legal">
      <div className="authonly">
        <Account ref={account} cv={null} savedId={null} onSaved={() => {}} onOpen={() => {}} onSignOut={() => {}}
          onLogin={() => { const pack = pending.current; pending.current = null; refresh(); if (pack) buy(pack); }}
          onCancel={() => { pending.current = null; }} />
      </div>
      <a href="/">← Negentropy</a>
      <h1>Pricing</h1>
      <p className="muted">Your first resume is free. Pay only if you want more. One-time payment, no subscription.</p>
      {typeof status?.credits === "number" && <p>You have <b>{status.credits}</b> {status.credits === 1 ? "resume" : "resumes"} left.</p>}
      <div className="plans">
        {(Object.keys(PACKS) as PackId[]).map(id => <div className="card" key={id}>
          <b>{PACKS[id].name}</b>
          <div className="price">₹{PACKS[id].amount / 100}</div>
          <p className="muted">{PACKS[id].blurb}</p>
          <button disabled={busy || !status?.payments} onClick={() => buy(id)}>{status && !status.payments ? "Coming soon" : "Pay with UPI or net banking"}</button>
        </div>)}
      </div>
      {msg && <p role="status">{msg}</p>}
      <p className="muted">Payments are processed securely by Razorpay. We never see your UPI PIN or bank details.</p>
    </main>
  );
}
