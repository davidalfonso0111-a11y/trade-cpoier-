"use client";
import { useMemo } from "react";
import { kortAccount, todayStr } from "@/lib/format";
import type { LivePos, Trade } from "@/lib/types";
import type { SyncerStatus } from "@/lib/syncer";
import { Geld } from "./ui/Geld";

interface Rij { naam: string; r: number; u: number; p: number; hoofd: boolean; }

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
    <div className="sectie">
      <div className="sync-kaarten">
        {sorteer.map((x) => (
          <article className={"glass sync-kaart" + (x.hoofd ? " hoofdacc" : "")} key={x.naam}>
            <header><div><strong title={x.naam}>{kortAccount(x.naam)}</strong><small>{x.hoofd ? "Hoofdaccount" : "Volger"}</small></div>
              {x.p > 0 ? <span className="sync-open">{x.p} open</span> : null}</header>
            <Geld cent={x.r + x.u} verberg={verberg} className="groot" />
            <dl><div><dt>Open nu</dt><dd><Geld cent={x.u} verberg={verberg} /></dd></div><div><dt>Gesloten</dt><dd><Geld cent={x.r} verberg={verberg} /></dd></div></dl>
          </article>
        ))}
      </div>
      {sorteer.length > 1 ? (
        <div className="glass cijfers" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <div><span>Samen</span><strong><Geld cent={totR + totU} verberg={verberg} /></strong></div>
          <div><span>Open nu{totP > 0 ? `, ${totP} contracten` : ""}</span><strong><Geld cent={totU} verberg={verberg} /></strong></div>
          <div><span>Gesloten</span><strong><Geld cent={totR} verberg={verberg} /></strong></div>
        </div>
      ) : null}
      <p className="zacht klein-tekst">{bron === "copier" ? "Live van de copier op je VPS." : "Berekend uit je trades van vandaag en je lopende posities."}</p>
    </div>
  );
}
