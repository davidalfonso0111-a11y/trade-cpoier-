import { outcomeOf, type Outcome, type Period, type Trade, type TradeGroup } from "./types";
import { todayStr } from "./format";

function startOf(period: Period): string | null {
  if (period === "alles") return null;
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "week") d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // maandag
  else if (period === "maand") d.setDate(1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function inPeriod(trades: Trade[], period: Period): Trade[] {
  const from = startOf(period);
  return from ? trades.filter((t) => t.trade_date >= from) : trades;
}

// Dezelfde trade op meerdere accounts (copier) telt als één trade: zelfde instrument, richting en minuut.
export function groupKey(t: Trade): string {
  if (t.source === "manual" || !t.instrument || !t.entry_time) return "m-" + t.id;
  return [t.trade_date, t.instrument, t.direction, t.entry_time.slice(0, 16)].join("|");
}

export function groupTrades(trades: Trade[]): TradeGroup[] {
  const map = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = groupKey(t);
    const a = map.get(k);
    if (a) a.push(t); else map.set(k, [t]);
  }
  const out: TradeGroup[] = [];
  for (const [key, rows] of map) {
    rows.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const master = rows[0];
    out.push({
      key, rows, master,
      pnl: rows.reduce((s, r) => s + r.pnl_cents, 0),
      outcome: outcomeOf(master),
      date: master.trade_date,
      time: master.exit_time ?? master.created_at,
    });
  }
  return out.sort((a, b) => (a.time < b.time ? -1 : 1));
}

export interface DayPoint { date: string; pnl: number; cumulative: number; count: number; }

export interface Stats {
  total: number;
  count: number;
  tp: number;
  be: number;
  sl: number;
  winrate: number;
  avgDuration: number | null;
  bestDay: DayPoint | null;
  worstDay: DayPoint | null;
  days: DayPoint[];
  todayCount: number;
  todayPnl: number;
  todaySl: number;
}

export function computeStats(trades: Trade[]): Stats {
  const groups = groupTrades(trades);
  const byDay = new Map<string, DayPoint>();
  let tp = 0, be = 0, sl = 0, total = 0, durSum = 0, durN = 0, todaySl = 0;
  const vandaag = todayStr();
  for (const g of groups) {
    const o: Outcome = g.outcome;
    if (o === "TP") tp++; else if (o === "BE") be++; else sl++;
    if (g.date === vandaag && o === "SL") todaySl++;
    total += g.pnl;
    if (g.master.duration_seconds != null) { durSum += g.master.duration_seconds; durN++; }
    const p = byDay.get(g.date) ?? { date: g.date, pnl: 0, cumulative: 0, count: 0 };
    p.pnl += g.pnl; p.count++;
    byDay.set(g.date, p);
  }
  const days = [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  let run = 0;
  for (const d of days) { run += d.pnl; d.cumulative = run; }
  const best = days.reduce<DayPoint | null>((m, d) => (!m || d.pnl > m.pnl ? d : m), null);
  const worst = days.reduce<DayPoint | null>((m, d) => (!m || d.pnl < m.pnl ? d : m), null);
  const today = byDay.get(vandaag);
  const n = tp + be + sl;
  return {
    total, count: n, tp, be, sl,
    winrate: n ? tp / n : 0,
    avgDuration: durN ? Math.round(durSum / durN) : null,
    bestDay: best && best.pnl > 0 ? best : null,
    worstDay: worst && worst.pnl < 0 ? worst : null,
    days, todayCount: today?.count ?? 0, todayPnl: today?.pnl ?? 0, todaySl,
  };
}

export function tradesToCsv(trades: Trade[]): string {
  const head = ["datum", "uitkomst", "resultaat", "instrument", "richting", "contracten", "entry_prijs", "exit_prijs", "entry_tijd", "exit_tijd", "duur_sec", "account", "bron", "notitie"];
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows = trades.map((t) => [
    t.trade_date, outcomeOf(t), (t.pnl_cents / 100).toFixed(2), t.instrument, t.direction, t.contracts,
    t.entry_price, t.exit_price, t.entry_time, t.exit_time, t.duration_seconds, t.account, t.source, t.note,
  ].map(esc).join(","));
  return [head.join(","), ...rows].join("\n");
}
