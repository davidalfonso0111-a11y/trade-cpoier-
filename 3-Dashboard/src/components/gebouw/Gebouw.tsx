"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDateLong, fmtTime, kortAccount } from "@/lib/format";
import { Gloed } from "../three/Gloed";
import { SceneShell } from "../three/SceneShell";
import { Btn } from "../ui/Btn";
import { Geld } from "../ui/Geld";
import { Binnen } from "./Binnen";
import { voorladen } from "./echt";
import { Buiten, indeling } from "./Buiten";
import type { Verdieping } from "./types";

const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Gebouw({ verdiepingen, verberg, onKies, onBinnen, compact = false, start = null, geblokkeerd = false }: {
  verdiepingen: Verdieping[]; verberg: boolean; onKies: (groep: string) => void;
  onBinnen?: (naam: string) => void;      // in het overzicht: ga naar de gebouwpagina en stap daar binnen
  compact?: boolean; start?: string | null; geblokkeerd?: boolean;
}) {
  const [sel, setSel] = useState(-1);                       // waar de camera buiten naartoe vliegt
  const [binnen, setBinnen] = useState<string | null>(null);
  const [dicht, setDicht] = useState(false);
  const [bordje, setBordje] = useState<{ naam: string; nr: number } | null>(null);
  const [over, setOver] = useState(-1);
  const bordjes = useRef<HTMLDivElement>(null);
  const [geladen, setGeladen] = useState(false);
  const klaar = useRef<(() => void) | null>(null);
  const onKlaar = useCallback(() => { setGeladen(true); klaar.current?.(); klaar.current = null; }, []);
  const totKlaar = () => Promise.race([new Promise<void>((r) => { klaar.current = r; }), wacht(15000)]);
  const [nu, setNu] = useState(-1);                         // -1 = ontvangst, daarna trade voor trade
  const bezig = useRef(false), leeft = useRef(true), hoek = useRef(0), slinger = useRef(0);
  const sleep = useRef<{ x: number; id: number; dx: number } | null>(null);
  useEffect(() => { leeft.current = true; return () => { leeft.current = false; }; }, []);

  const kamer = binnen ? verdiepingen.find((v) => v.naam === binnen) ?? null : null;
  const aantal = kamer?.trades.length ?? 0;

  const naarBinnen = useCallback(async (i: number) => {
    const v = verdiepingen[i];
    if (!v || bezig.current) return;
    if (onBinnen) { onBinnen(v.naam); return; }
    bezig.current = true;
    const nr = indeling(verdiepingen.length).eerste + i;
    const stil = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setSel(nr);
    if (!stil) await wacht(1500);
    if (!leeft.current) return;
    setBordje({ naam: v.naam, nr }); setDicht(true);
    await wacht(stil ? 0 : 680); if (!leeft.current) return;
    const kamerKlaar = totKlaar(); setNu(-1); setBinnen(v.naam);
    await kamerKlaar; await wacht(stil ? 0 : 500); if (!leeft.current) return;   // de deuren gaan pas open als de kamer er staat
    setDicht(false); setBordje(null); bezig.current = false;
  }, [verdiepingen, onBinnen]);

  const naarBuiten = useCallback(async () => {
    if (bezig.current) return;
    bezig.current = true; setDicht(true);
    await wacht(680); if (!leeft.current) return;
    const torenKlaar = totKlaar(); setBinnen(null); setSel(-1);
    await torenKlaar; await wacht(350); if (!leeft.current) return;
    setDicht(false); bezig.current = false;
  }, []);

  // binnenkant alvast ophalen, zodat de deuren meteen open kunnen
  useEffect(() => { if (geladen && !compact) voorladen(); }, [geladen, compact]);

  // vanuit het overzicht op een account getikt: meteen naar die verdieping vliegen
  const gestart = useRef(false);
  useEffect(() => {
    if (!start || gestart.current || !geladen) return;
    const i = verdiepingen.findIndex((v) => v.naam === start);
    if (i < 0) return;
    const t = setTimeout(() => { gestart.current = true; naarBinnen(i); }, 700);
    return () => clearTimeout(t);
  }, [start, verdiepingen, naarBinnen, geladen]);

  const stap = useCallback((d: number) => setNu((n) => Math.max(-1, Math.min(aantal - 1, n + d))), [aantal]);
  // komt er live een trade bij, dan blijf je bij de trade staan waar je naar kijkt
  const bij = useRef<{ id: string; nu: number } | null>(null);
  useEffect(() => {
    const lijst = kamer?.trades ?? [], w = bij.current;
    if (w && w.nu === nu && nu >= 0 && lijst[nu]?.id !== w.id) {
      const i = lijst.findIndex((x) => x.id === w.id);
      if (i >= 0) { bij.current = { id: w.id, nu: i }; setNu(i); return; }
    }
    if (nu > lijst.length - 1) { setNu(lijst.length - 1); return; }
    bij.current = nu >= 0 && lijst[nu] ? { id: lijst[nu].id, nu } : null;
  }, [kamer, nu]);
  useEffect(() => {
    if (!kamer || geblokkeerd) return;
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); stap(1); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); stap(-1); }
      else if (e.key === "Escape") naarBuiten();
    };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  }, [kamer, geblokkeerd, stap, naarBuiten]);

  const slepen = {
    onPointerDown: (e: React.PointerEvent) => { sleep.current = { x: e.clientX, id: e.pointerId, dx: 0 }; },
    onPointerMove: (e: React.PointerEvent) => {
      const s = sleep.current; if (!s || s.id !== e.pointerId) return;
      const d = e.clientX - s.x; s.x = e.clientX; s.dx += d;
      if (kamer) slinger.current -= d * 0.008; else hoek.current -= d * 0.0065;
    },
    onPointerUp: () => { const s = sleep.current; sleep.current = null; if (kamer && s && Math.abs(s.dx) > 70) stap(s.dx < 0 ? 1 : -1); },
    onPointerCancel: () => { sleep.current = null; }, onPointerLeave: () => { sleep.current = null; },
  };
  const t = kamer && nu >= 0 ? kamer.trades[nu] : null;

  return (
    <div className="gebouw" {...slepen}>
      <SceneShell className="scene" camera={{ position: [15, 3, 21], fov: compact ? 36 : 42 }} ariaLabel={kamer ? `Verdieping van ${kamer.naam} met ${aantal} trades` : "Glazen toren, elk account is een verdieping"}>
        <color attach="background" args={["#050b15"]} />
        {kamer
          ? <Binnen key={kamer.naam} verdieping={kamer} verberg={verberg} nu={nu} onNaar={setNu} onKies={onKies} slinger={slinger} onKlaar={onKlaar} />
          : <Buiten verdiepingen={verdiepingen} sel={sel} onPick={naarBinnen} compact={compact} hoek={hoek} over={over} setOver={setOver} bordjes={bordjes} onKlaar={onKlaar} />}
        <Gloed />
      </SceneShell>

      <div className={"gebouw-laden" + (geladen ? " klaar" : "")} aria-hidden="true"><span /></div>

      {!kamer ? (
        <div className={"bordjes" + (sel >= 0 ? " weg" : "")} ref={bordjes}>
          {verdiepingen.map((v, i) => { const nr = indeling(verdiepingen.length).eerste + i; return (
            <button key={v.naam} className="bordje" title={v.naam} onClick={() => naarBinnen(i)} onPointerEnter={() => setOver(nr)} onPointerLeave={() => setOver(-1)}>
              <span className={"verdieping-label" + (over === nr ? " over" : "")}>{kortAccount(v.naam)}<Geld cent={v.pnl} verberg={verberg} /></span>
            </button>
          ); })}
        </div>
      ) : null}

      {!compact && !kamer && sel < 0 && !dicht ? <div className="gebouw-hint"><h2>Kies een verdieping</h2><p>Tik op een account om naar binnen te gaan. Sleep om rond het gebouw te draaien.</p></div> : null}

      {kamer && !dicht ? (
        <>
          <div className="binnen-kop">
            <Btn onClick={naarBuiten}>Verlaat verdieping</Btn>
            <div className="glass binnen-stand"><small title={kamer.naam}>{kortAccount(kamer.naam)}</small><strong><Geld cent={kamer.pnl} verberg={verberg} /></strong><small>{aantal} {aantal === 1 ? "trade" : "trades"}, TP {kamer.tp}, SL {kamer.sl}</small></div>
          </div>
          <div className="glass binnen-voet">
            <button className="rond" onClick={() => stap(-1)} disabled={nu < 0} aria-label="Vorige"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
            <div className="binnen-nu" aria-live="polite">
              {t ? <><strong>Trade {nu + 1} van {aantal}</strong><span>{fmtDateLong(t.trade_date)}, {fmtTime(t.exit_time).slice(0, 5)}</span></>
                : aantal ? <><strong>Ontvangst</strong><span>Loop verder langs je trades</span></> : <><strong>Nog leeg</strong><span>Geen trades in deze periode</span></>}
            </div>
            {t ? <Btn klein onClick={() => onKies(t.groep)}>Bekijk details</Btn> : null}
            <button className="rond" onClick={() => stap(1)} disabled={nu >= aantal - 1} aria-label="Volgende"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
          </div>
        </>
      ) : null}

      {!compact ? <><div className={"deuren" + (dicht ? " dicht" : "")} aria-hidden="true"><div /><div /></div>
        <div className={"deur-tekst" + (bordje ? " toon" : "")} role="status">{bordje ? <>{kortAccount(bordje.naam)}<span>Verdieping {bordje.nr}</span></> : null}</div></> : null}
    </div>
  );
}
