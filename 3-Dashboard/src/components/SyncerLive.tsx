"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtSigned, todayStr } from "@/lib/format";
import type { LivePos, Trade } from "@/lib/types";
import type { SyncerStatus } from "@/lib/syncer";

interface Rij { naam: string; r: number; u: number; p: number; hoofd: boolean; }

// Eén bedrag dat zichtbaar oplicht als het stijgt of daalt.
function Bedrag({ cent, verberg, vet }: { cent: number; verberg: boolean; vet?: boolean }) {
  const vorige = useRef(cent);
  const [richting, setRichting] = useState<"" | "op" | "neer">("");
  const [teller, setTeller] = useState(0);
  useEffect(() => {
    if (cent === vorige.current) return;
    setRichting(cent > vorige.current ? "op" : "neer");
    setTeller((t) => t + 1);
    vorige.current = cent;
  }, [cent]);
  const kleur = cent > 0 ? "plus" : cent < 0 ? "min" : "nul";
  return <span key={teller} className={"syncer-bedrag " + kleur + (richting ? " flits-" + richting : "") + (vet ? " vet" : "")}>{fmtSigned(cent, verberg)}</span>;
}

export function SyncerLive({ trades, live, status, online, master, verberg }: {
  trades: Trade[]; live: LivePos[]; status: SyncerStatus; online: boolean; master: string; verberg: boolean;
}) {
  const { rijen, bron } = useMemo(() => {
    const van = status.rek ?? [];
    if (online && van.length) {
      return { bron: "copier" as const, rijen: van.map((x): Rij => ({ naam: x.n, r: x.r, u: x.u, p: x.p, hoofd: x.n === (status.master ?? master) })) };
    }
    // geen copier-cijfers: dan rekenen we zelf, met de trades van vandaag en de live posities
    const vandaag = todayStr();
    const m = new Map<string, Rij>();
    const geef = (naam: string) => { let x = m.get(naam); if (!x) { x = { naam, r: 0, u: 0, p: 0, hoofd: naam === master }; m.set(naam, x); } return x; };
    for (const t of trades) if (t.trade_date === vandaag) geef(t.account ?? "Handmatig").r += t.pnl_cents;
    for (const l of live) { const x = geef(l.account); x.u += l.unrealized_cents; x.p += l.contracts; }
    return { bron: "trades" as const, rijen: [...m.values()] };
  }, [trades, live, status, online, master]);

  if (!rijen.length) return <p className="leeg">Nog geen accounts met cijfers vandaag. Zodra de copier meldt of er een trade is, verschijnen ze hier live.</p>;

  const sorteer = [...rijen].sort((a, b) => (a.hoofd === b.hoofd ? a.naam.localeCompare(b.naam) : a.hoofd ? -1 : 1));
  const totR = sorteer.reduce((s, x) => s + x.r, 0);
  const totU = sorteer.reduce((s, x) => s + x.u, 0);
  const totP = sorteer.reduce((s, x) => s + x.p, 0);

  return (
    <div className="syncer-live">
      <div className="syncer-tabel" role="table" aria-label="Winst en verlies per account">
        <div className="syncer-rij syncer-live-rij syncer-hoofd" role="row"><span>Account</span><span>Open nu</span><span>Gerealiseerd</span><span>Totaal</span></div>
        {sorteer.map((x) => (
          <div className="syncer-rij syncer-live-rij" role="row" key={x.naam}>
            <span className="syncer-naam">{x.naam}{x.hoofd ? <span className="syncer-hoofdlabel">hoofd</span> : null}{x.p > 0 ? <span className="syncer-open">{x.p} open</span> : null}</span>
            <span><Bedrag cent={x.u} verberg={verberg} /></span>
            <span><Bedrag cent={x.r} verberg={verberg} /></span>
            <span><Bedrag cent={x.r + x.u} verberg={verberg} vet /></span>
          </div>
        ))}
        <div className="syncer-rij syncer-live-rij syncer-totaal" role="row">
          <span className="syncer-naam">Samen{totP > 0 ? <span className="syncer-open">{totP} open</span> : null}</span>
          <span><Bedrag cent={totU} verberg={verberg} /></span>
          <span><Bedrag cent={totR} verberg={verberg} /></span>
          <span><Bedrag cent={totR + totU} verberg={verberg} vet /></span>
        </div>
      </div>
      <p className="zacht klein-tekst">
        {bron === "copier"
          ? "Live van de copier op je VPS. Gerealiseerd is het resultaat sinds NinjaTrader de laatste keer is gereset."
          : "Uit je trades van vandaag en de lopende posities. Zodra de copier is gekoppeld, zie je hier zijn live cijfers per account."}
      </p>
    </div>
  );
}
