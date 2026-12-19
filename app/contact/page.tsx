import Link from "next/link";
export const metadata = { title: "Contact | Negentropy" };
const email = "ap1444752@gmail.com";

export default function Contact() {
  return (
    <main className="legal">
      <Link href="/">← Negentropy</Link>
      <h1>Contact us</h1>
      <p>For help with your account, payments, refunds or your data, email <a href={`mailto:${email}`}>{email}</a>. We aim to reply within 2 working days.</p>
    </main>
  );
}
