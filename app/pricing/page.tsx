"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Account, { type AccountHandle } from "../account";
import { supabase } from "@/lib/supabase";
import { PACKS, type PackId } from "@/lib/packs";

type Status = { payments: boolean; enabled: boolean; credits?: number | null; history?: { pack: string; credits: number; created_at: string }[] };
type RazorpayCtor = new (o: Record<string, unknown>) => { open: () => void; on: (event: string, cb: (e: { error?: { description?: string } }) => void) => void };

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
  const [result, setResult] = useState<{ kind: "success" | "failed" | "cancelled" | "pending"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const account = useRef<AccountHandle>(null);
  const pending = useRef<PackId | null>(null);

  const refresh = useCallback(async () => {
    const t = await token();
    const r = await fetch("/api/billing", { headers: t ? { authorization: `Bearer ${t}` } : {} });
    if (r.ok) setStatus(await r.json());
  }, []);
  useEffect(() => { refresh(); loadCheckout().catch(() => {}); }, [refresh]);

  async function confirmPayment(r: Record<string, string>) {
    setResult({ kind: "pending", text: "Confirming your payment. This usually takes a few seconds." });
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const v = await fetch("/api/billing/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) });
        const out = await v.json();
        if (out.status === "credited") {
          await refresh();
          window.dispatchEvent(new Event("credits-changed"));
          return setResult({ kind: "success", text: "Your resumes have been added to your account." });
        }
        if (v.status === 400) return setResult({ kind: "failed", text: "We couldn't verify this payment. If money was deducted, contact us and we'll sort it out." });
      } catch {}
      await new Promise(done => setTimeout(done, 4000));
    }
    setResult({ kind: "pending", text: "Your bank is taking longer than usual. Please don't pay again. Your resumes will be added automatically once it's confirmed. If they aren't within an hour, contact us." });
  }

  async function buy(pack: PackId) {
    setMsg(""); setResult(null);
    const t = await token();
    if (!t) { pending.current = pack; account.current?.ask(); return; }
    setBusy(true);
    try {
      const [Razorpay, res] = await Promise.all([loadCheckout(),
        fetch("/api/billing/order", { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ pack }) })]);
      const order = await res.json();
      if (!res.ok) { setBusy(false); return setMsg(order.error || "Could not start the payment."); }
      let paid = false, failure = "";
      const rz = new Razorpay({
        key: order.key, order_id: order.orderId, amount: order.amount, currency: "INR",
        name: "Negentropy", description: order.name, theme: { color: "#07080c" },
        modal: { ondismiss: () => {
          setBusy(false);
          if (paid) return;
          setResult(failure
            ? { kind: "failed", text: `${failure} You have not received any resumes for this attempt. If money was deducted, your bank normally returns it automatically.` }
            : { kind: "cancelled", text: "You closed the payment window before paying. You can try again whenever you like." });
        } },
        handler: async (r: Record<string, string>) => {
          paid = true;
          await confirmPayment(r);
          setBusy(false);
        },
      });
      // Razorpay lets the user retry inside its window, so the failure is shown once they close it.
      rz.on("payment.failed", (e: { error?: { description?: string } }) => { failure = e.error?.description || "The payment didn't go through."; });
      rz.open();
    } catch {
      setBusy(false);
      setMsg("Could not open the payment window. Check your connection or ad blocker and try again.");
    }
  }

  const credits = status?.credits;
  const titles = { success: "Payment successful", failed: "Payment failed", cancelled: "Payment cancelled", pending: "Confirming payment" };

  return (
    <main className="legal">
      <div className="authonly">
        <Account ref={account} cv={null} savedId={null} onSaved={() => {}} onOpen={() => {}} onSignOut={() => {}}
          onLogin={() => { const pack = pending.current; pending.current = null; refresh(); if (pack) buy(pack); }}
          onCancel={() => { pending.current = null; }} />
      </div>
      <h1>Pricing</h1>
      <p className="muted">Your first resume is free. Pay only if you want more. One-time payment, credits don&apos;t renew or auto-charge.</p>
      {result && <div className={`card result-box ${result.kind}`} role="status">
        <b>{titles[result.kind]}</b>
        <p>{result.text}</p>
        {result.kind === "success" && <a className="btn" href="/">Build a resume</a>}
        {result.kind === "failed" && <a className="link" href="/contact">Contact us</a>}
      </div>}
      {typeof credits === "number" && result?.kind !== "success" && <div className="card balance">
        <span>You have <b>{credits}</b> {credits === 1 ? "resume" : "resumes"} left.</span>
        {credits > 0 && <a className="btn" href="/">Build a resume</a>}
      </div>}
      <div className="plans">
        {(Object.keys(PACKS) as PackId[]).map(id => <div className={`card${id === "hunt" ? " best" : ""}`} key={id}>
          {id === "hunt" && <span className="badge">Best value</span>}
          <b>{PACKS[id].name}</b>
          <div className="price">₹{PACKS[id].amount / 100}</div>
          <p className="muted">{PACKS[id].blurb}</p>
          <button disabled={busy || status?.payments === false} onClick={() => buy(id)}>
            {status && !status.payments ? "Coming soon" : typeof credits === "number" && credits > 0 ? `Add ${PACKS[id].credits} ${PACKS[id].credits === 1 ? "resume" : "resumes"}` : "Pay with UPI or net banking"}
          </button>
        </div>)}
      </div>
      {msg && <p className="error" role="alert">{msg}</p>}
      <p className="muted">Payments are processed securely by Razorpay. We never see your UPI PIN or bank details. <a href="/refund">Refund policy</a></p>
      {!!status?.history?.length && <>
        <h2>Your purchases</h2>
        {status.history.map(h => <div className="saved" key={h.created_at}>
          <span>{PACKS[h.pack as PackId]?.name ?? h.pack} · {h.credits} {h.credits === 1 ? "resume" : "resumes"}</span>
          <span className="muted">{new Date(h.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
        </div>)}
      </>}
    </main>
  );
}
