import "./globals.css";
import Nav from "./nav";

export const metadata = { title: "Negentropy | Order from chaos", description: "Turn your resume into the best CV for the job you want." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><Nav />{children}<footer className="foot noprint"><a href="/pricing">Pricing</a><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><a href="/refund">Refunds</a><a href="/contact">Contact</a></footer></body></html>;
}
