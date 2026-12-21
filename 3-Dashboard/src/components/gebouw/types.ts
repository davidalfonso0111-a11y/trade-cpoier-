import type { Outcome, Trade } from "@/lib/types";
export interface KamerTrade extends Trade { groep: string; uitkomst: Outcome }
export interface Verdieping { naam: string; pnl: number; tp: number; be: number; sl: number; trades: KamerTrade[] }   // nieuwste trade eerst
export const UITKOMST: Record<Outcome, string> = { TP: "#34d17c", BE: "#a3b5c9", SL: "#f87171" };
