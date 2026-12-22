"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { DEMO, getSupabase } from "./supabase";
import { demoLive, demoRng, demoTrades, maakDemoGroep } from "./demo";
import type { LivePos, Trade } from "./types";
import { todayStr } from "./format";

export type Verbinding = "laden" | "live" | "offline" | "demo";

interface Opties {
  actief: boolean;                                  // pas laden als je bent ingelogd (of in demo)
  onNieuw?: (t: Trade) => void;                     // een trade is net binnengekomen
  onLive?: (p: LivePos | null, vorige: LivePos | null) => void;
}

export function useTrades({ actief, onNieuw, onLive }: Opties) {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [live, setLive] = useState<LivePos[]>([]);
  const [status, setStatus] = useState<Verbinding>(DEMO ? "demo" : "laden");
  const [fout, setFout] = useState<string | null>(null);
  const [geladen, setGeladen] = useState(DEMO);
  const [bezig, setBezig] = useState(false);
  const eerste = useRef(true);
  const cbNieuw = useRef(onNieuw);
  const cbLive = useRef(onLive);
  const liveRef = useRef<LivePos[]>([]);
  useEffect(() => { cbNieuw.current = onNieuw; cbLive.current = onLive; });
  useEffect(() => { liveRef.current = live; }, [live]);

  const laad = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBezig(true);
    const { data, error } = await sb.from("trades").select("*")
      .order("trade_date", { ascending: false }).order("created_at", { ascending: false }).limit(3000);
    setBezig(false);
    if (error) { setFout("Trades laden mislukt: " + error.message); setGeladen(true); return; }
    setFout(null);
    setTrades((data ?? []) as Trade[]);
    const l = await sb.from("live_positions").select("*");
    if (!l.error) setLive((l.data ?? []) as LivePos[]);
    setGeladen(true);
  }, []);

  // ----- echte database + live updates -----
  useEffect(() => {
    if (DEMO || !actief) return;
    const sb = getSupabase()!;
    let kanaal: RealtimeChannel | null = null;
    let weg = false;
    laad().then(() => { eerste.current = false; });

    kanaal = sb.channel("goudboek-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "trades" }, (p) => {
        if (p.eventType === "DELETE") {
          const id = (p.old as { id?: string }).id;
          if (id) setTrades((x) => x.filter((t) => t.id !== id));
        } else {
          const t = p.new as Trade;
          setTrades((x) => {
            const i = x.findIndex((y) => y.id === t.id);
            if (i >= 0) { const c = x.slice(); c[i] = t; return c; }
            return [t, ...x];
          });
          if (p.eventType === "INSERT" && !eerste.current) cbNieuw.current?.(t);
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "live_positions" }, (p) => {
        const vorige = liveRef.current[0] ?? null;
        if (p.eventType === "DELETE") {
          const id = (p.old as { id?: string }).id;
          setLive((x) => x.filter((l) => l.id !== id));
          cbLive.current?.(null, vorige);
        } else {
          const l = p.new as LivePos;
          setLive((x) => { const i = x.findIndex((y) => y.id === l.id); if (i >= 0) { const c = x.slice(); c[i] = l; return c; } return [...x, l]; });
          cbLive.current?.(l, vorige);
        }
      })
      .subscribe((s) => { if (!weg) setStatus(s === "SUBSCRIBED" ? "live" : s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED" ? "offline" : "laden"); });

    // vangnet: elke 20 seconden stil bijwerken, en meteen als je terugkomt of weer internet hebt.
    const stil = () => { if (document.visibilityState === "visible") laad(); };
    const poll = setInterval(stil, 20000);
    document.addEventListener("visibilitychange", stil);
    window.addEventListener("online", stil);
    return () => { weg = true; clearInterval(poll); document.removeEventListener("visibilitychange", stil); window.removeEventListener("online", stil); if (kanaal) sb.removeChannel(kanaal); };
  }, [actief, laad]);

  // ----- demo: een levend voorbeeld zonder database -----
  useEffect(() => {
    if (!DEMO) return;
    setTrades(demoTrades());
    eerste.current = false;
    const r = demoRng(Date.now() & 0xffff);
    let positie: LivePos | null = null;
    let tik = 0;
    const duurTik = 2000;
    const lus = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      tik++;
      if (!positie && tik % 12 === 3) {
        positie = demoLive(r);
        const p = positie;
        setLive([p]); cbLive.current?.(p, null);
        return;
      }
      if (positie) {
        const vorige = positie;
        const stap = (r() - 0.46) * 9000;                       // random walk in cent
        positie = { ...positie, unrealized_cents: Math.round(positie.unrealized_cents + stap), updated_at: new Date().toISOString() };
        const p = positie;
        setLive([p]); cbLive.current?.(p, vorige);
        if (tik % 12 === 0 || Math.abs(p.unrealized_cents) > 60000) {
          // trade sluit: de uitkomst volgt de lopende stand
          const uitkomst = p.unrealized_cents > 5000 ? "TP" : p.unrealized_cents < -5000 ? "SL" : "BE";
          const groep = maakDemoGroep(new Date(), r, new Date().getHours(), new Date().getMinutes(), uitkomst);
          setLive([]); cbLive.current?.(null, p);
          positie = null;
          groep.forEach((t, i) => setTimeout(() => { setTrades((x) => [t, ...x]); if (i === 0) cbNieuw.current?.(t); }, i * 220));
        }
      }
    }, duurTik);
    return () => clearInterval(lus);
  }, []);

  const voegToe = useCallback(async (v: { trade_date: string; pnl_cents: number; breakeven: boolean; note: string | null }) => {
    if (DEMO) {
      const t: Trade = { id: "demo-m-" + Date.now(), ...v, source: "manual", account: null, instrument: null, direction: null, contracts: null,
        entry_time: null, exit_time: null, duration_seconds: null, entry_price: null, exit_price: null, created_at: new Date().toISOString() };
      setTrades((x) => [t, ...x]);
      return null;
    }
    const { error } = await getSupabase()!.from("trades").insert({ ...v, source: "manual" });
    return error ? error.message : null;
  }, []);

  const zetNotitie = useCallback(async (id: string, note: string) => {
    setTrades((x) => x.map((t) => (t.id === id ? { ...t, note } : t)));
    if (DEMO) return null;
    const { error } = await getSupabase()!.from("trades").update({ note }).eq("id", id);
    return error ? error.message : null;
  }, []);

  const verwijder = useCallback(async (id: string) => {
    if (DEMO) { setTrades((x) => x.filter((t) => t.id !== id)); return null; }
    const { error } = await getSupabase()!.from("trades").delete().eq("id", id);
    if (!error) setTrades((x) => x.filter((t) => t.id !== id));
    return error ? error.message : null;
  }, []);

  return { trades, live, status, geladen, bezig, fout, voegToe, zetNotitie, verwijder, ververs: laad, vandaag: todayStr() };
}
