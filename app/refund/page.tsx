import Link from "next/link";
import Shield from "../shield";
export const metadata = { title: "Refund Policy" };
const email = "ap1444752@gmail.com";

export default function Refund() {
  return (
    <main className="legal">
      <Link href="/">← Negentropy</Link>
      <h1>Money-back guarantee and refund policy</h1>
      <p className="muted">Last updated: 19 December 2026</p>

      <div className="guarantee">
        <span className="shieldicon"><Shield size={26} /></span>
        <div>
          <b>7 days. Full refund. No questions asked.</b>
          <p>Buy a pack and try it. If it isn&apos;t right for you, you get every rupee back.</p>
        </div>
      </div>

      <h2>How to get your refund</h2>
      <ol>
        <li>Log in and open <Link href="/pricing">Pricing</Link>.</li>
        <li>Under &ldquo;Your purchases&rdquo;, click <b>Get a refund</b> next to the purchase and confirm.</li>
        <li>The full amount goes back to the payment method you used (UPI, bank account or card). Banks usually show it within 5 to 7 working days.</li>
      </ol>
      <p>You can do this at any time within 7 days of the purchase, for any reason. You don&apos;t need to explain why, and you don&apos;t need to email us.</p>

      <h2>What happens to your resumes</h2>
      <ul>
        <li>The resumes from the refunded purchase are removed from your account.</li>
        <li>PDFs you already downloaded are yours to keep.</li>
        <li>Your free first resume is not a purchase, so it is never affected.</li>
      </ul>

      <h2>Good to know</h2>
      <ul>
        <li>Purchases are one-time payments for resume credits. There is no subscription to cancel and nothing renews.</li>
        <li>Each account can use the self-service refund up to 2 times. If you need more, contact us and we will look at your case.</li>
        <li>If you were charged twice, or paid and did not receive your resumes, we will add them or refund the payment, at any time. Email us the payment date and amount.</li>
        <li>If generating a resume fails, the credit is returned to your account automatically.</li>
        <li>After 7 days, purchases can no longer be refunded through the page. Contact us if something went wrong and we will help.</li>
      </ul>

      <p>Questions? Email <a href={`mailto:${email}`}>{email}</a> from your account email. We aim to reply within 2 working days.</p>
    </main>
  );
}
