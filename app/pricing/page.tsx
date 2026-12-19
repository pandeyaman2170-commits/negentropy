"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { auth } from "@/lib/auth-bus";
import { cachedStatus, rememberStatus, type Status } from "@/lib/billing-client";
import { PACKS, type PackId } from "@/lib/packs";
import Shield from "../shield";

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
  const [status, setStatus] = useState<Status | null>(() => cachedStatus());
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<{ kind: "success" | "failed" | "cancelled" | "pending" | "refund"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [refunding, setRefunding] = useState(false);
  const [refundErr, setRefundErr] = useState("");

  const refresh = useCallback(async () => {
    const t = await token();
    const r = await fetch("/api/billing", { headers: t ? { authorization: `Bearer ${t}` } : {} });
    if (r.ok) setStatus(rememberStatus(await r.json()));
  }, []);
  useEffect(() => {
    refresh(); loadCheckout().catch(() => {});
    // Logging in or out from the header should update this page too.
    const sub = supabase?.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
    return () => sub?.data.subscription.unsubscribe();
  }, [refresh]);

  async function confirmPayment(r: Record<string, string>) {
    setResult({ kind: "pending", text: "Confirming your payment. This usually takes a few seconds." });
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        const v = await fetch("/api/billing/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) });
        const out = await v.json();
        if (out.status === "credited") {
          await refresh();
          window.dispatchEvent(new Event("credits-changed"));
          return setResult({ kind: "success", text: "Your resumes have been added to your account. You're covered by our 7-day money-back guarantee." });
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
    if (!t) { auth.ask({ onLogin: () => buy(pack), onCancel: () => {} }); return; }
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

  async function refund(ref: string, amount: string) {
    setRefunding(true); setRefundErr("");
    const t = await token();
    try {
      const r = await fetch("/api/billing/refund", { method: "POST", headers: { authorization: `Bearer ${t}`, "content-type": "application/json" }, body: JSON.stringify({ ref }) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok) { setRefundErr(out.error || "We couldn't start the refund. Nothing was changed. Try again in a minute."); setRefunding(false); return; }
      setConfirming(null); setRefunding(false); setResult({ kind: "refund", text: `${amount} is on its way back to your original payment method. Banks usually take 5 to 7 working days to show it.` });
      window.scrollTo({ top: 0 });
      await refresh();
      window.dispatchEvent(new Event("credits-changed"));
    } catch {
      setRefunding(false); setRefundErr("We couldn't reach the server. Nothing was changed. Check your connection and try again.");
    }
  }

  const credits = status?.credits;
  const titles = { success: "Payment successful", failed: "Payment failed", cancelled: "Payment cancelled", pending: "Confirming payment", refund: "Refund started" };
  const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  return (
    <main className="page pricing">
      <h1>Pricing</h1>
      <p className="lede">Your first resume is free. Pay only if you want more. One-time payment, credits don&apos;t renew or auto-charge.</p>
      <div className="guarantee">
        <span className="shieldicon"><Shield size={26} /></span>
        <div>
          <b>7-day money-back guarantee</b>
          <p>Buy a pack and try it. If it isn&apos;t right for you, get every rupee back within 7 days. One click on this page, no questions asked.</p>
        </div>
      </div>
      {result && <div className={`notice result-box ${result.kind}`} role="status">
        <b>{titles[result.kind]}</b>
        <p>{result.text}</p>
        {result.kind === "success" && <Link className="btn" href="/">Build a resume</Link>}
        {result.kind === "failed" && <Link className="link" href="/contact">Contact us</Link>}
      </div>}
      {typeof credits === "number" && result?.kind !== "success" && <div className="card balance">
        <span>You have <b>{credits}</b> {credits === 1 ? "resume" : "resumes"} left.</span>
        {credits > 0 && <Link className="btn" href="/">Build a resume</Link>}
      </div>}
      <div className="plans">
        {(Object.keys(PACKS) as PackId[]).map(id => <div className={`card plan${id === "hunt" ? " best" : ""}`} key={id}>
          <div className="plan-head"><h2>{PACKS[id].name}</h2>{id === "hunt" && <span className="badge">Best value</span>}</div>
          <div className="price">₹{PACKS[id].amount / 100}</div>
          <p className="muted">{PACKS[id].blurb}</p>
          <button className={`wide${id === "hunt" ? "" : " ghost"}`} disabled={busy || status?.payments === false} onClick={() => buy(id)}>
            {status && !status.payments ? "Coming soon" : typeof credits === "number" && credits > 0 ? `Add ${PACKS[id].credits} ${PACKS[id].credits === 1 ? "resume" : "resumes"}` : "Pay with UPI or net banking"}
          </button>
          <div className="assure"><Shield size={15} />Full refund within 7 days</div>
        </div>)}
      </div>
      {msg && <p className="error" role="alert">{msg}</p>}
      <p className="muted small">Payments are processed securely by Razorpay. We never see your UPI PIN or bank details. <Link className="link" href="/refund">Money-back guarantee and refund policy</Link></p>
      {!!status?.history?.length && <>
        <h2 className="sub">Your purchases</h2>
        {status.history.map(h => {
          const pk = PACKS[h.pack as PackId];
          const amount = pk ? `₹${pk.amount / 100}` : "this payment";
          const n = `${h.credits} ${h.credits === 1 ? "resume" : "resumes"}`;
          return <div className="purchase" key={h.ref}>
            <div className="saved">
              <div className="pinfo">
                <span>{pk?.name ?? h.pack}, {n}</span>
                <span className="muted small">{new Date(h.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
              </div>
              {h.refunded ? <span className="tag">Refunded</span>
                : h.refundable ? <div className="rf">
                  <button className="ghost sm" disabled={refunding} onClick={() => { setConfirming(confirming === h.ref ? null : h.ref); setRefundErr(""); }}>Get a refund</button>
                  <small className="muted">Until {day(h.refund_by)}</small>
                </div> : null}
            </div>
            {confirming === h.ref && <div className="confirm" role="group" aria-label="Confirm refund">
              <p><b>Refund {amount} to your original payment method?</b> The {n} from this purchase will be removed from your account. PDFs you have already downloaded are yours to keep.</p>
              {refundErr && <p className="error" role="alert">{refundErr}</p>}
              <div className="row">
                <button disabled={refunding} onClick={() => refund(h.ref, amount)}>{refunding ? "Refunding..." : `Yes, refund ${amount}`}</button>
                <button className="ghost" disabled={refunding} onClick={() => setConfirming(null)}>Keep my resumes</button>
              </div>
            </div>}
          </div>;
        })}
      </>}
    </main>
  );
}
