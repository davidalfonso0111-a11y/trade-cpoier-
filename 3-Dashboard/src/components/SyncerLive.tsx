"use client";
import { useMemo } from "react";
import { kortAccount, todayStr } from "@/lib/format";
import type { LivePos, Trade } from "@/lib/types";
import type { SyncerConfig, SyncerStatus } from "@/lib/syncer";
import { Staven, Vonk } from "./Diagrammen";
import { Hartslag, type Puls } from "./Hartslag";
import { Geld } from "./ui/Geld";

interface Rij { naam: string; r: number; u: number; p: number; hoofd: boolean; stand: Puls; }

export function SyncerLive({ trades, live, status, online, config, accounts, verberg }: {
  trades: Trade[]; live: LivePos[]; status: SyncerStatus; online: boolean; config: SyncerConfig; accounts: string[]; verberg: boolean;
}) {
  const vandaag = todayStr();
  const { rijen, bron } = useMemo(() => {
    // stand per account: van de copier als die draait, anders uit de trades van vandaag en de lopende posities
    const gemeld = new Map((online ? status.rek ?? [] : []).map((x) => [x.n, x]));
    const master = status.master || config.master;
    // alleen accounts die ertoe doen: in de instellingen, bij de copier, of met een trade in de laatste twee weken
    const grens = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10);
    const recent = new Set(trades.filter((t) => t.trade_date >= grens && t.account).map((t) => t.account!));
    const telt = (n: string) => n === master || gemeld.has(n) || recent.has(n) || config.volgers.some((v) => v.naam === n) || live.some((l) => l.account === n);
    const lijst = [...new Set([...accounts, ...gemeld.keys()])].filter((n) => n && telt(n)).map((naam): Rij => {
      const g = gemeld.get(naam), volger = config.volgers.find((v) => v.naam === naam), hoofd = naam === master;
      let r = 0, u = 0, p = 0;
      if (g) { r = g.r; u = g.u; p = g.p; }
      else { for (const t of trades) if (t.trade_date === vandaag && (t.account ?? "Handmatig") === naam) r += t.pnl_cents; for (const l of live) if (l.account === naam) { u += l.unrealized_cents; p += l.contracts; } }
      const stand: Puls = !g ? "vlak" : !hoofd && volger && !volger.aan ? "uit" : p > 0 ? "snel" : "klopt";
      return { naam, r, u, p, hoofd, stand };
    });
    return { bron: gemeld.size ? "copier" as const : "trades" as const, rijen: lijst };
  }, [trades, live, status, online, config, accounts, vandaag]);

  // verloop van vandaag per account: gesloten trades, met de lopende stand als laatste punt
  const lijnen = useMemo(() => {
    const m = new Map<string, number[]>();
    for (const t of [...trades].filter((x) => x.trade_date === vandaag).sort((a, b) => ((a.exit_time ?? a.created_at) < (b.exit_time ?? b.created_at) ? -1 : 1))) { const n = t.account ?? "Handmatig", l = m.get(n) ?? [0]; l.push(l[l.length - 1] + t.pnl_cents); m.set(n, l); }
    return m;
  }, [trades, vandaag]);

  if (!rijen.length) return <p className="leeg">Nog geen accounts. Zodra de copier draait of er een trade is, verschijnen ze hier.</p>;
  const TEKST: Record<Puls, string> = { klopt: "Gekoppeld", snel: "Gekoppeld, trade loopt", uit: "Gekoppeld, kopiëren staat uit", vlak: "Niet gekoppeld" };
  const orde: Record<Puls, number> = { snel: 0, klopt: 0, uit: 1, vlak: 2 };
  const sorteer = [...rijen].sort((a, b) => (a.hoofd !== b.hoofd ? (a.hoofd ? -1 : 1) : orde[a.stand] - orde[b.stand] || a.naam.localeCompare(b.naam)));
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
            <div className={"hart stand-" + x.stand}><Hartslag stand={x.stand} naam={x.naam} /><span>{TEKST[x.stand]}</span></div>
            <Geld cent={x.r + x.u} verberg={verberg} className="groot" />
            <Vonk punten={[...(lijnen.get(x.naam) ?? [0]), x.r + x.u]} />
            <dl><div><dt>Open nu</dt><dd><Geld cent={x.u} verberg={verberg} /></dd></div><div><dt>Gesloten</dt><dd><Geld cent={x.r} verberg={verberg} /></dd></div></dl>
          </article>
        ))}
      </div>
      {sorteer.length > 1 ? (
        <div className="glass cijfers drie">
          <div><span>Samen</span><strong><Geld cent={totR + totU} verberg={verberg} /></strong></div>
          <div><span>Open nu{totP > 0 ? `, ${totP} contracten` : ""}</span><strong><Geld cent={totU} verberg={verberg} /></strong></div>
          <div><span>Gesloten</span><strong><Geld cent={totR} verberg={verberg} /></strong></div>
        </div>
      ) : null}
      <section className="glass paneel"><div className="paneel-kop"><h2>Verdeling per account</h2><span className="zacht">Open en gesloten samen</span></div>
        <Staven verberg={verberg} leeg="Vandaag nog geen resultaat per account." data={sorteer.map((x) => ({ naam: kortAccount(x.naam), cent: x.r + x.u, aantal: x.r || x.u || x.p ? Math.max(1, (lijnen.get(x.naam)?.length ?? 2) - 1) : 0 }))} /></section>
      <p className="zacht klein-tekst">{bron === "copier" ? "Live van de copier op je VPS." : "Berekend uit je trades van vandaag en je lopende posities."}</p>
    </div>
  );
}
