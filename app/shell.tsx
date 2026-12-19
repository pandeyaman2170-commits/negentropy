"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Builder from "./builder";

// The builder stays mounted once opened, so going to Pricing and back never loses an unfinished resume.
export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const onHome = path === "/";
  const [seen, setSeen] = useState(onHome);
  useEffect(() => { if (onHome) setSeen(true); }, [onHome]);
  useEffect(() => { window.scrollTo(0, 0); }, [path]);
  return <>
    {(seen || onHome) && !path.startsWith("/auth/") && <div hidden={!onHome}><Builder /></div>}
    {!onHome && children}
  </>;
}
