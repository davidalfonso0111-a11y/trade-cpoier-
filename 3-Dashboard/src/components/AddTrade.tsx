"use client";
import { useEffect, useRef, useState } from "react";
import { todayStr } from "@/lib/format";
import { Btn } from "./ui/Btn";

export interface NieuweTrade { trade_date: string; pnl_cents: number; breakeven: boolean; note: string | null; }

export function AddTrade({ sluit, opslaan }: { sluit: () => void; opslaan: (t: NieuweTrade) => Promise<string | null> }) {
  const [datum, setDatum] = useState(todayStr());
  const [bedrag, setBedrag] = useState("");
  const [be, setBe] = useState(false);
  const [notitie, setNotitie] = useState("");
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const eerste = useRef<HTMLInputElement>(null);
  useEffect(() => { eerste.current?.focus(); }, []);

  async function bewaar(e: React.FormEvent) {
    e.preventDefault();
    const n = parseFloat(bedrag.replace(",", "."));
    if (!isFinite(n)) { setFout("Vul het resultaat in, bijvoorbeeld 250 of -120."); return; }
    const cent = Math.round(n * 100);
    if (be && cent === 0) { setBe(false); }
    setBezig(true); setFout(null);
    const f = await opslaan({ trade_date: datum, pnl_cents: cent, breakeven: be && cent !== 0, note: notitie.trim() ? notitie.trim().slice(0, 1000) : null });
    setBezig(false);
    if (f) setFout(f); else sluit();
  }

  return (
    <div className="modal-achter" onClick={sluit}>
      <form className="glass modal klein" onClick={(e) => e.stopPropagation()} onSubmit={bewaar} role="dialog" aria-modal="true" aria-label="Trade toevoegen">
        <div className="modal-kop"><h2>Trade toevoegen</h2><button type="button" className="modal-sluit" onClick={sluit} aria-label="Sluiten">×</button></div>
        <label className="veld"><span>Datum</span><input type="date" required value={datum} max={todayStr()} onChange={(e) => setDatum(e.target.value)} /></label>
        <label className="veld"><span>Resultaat</span>
          <input ref={eerste} inputMode="decimal" placeholder="Bijvoorbeeld 250 of -120" value={bedrag} onChange={(e) => setBedrag(e.target.value)} />
        </label>
        <div className="seg" role="group" aria-label="Uitkomst">
          <button type="button" className={"seg-knop" + (!be ? " aan" : "")} onClick={() => setBe(false)}>TP of SL</button>
          <button type="button" className={"seg-knop" + (be ? " aan" : "")} onClick={() => setBe(true)}>Break-even</button>
        </div>
        <label className="veld"><span>Notitie</span><textarea rows={3} maxLength={1000} value={notitie} onChange={(e) => setNotitie(e.target.value)} placeholder="Waarom nam je deze trade?" /></label>
        {fout ? <p className="melding melding-fout" role="alert">{fout}</p> : null}
        <div className="rij-knoppen">
          <Btn onClick={sluit}>Annuleren</Btn>
          <Btn soort="hoofd" type="submit" disabled={bezig}>{bezig ? "Opslaan..." : "Trade opslaan"}</Btn>
        </div>
      </form>
    </div>
  );
}
