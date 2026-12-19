import Link from "next/link";
export const metadata = { title: "Refund Policy | Negentropy" };
const email = "ap1444752@gmail.com";

export default function Refund() {
  return (
    <main className="legal">
      <Link href="/">← Negentropy</Link>
      <h1>Refund and Cancellation Policy</h1>
      <p className="muted">Last updated: 17 December 2026</p>
      <ul>
        <li>Purchases are one-time payments for resume credits. There is no subscription to cancel.</li>
        <li>If you paid and did not receive your credits, or were charged twice, we will add the credits or refund the payment.</li>
        <li>You can request a refund within 7 days of purchase if you have not used any of the credits from that purchase.</li>
        <li>Credits already used to generate a resume are not refundable. If generation fails, the credit is returned to your account.</li>
        <li>Approved refunds go back to the original payment method, typically within 5-7 working days depending on your bank.</li>
      </ul>
      <p>To request a refund, email <a href={`mailto:${email}`}>{email}</a> from your account email with the payment date and amount.</p>
    </main>
  );
}
