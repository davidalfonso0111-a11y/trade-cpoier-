import type { LivePos, Trade } from "./types";

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const demoRng = rng;

function ds(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export const DEMO_ACCOUNTS = [
  { naam: "Funded-50K-A", maat: 1 },
  { naam: "Funded-50K-B", maat: 2 },
  { naam: "Eval-100K", maat: 0.5 },
];

let teller = 1000;

// Eén trade op alle demo-accounts tegelijk, zoals een copier dat doet.
export function maakDemoGroep(dag: Date, r: () => number, uur = 15, minuut = 15, uitkomst?: "TP" | "BE" | "SL"): Trade[] {
  const kans = r();
  const o = uitkomst ?? (kans < 0.46 ? "TP" : kans < 0.64 ? "BE" : "SL");
  const basis = o === "TP" ? Math.round(180 + r() * 520) : o === "SL" ? -Math.round(140 + r() * 260) : Math.round((r() * 2 - 1) * 40);
  const instrument = r() < 0.7 ? "MNQ 03-27" : "NQ 03-27";
  const contracts = 1 + Math.floor(r() * 3);
  const entry = new Date(dag); entry.setHours(uur, minuut + Math.floor(r() * 30), Math.floor(r() * 60), 0);
  const duur = 60 + Math.floor(r() * 1500);
  const exit = new Date(entry.getTime() + duur * 1000);
  const richting: "long" | "short" = r() < 0.55 ? "long" : "short";
  const ep = Math.round((21400 + r() * 300) * 4) / 4;
  const waarde = instrument.startsWith("MNQ") ? 2 : 20;
  const pts = basis / (contracts * waarde);
  return DEMO_ACCOUNTS.map((a) => ({
    id: "demo-" + teller++,
    trade_date: ds(dag),
    pnl_cents: Math.round(basis * a.maat) * 100,
    note: null,
    breakeven: o === "BE",
    source: "auto" as const,
    account: a.naam, instrument, direction: richting,
    contracts: Math.max(1, Math.round(contracts * a.maat)),
    entry_time: entry.toISOString(), exit_time: exit.toISOString(), duration_seconds: duur,
    entry_price: ep, exit_price: Math.round((ep + (richting === "long" ? pts : -pts)) * 4) / 4,
    created_at: new Date(exit.getTime() + teller).toISOString(),
  }));
}

export function demoTrades(): Trade[] {
  const r = rng(20261221);
  const lijst: Trade[] = [];
  const nu = new Date();
  for (let i = 44; i >= 1; i--) {
    const d = new Date(nu.getFullYear(), nu.getMonth(), nu.getDate() - i);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const n = r() < 0.15 ? 0 : 1 + Math.floor(r() * 3);
    let verliezen = 0;
    for (let k = 0; k < n; k++) {
      const g = maakDemoGroep(d, r, 15, k * 25);
      if (g[0].pnl_cents < 0 && !g[0].breakeven) verliezen++;
      lijst.push(...g);
      if (verliezen >= 2 || (g[0].pnl_cents > 0 && !g[0].breakeven)) break;
    }
  }
  // vandaag: één afgeronde trade zodat het dashboard meteen leeft
  lijst.push(...maakDemoGroep(nu, r, 9, 0, "TP").map((t) => ({ ...t, entry_time: new Date(nu.getTime() - 3600e3).toISOString(), exit_time: new Date(nu.getTime() - 3000e3).toISOString() })));
  return lijst;
}

export function demoLive(r: () => number): LivePos {
  return {
    id: "live-1", account: "Funded-50K-A", instrument: "MNQ 03-27", direction: r() < 0.5 ? "long" : "short",
    contracts: 2, entry_price: Math.round((21500 + r() * 200) * 4) / 4, unrealized_cents: 0,
    opened_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  };
}
