"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO, getSupabase } from "./supabase";
import { lokaleChat, lokaleLive, lokaleReactie, maakContext, vraagCoach } from "./coach";
import type { CoachMsg, LivePos, Trade, TradeGroup } from "./types";

const OPSLAG = "goudboek-coach";
const MAX = 80;

const nu = () => new Date().toISOString();
const nieuwId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

export function useCoach(token: string | null, actief: boolean) {
  const [berichten, setBerichten] = useState<CoachMsg[]>([]);
  const [bezig, setBezig] = useState(false);
  const aiPauze = useRef(0);          // geen AI proberen tot dit tijdstip (bijv. als er geen sleutel is)
  const laatsteLive = useRef(0);

  // geschiedenis laden
  useEffect(() => {
    if (!actief) return;
    if (DEMO) {
      try { setBerichten(JSON.parse(localStorage.getItem(OPSLAG) || "[]")); } catch { /* leeg */ }
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    sb.from("coach_messages").select("*").order("created_at", { ascending: false }).limit(MAX)
      .then(({ data }) => setBerichten(((data ?? []) as CoachMsg[]).reverse()));
  }, [actief]);

  useEffect(() => {
    if (DEMO) { try { localStorage.setItem(OPSLAG, JSON.stringify(berichten.slice(-MAX))); } catch { /* vol */ } }
  }, [berichten]);

  const voegToe = useCallback((m: Omit<CoachMsg, "id" | "created_at">) => {
    const bericht: CoachMsg = { id: nieuwId(), created_at: nu(), ...m };
    setBerichten((x) => [...x.slice(-(MAX - 1)), bericht]);
    if (!DEMO) {
      getSupabase()?.from("coach_messages").insert({ role: m.role, kind: m.kind, body: m.body, trade_id: m.trade_id ?? null }).then(() => undefined);
    }
    return bericht;
  }, []);

  const metAi = useCallback(async (soort: "trade" | "live", context: unknown): Promise<string | null> => {
    if (Date.now() < aiPauze.current) return null;
    const t = await vraagCoach(token, { soort, context });
    if (!t) aiPauze.current = Date.now() + 120000;
    return t;
  }, [token]);

  const reageerTrade = useCallback(async (g: TradeGroup, alle: Trade[], vandaag: string) => {
    setBezig(true);
    const tekst = (await metAi("trade", { ...maakContext(alle, vandaag, null), net_gesloten: { uitkomst: g.outcome, resultaat_usd: Math.round(g.pnl / 100) } }))
      ?? lokaleReactie(g, alle, vandaag);
    setBezig(false);
    voegToe({ role: "assistant", kind: "trade", body: tekst, trade_id: g.master.id });
  }, [metAi, voegToe]);

  const reageerLive = useCallback(async (p: LivePos, vorige: LivePos | null, alle: Trade[], vandaag: string) => {
    const lokaal = lokaleLive(p, vorige);
    if (!lokaal) return;
    const nuMs = Date.now();
    if (vorige && nuMs - laatsteLive.current < 45000) return;
    laatsteLive.current = nuMs;
    const tekst = (await metAi("live", maakContext(alle, vandaag, p))) ?? lokaal;
    voegToe({ role: "assistant", kind: "live", body: tekst });
  }, [metAi, voegToe]);

  const stuur = useCallback(async (vraag: string, alle: Trade[], live: LivePos | null, vandaag: string) => {
    const schoon = vraag.trim().slice(0, 1000);
    if (!schoon) return;
    const mijn = voegToe({ role: "user", kind: "chat", body: schoon });
    setBezig(true);
    const historie = [...berichten, mijn].slice(-12).map((m) => ({ role: m.role, content: m.body }));
    const t = Date.now() < aiPauze.current ? null : await vraagCoach(token, { soort: "chat", context: maakContext(alle, vandaag, live), berichten: historie });
    if (!t && Date.now() >= aiPauze.current) aiPauze.current = Date.now() + 120000;
    setBezig(false);
    voegToe({ role: "assistant", kind: "chat", body: t ?? lokaleChat(schoon, alle, vandaag) });
  }, [berichten, token, voegToe]);

  return { berichten, bezig, reageerTrade, reageerLive, stuur };
}
