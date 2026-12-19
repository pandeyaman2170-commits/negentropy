import Link from "next/link";
export const metadata = { title: "Privacy Policy | Negentropy" };

const email = "ap1444752@gmail.com";

export default function Privacy() {
  return (
    <main className="legal">
      <Link href="/">← Negentropy</Link>
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated: 17 December 2026</p>
      <p>Negentropy (negentropy.vercel.app) analyzes your resume against a job description and helps you create a tailored resume. This page explains what we do with your information. The service is currently in beta.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Account details:</b> your email address. If you sign up with a password, it is stored in hashed form by our authentication provider. If you use Google sign-in, we receive basic profile information such as your name, email address and profile picture. We do not access your Gmail, Drive or contacts.</li>
        <li><b>What you submit:</b> your resume file or the details you type in, the job description and your answers to our questions. We use these to produce your analysis and resume, and do not save them in our database.</li>
        <li><b>Resumes you choose to save:</b> if you save a resume to your account, we store its text, which can include your name, contact details, links, education and work history.</li>
        <li><b>Payments:</b> payments are processed by Razorpay. We store the order reference and the credits purchased. We do not receive your UPI PIN, card number or bank login.</li>
        <li><b>Technical data:</b> our hosting and infrastructure providers may log information such as IP address, browser type, request times and errors.</li>
      </ul>

      <h2>Who processes your information</h2>
      <ul>
        <li><b>Vercel</b> hosts the website.</li>
        <li><b>Supabase</b> provides login and stores accounts and saved resumes.</li>
        <li><b>Google Gemini</b> processes your resume, job description and answers to generate results. <b>Groq</b> does the same when Gemini is unavailable. We may also use <b>Anthropic Claude</b> for this.</li>
      </ul>
      <p>These providers may process data outside your country and handle it under their own terms. <b>During the beta we may use free tiers of AI services, and some free tiers allow the provider to retain submitted content and use it to improve their models.</b> Please do not submit information you are not comfortable sharing this way.</p>
      <p>We do not sell your personal information.</p>

      <h2>Storage on your device</h2>
      <p>We use your browser&apos;s storage to keep you logged in. Logging out clears your session and any resume copy this site kept in that browser. PDFs are generated in your browser.</p>

      <h2>Retention and your choices</h2>
      <ul>
        <li>Saved resumes stay until you delete them from My resumes or your account is deleted.</li>
        <li>You can ask for a copy or correction of your data, or for deletion of your account and saved resumes, by emailing us.</li>
        <li>You can remove Negentropy&apos;s access to your Google account at any time from your Google Account settings.</li>
      </ul>

      <h2>Security and age</h2>
      <p>Saved resumes are protected by per-user access rules, and the site uses HTTPS. No system is completely secure. As the operator, we can technically access stored data to run and support the service. Negentropy is not intended for people under 18.</p>

      <h2>Changes and contact</h2>
      <p>We will update this page if our practices change. Questions or requests: <a href={`mailto:${email}`}>{email}</a></p>
    </main>
  );
}
