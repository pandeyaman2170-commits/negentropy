import Link from "next/link";
export const metadata = { title: "Terms of Service | Negentropy" };

const email = "ap1444752@gmail.com";

export default function Terms() {
  return (
    <main className="legal">
      <Link href="/">← Negentropy</Link>
      <h1>Terms of Service</h1>
      <p className="muted">Last updated: 17 December 2026</p>
      <p>By using Negentropy (negentropy.vercel.app), you agree to these terms.</p>

      <h2>The service</h2>
      <p>Negentropy uses AI to analyze resumes and draft resumes tailored to a job description. It is in beta and may change, be limited or be unavailable at times. Prices are shown on the <Link href="/pricing">Pricing</Link> page and refunds are covered by the <Link href="/refund">Refund Policy</Link>.</p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>You must be at least 18 years old and keep your login secure.</li>
        <li>Only upload a resume that is yours, or that you have permission to use.</li>
        <li>AI output can contain mistakes. <b>Review everything, and make sure it is true, before you send a resume to anyone.</b></li>
        <li>Do not use the service for fraud or misrepresentation, to break the law, or to disrupt, overload or gain unauthorized access to it.</li>
      </ul>

      <h2>Your content</h2>
      <p>You keep ownership of what you upload and of your resumes. You allow us and our service providers to process that content as needed to provide the service, as described in the <Link href="/privacy">Privacy Policy</Link>.</p>

      <h2>No guarantee of results</h2>
      <p>Scores are estimates. We do not guarantee that a resume will pass any applicant tracking system, or lead to an interview or a job. Negentropy is not affiliated with any employer whose job description you use.</p>

      <h2>Liability and termination</h2>
      <p>The service is provided as is. To the extent the law allows, we are not liable for indirect or consequential losses from using it. We may suspend accounts that break these terms. You can stop using the service and ask us to delete your account at any time.</p>

      <h2>Changes and contact</h2>
      <p>We may update these terms and will change the date above when we do. Questions: <a href={`mailto:${email}`}>{email}</a></p>
    </main>
  );
}
