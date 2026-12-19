import "./globals.css";
import Link from "next/link";
import Nav from "./nav";
import Shell from "./shell";

export const metadata = { title: "Negentropy | Order from chaos", description: "Turn your resume into the best CV for the job you want." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/Display-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        <Nav />
        <Shell>{children}</Shell>
        <footer className="foot noprint">
          <div className="foot-in">
            <Link href="/pricing">Pricing</Link><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link><Link href="/refund">Refunds</Link><Link href="/contact">Contact</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
