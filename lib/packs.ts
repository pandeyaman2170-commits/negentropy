// Prices live here. amount is in paise (14900 = ₹149). The server never trusts a price from the browser.
export const PACKS = {
  single: { name: "Single resume", amount: 14900, credits: 1, blurb: "One tailored resume for one job" },
  hunt: { name: "Job hunt pack", amount: 39900, credits: 30, blurb: "30 tailored resumes, about ₹13 each" },
} as const;

export type PackId = keyof typeof PACKS;
export const isPack = (v: unknown): v is PackId => typeof v === "string" && Object.hasOwn(PACKS, v);
