import type { CV } from "./pdf";

// One login system lives in the header. Pages talk to it through here, so nothing is duplicated
// and the builder can keep its state while the person visits another page.
type Cb = { onLogin: () => void; onCancel: () => void };
type Api = { ask: (cb: Cb) => void; save: (asNew: boolean) => Promise<string | null> };
export type Bridge = { cv: CV | null; savedId: string | null; onSaved: (id: string | null) => void; onOpen: (id: string, cv: CV) => void };

let api: Api | null = null;
let bridge: Bridge | null = null;
let pendingOpen: { id: string; cv: CV } | null = null;
const subs = new Set<() => void>();

export const auth = {
  register(a: Api | null) { api = a; },
  ask(cb: Cb) { api?.ask(cb); },
  save(asNew = false) { return api ? api.save(asNew) : Promise.resolve(null); },
  setBridge(b: Bridge | null) { bridge = b; subs.forEach(f => f()); },
  getBridge: () => bridge,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  // A saved resume chosen from another page is opened as soon as the builder is on screen.
  open(id: string, cv: CV) { if (bridge) bridge.onOpen(id, cv); else pendingOpen = { id, cv }; },
  takePendingOpen() { const p = pendingOpen; pendingOpen = null; return p; },
};
