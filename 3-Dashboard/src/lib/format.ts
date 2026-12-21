import { CURRENCY, LOCALE } from "./config";

const money = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, currencyDisplay: "narrowSymbol", maximumFractionDigits: 2 });
const moneyRound = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 });

export function fmtMoney(cents: number, hide = false, round = false): string {
  if (hide) return "••••";
  return (round ? moneyRound : money).format(cents / 100);
}

export function fmtSigned(cents: number, hide = false, round = false): string {
  if (hide) return "••••";
  const s = fmtMoney(Math.abs(cents), false, round);
  return cents > 0 ? "+" + s : cents < 0 ? "−" + s : s;
}

export function fmtDuration(sec: number | null): string {
  if (sec == null) return "—";
  if (sec < 60) return sec + " sec";
  const m = Math.floor(sec / 60);
  if (m < 60) return m + " min";
  return Math.floor(m / 60) + " u " + (m % 60) + " min";
}

export function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function fmtDateLong(date: string): string {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long" });
}

export function fmtDateShort(date: string): string {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
}

export function todayStr(): string {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Lange accountnummers (FTDFYSLD50621470553) worden leesbaar: begin en eind.
export function kortAccount(naam: string): string {
  return naam.length > 15 ? naam.slice(0, 4) + "…" + naam.slice(-5) : naam;
}
