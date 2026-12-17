import "./globals.css";

export const metadata = { title: "Negentropy | Order from chaos", description: "Turn your resume into the best CV for the job you want." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
