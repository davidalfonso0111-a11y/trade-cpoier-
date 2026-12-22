"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { DEMO, getSupabase } from "./supabase";
import { DEMO_ACCOUNTS, demoRng } from "./demo";

export interface SyncerVolger {
  naam: string;
  aan: boolean;
  modus: "vast" | "factor";
  waarde: number;
  instrumenten: string[];   // leeg = alles
  max: number;
}

export interface SyncerConfig {
  master: string;
  testmodus: boolean;
  afronden: "dichtbij" | "omlaag" | "omhoog";
  volgers: SyncerVolger[];
}

// Stand per account, zoals de copier die meldt (bedragen in cent).
export interface SyncerRek { n: string; r: number; u: number; p: number; }

export interface SyncerStatus {
  v?: number;
  test?: boolean;
  master?: string;
  master_ok?: boolean;
  volgers?: number;
  meldingen?: number;
  laatste?: string;
  rek?: SyncerRek[];
}

// Veilige beginstand: testmodus aan, niets aan.
export const LEGE_CONFIG: SyncerConfig = { master: "", testmodus: true, afronden: "dichtbij", volgers: [] };

export function schoneConfig(x: unknown): SyncerConfig {
  const c = (x ?? {}) as Partial<SyncerConfig>;
  const volgers = Array.isArray(c.volgers) ? c.volgers : [];
  return {
    master: typeof c.master === "string" ? c.master : "",
    testmodus: c.testmodus === false ? false : true,
    afronden: c.afronden === "omlaag" || c.afronden === "omhoog" ? c.afronden : "dichtbij",
    volgers: volgers.filter((v) => v && typeof v.naam === "string" && v.naam).map((v) => ({
      naam: String(v.naam),
      aan: v.aan === false ? false : true,
      modus: v.modus === "vast" ? "vast" : "factor",
      waarde: Number.isFinite(Number(v.waarde)) ? Number(v.waarde) : 1,
      instrumenten: Array.isArray(v.instrumenten) ? v.instrumenten.map(String) : [],
      max: Number.isFinite(Number(v.max)) ? Number(v.max) : 10,
    })),
  };
}

interface Rij { config: unknown; geheim: string; status: SyncerStatus | null; laatst_gezien: string | null; }

// Een copier telt als online als hij het laatste minuutje nog iets van zich liet horen.
export const ONLINE_BINNEN_MS = 45000;

export function useSyncer(uid: string, actief: boolean) {
  const [config, setConfig] = useState<SyncerConfig>(LEGE_CONFIG);
  const [geheim, setGeheim] = useState("");
  const [status, setStatus] = useState<SyncerStatus>({});
  const [gezien, setGezien] = useState<string | null>(null);
  const [heeftRij, setHeeftRij] = useState(false);
  const [geladen, setGeladen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [nu, setNu] = useState(() => Date.now());
  const heeftRijRef = useRef(false);
  useEffect(() => { heeftRijRef.current = heeftRij; }, [heeftRij]);

  const pas = useCallback((r: Rij) => {
    setConfig(schoneConfig(r.config)); setGeheim(r.geheim); setStatus(r.status ?? {}); setGezien(r.laatst_gezien); setHeeftRij(true);
  }, []);

  const laad = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data, error } = await sb.from("syncer_config").select("config, geheim, status, laatst_gezien").maybeSingle();
    if (error) { setFout("Syncer laden mislukt: " + error.message); setGeladen(true); return; }
    setFout(null);
    if (data) pas(data as Rij);
    setGeladen(true);
  }, [pas]);

  // ----- echte database: laden, live volgen, en elke 20 seconden verversen als vangnet -----
  useEffect(() => {
    if (DEMO || !actief) return;
    const sb = getSupabase()!;
    let kanaal: RealtimeChannel | null = null;
    laad();
    kanaal = sb.channel("syncer-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "syncer_config" }, (p) => {
        if (p.eventType === "DELETE") return;
        pas(p.new as Rij);
      })
      .subscribe();
    const poll = setInterval(() => { if (document.visibilityState === "visible") laad(); }, 20000);
    const klok = setInterval(() => setNu(Date.now()), 5000);
    return () => { clearInterval(poll); clearInterval(klok); if (kanaal) sb.removeChannel(kanaal); };
  }, [actief, laad, pas]);

  // ----- demo: een voorbeeld-copier die meebeweegt; het laatste account is met opzet niet gekoppeld -----
  useEffect(() => {
    if (!DEMO) return;
    setGeheim("DEMO-GEHEIM-KOMT-NA-HET-KOPPELEN-VAN-JE-DATABASE");
    setConfig({
      master: DEMO_ACCOUNTS[0].naam, testmodus: true, afronden: "dichtbij",
      volgers: DEMO_ACCOUNTS.slice(1).map((a) => ({ naam: a.naam, aan: true, modus: "factor" as const, waarde: a.maat, instrumenten: [], max: 10 })),
    });
    setHeeftRij(true); setGeladen(true);
    const r = demoRng(Date.now() & 0xfff);
    const stand = DEMO_ACCOUNTS.map((a) => ({ n: a.naam, r: Math.round((r() * 700 - 200) * a.maat) * 100, u: 0, p: 0, maat: a.maat }));
    let open = false; let ticks = 0;
    const lus = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      ticks++;
      if (!open && ticks % 10 === 4) open = true;
      if (open && ticks % 10 === 0) { open = false; stand.forEach((x) => { x.r += x.u; x.u = 0; x.p = 0; }); }
      if (open) stand.forEach((x) => { x.u = Math.round(x.u + (r() - 0.46) * 5000 * x.maat); x.p = Math.max(1, Math.round(2 * x.maat)); });
      setStatus({ v: 1, test: true, master: DEMO_ACCOUNTS[0].naam, master_ok: true, volgers: DEMO_ACCOUNTS.length - 1, meldingen: 0, laatste: "", rek: stand.slice(0, -1).map((x) => ({ n: x.n, r: x.r, u: x.u, p: x.p })) });
      setGezien(new Date().toISOString());
      setNu(Date.now());
    }, 2000);
    return () => clearInterval(lus);
  }, []);

  const bewaar = useCallback(async (nieuw: SyncerConfig): Promise<string | null> => {
    const schoon = schoneConfig(nieuw);
    if (DEMO) { setConfig(schoon); return null; }
    const sb = getSupabase()!;
    let fout2: string | null = null;
    if (heeftRijRef.current) {
      const { error } = await sb.from("syncer_config").update({ config: schoon }).eq("user_id", uid);
      fout2 = error ? error.message : null;
    } else {
      const { error } = await sb.from("syncer_config").insert({ config: schoon });
      fout2 = error ? error.message : null;
    }
    if (fout2) return fout2;
    setConfig(schoon);
    await laad();
    return null;
  }, [uid, laad]);

  const online = gezien != null && nu - Date.parse(gezien) < ONLINE_BINNEN_MS;
  const sindsMs = gezien ? Math.max(0, nu - Date.parse(gezien)) : null;
  return { config, geheim, status, gezien, sindsMs, online, geladen, heeftRij, fout, bewaar };
}
