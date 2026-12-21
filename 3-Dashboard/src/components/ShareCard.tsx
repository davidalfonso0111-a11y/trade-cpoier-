"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { APP_NAME } from "@/lib/config";
import { fmtDateLong } from "@/lib/format";
import { kaartBlob, laadLetters, tekenKaart, type Formaat, type KaartRij, type Thema } from "@/lib/card";
import { outcomeOf, type Trade } from "@/lib/types";
import { Btn } from "./ui/Btn";
import { Toggle } from "./ui/Toggle";

const OPSLAG = "goudboek-kaart";

export function ShareCard({ datum, trades, sluit, meld }: { datum: string; trades: Trade[]; sluit: () => void; meld: (t: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dag = useMemo(() => trades.filter((t) => t.trade_date === datum), [trades, datum]);

  // alle accounts van die dag, met hun eigen totaal
  const accounts = useMemo(() => {
    const m = new Map<string, KaartRij>();
    for (const t of dag) {
      const naam = t.account ?? "Handmatig";
      const r = m.get(naam) ?? { naam, pnl: 0, tp: 0, be: 0, sl: 0, trades: 0 };
      r.pnl += t.pnl_cents; r.trades++;
      const o = outcomeOf(t);
      if (o === "TP") r.tp++; else if (o === "BE") r.be++; else r.sl++;
      m.set(naam, r);
    }
    return [...m.values()].sort((a, b) => b.pnl - a.pnl);
  }, [dag]);

  const [gekozen, setGekozen] = useState<Set<string>>(() => new Set(accounts.map((a) => a.naam)));
  const [bedragen, setBedragen] = useState(true);
  const [namen, setNamen] = useState(true);
  const [aantal, setAantal] = useState(true);
  const [tellers, setTellers] = useState(true);
  const [handle, setHandle] = useState("");
  const [formaat, setFormaat] = useState<Formaat>("post");
  const [thema, setThema] = useState<Thema>("dalfon");
  const [klaar, setKlaar] = useState(false);

  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem(OPSLAG) || "{}");
      if (typeof o.handle === "string") setHandle(o.handle);
      if (o.formaat) setFormaat(o.formaat);
      if (o.thema === "dalfon" || o.thema === "ijs") setThema(o.thema);
      if (typeof o.bedragen === "boolean") setBedragen(o.bedragen);
      if (typeof o.namen === "boolean") setNamen(o.namen);
    } catch { /* eerste keer */ }
    laadLetters().then(() => setKlaar(true));
  }, []);
  useEffect(() => {
    try { localStorage.setItem(OPSLAG, JSON.stringify({ handle, formaat, thema, bedragen, namen })); } catch { /* */ }
  }, [handle, formaat, thema, bedragen, namen]);

  const rijen = useMemo(() => accounts.filter((a) => gekozen.has(a.naam)), [accounts, gekozen]);

  useEffect(() => {
    if (!klaar || !canvas.current) return;
    tekenKaart(canvas.current, {
      appNaam: APP_NAME, datum, rijen, toonBedragen: bedragen, toonNamen: namen, toonAantalAccounts: aantal,
      toonTellers: tellers, handle, formaat, thema,
    });
  }, [klaar, rijen, bedragen, namen, aantal, tellers, handle, formaat, thema, datum]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") sluit(); };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [sluit]);

  const wissel = (naam: string) => setGekozen((s) => { const n = new Set(s); if (n.has(naam)) n.delete(naam); else n.add(naam); return n; });
  const bestand = `${APP_NAME.toLowerCase()}-${datum}.png`;

  async function download() {
    if (!canvas.current) return;
    const b = await kaartBlob(canvas.current);
    if (!b) return;
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u; a.download = bestand; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    meld("Kaartje opgeslagen");
  }
  async function deel() {
    if (!canvas.current) return;
    const b = await kaartBlob(canvas.current);
    if (!b) return;
    const f = new File([b], bestand, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [f] })) { await navigator.share({ files: [f], title: APP_NAME }); return; }
    } catch { return; /* delen geannuleerd */ }
    await download();
  }
  async function kopieer() {
    if (!canvas.current) return;
    const b = await kaartBlob(canvas.current);
    if (!b) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]);
      meld("Kaartje gekopieerd");
    } catch { meld("Kopiëren lukt hier niet. Gebruik Opslaan."); }
  }

  const kanDelen = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="modal-achter" onClick={sluit}>
      <div className="glass modal groot kaart-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Handelskaartje maken">
        <div className="modal-kop"><h2>Kaartje van {fmtDateLong(datum)}</h2><button className="modal-sluit" onClick={sluit} aria-label="Sluiten">×</button></div>
        <div className="kaart-indeling">
          <div className="kaart-voorbeeld"><canvas ref={canvas} className={"kaart-canvas f-" + formaat} aria-label="Voorbeeld van je kaartje" /></div>
          <div className="kaart-opties">
            <section>
              <h3>Accounts op het kaartje</h3>
              <div className="chips">
                {accounts.map((a) => (
                  <button key={a.naam} className={"chip" + (gekozen.has(a.naam) ? " aan" : "")} onClick={() => wissel(a.naam)} aria-pressed={gekozen.has(a.naam)}>
                    {a.naam}
                  </button>
                ))}
              </div>
              {rijen.length === 0 ? <p className="melding melding-fout">Kies minstens één account.</p> : null}
            </section>
            <section className="toggles">
              <Toggle label="Bedragen tonen" hint="Uit: alleen winst, verlies of break-even" aan={bedragen} onChange={setBedragen} />
              <Toggle label="Accountnamen tonen" hint="Uit: Account A, B, C" aan={namen} onChange={setNamen} />
              <Toggle label="Aantal accounts tonen" aan={aantal} onChange={setAantal} />
              <Toggle label="TP, BE en SL tonen" aan={tellers} onChange={setTellers} />
            </section>
            <section>
              <label className="veld"><span>Jouw naam op social media</span>
                <input value={handle} maxLength={32} placeholder="@jouwnaam" onChange={(e) => setHandle(e.target.value)} />
              </label>
              <div className="seg" role="group" aria-label="Formaat">
                {([["post", "Post"], ["story", "Story"], ["vierkant", "Vierkant"]] as const).map(([k, l]) => (
                  <button key={k} className={"seg-knop" + (formaat === k ? " aan" : "")} onClick={() => setFormaat(k)}>{l}</button>
                ))}
              </div>
              <div className="seg" role="group" aria-label="Kleur">
                {([["dalfon", "Nachtblauw"], ["ijs", "IJs"]] as const).map(([k, l]) => (
                  <button key={k} className={"seg-knop" + (thema === k ? " aan" : "")} onClick={() => setThema(k)}>{l}</button>
                ))}
              </div>
            </section>
            <div className="rij-knoppen sticky">
              <Btn onClick={kopieer} disabled={rijen.length === 0}>Kopiëren</Btn>
              <Btn onClick={download} disabled={rijen.length === 0}>Opslaan</Btn>
              {kanDelen ? <Btn soort="hoofd" onClick={deel} disabled={rijen.length === 0}>Delen</Btn> : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
