export type Outcome = "TP" | "BE" | "SL";

export interface Trade {
  id: string;
  trade_date: string; // YYYY-MM-DD
  pnl_cents: number;
  note: string | null;
  breakeven: boolean;
  source: "manual" | "auto";
  account: string | null;
  instrument: string | null;
  direction: "long" | "short" | null;
  contracts: number | null;
  entry_time: string | null;
  exit_time: string | null;
  duration_seconds: number | null;
  entry_price: number | null;
  exit_price: number | null;
  created_at: string;
}

export interface TradeImage {
  id: string;
  trade_id: string;
  image_path: string;
  position: number;
}

export type Period = "dag" | "week" | "maand" | "alles";

export function outcomeOf(t: Pick<Trade, "pnl_cents" | "breakeven">): Outcome {
  if (t.pnl_cents === 0 || t.breakeven) return "BE";
  return t.pnl_cents > 0 ? "TP" : "SL";
}

export interface LivePos {
  id: string;
  account: string;
  instrument: string;
  direction: "long" | "short";
  contracts: number;
  entry_price: number | null;
  unrealized_cents: number;
  opened_at: string;
  updated_at: string;
}

export interface CoachMsg {
  id: string;
  role: "assistant" | "user";
  kind: "trade" | "live" | "chat";
  body: string;
  created_at: string;
  trade_id?: string | null;
}

export interface TradeGroup {
  key: string;
  rows: Trade[];
  master: Trade;
  pnl: number;          // som van alle accounts (cent)
  outcome: Outcome;     // uitkomst van het hoofdaccount
  date: string;
  time: string;         // ISO, voor sorteren
}
