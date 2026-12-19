// A shield with a tick, used wherever the money-back guarantee is mentioned.
export default function Shield({ size = 18 }: { size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3l7 3v5.5c0 4.4-2.9 8.2-7 9.5-4.1-1.3-7-5.1-7-9.5V6z" /><path d="M8.8 12.2l2.2 2.2 4.2-4.4" /></svg>;
}
