// The last billing answer, kept in memory so the next page can show it at once instead of waiting.
export type Status = { enabled: boolean; payments: boolean; codeRequired: boolean; credits?: number | null; history?: { pack: string; credits: number; created_at: string }[] };

let cache: Status | null = null;
export const cachedStatus = () => cache;
export function rememberStatus(s: Status) {
  cache = { ...s, history: s.credits == null ? undefined : s.history ?? cache?.history };
  return cache;
}
