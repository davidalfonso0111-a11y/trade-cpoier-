"use client";
import { useMemo, useState } from "react";
import type { useSyncer } from "@/lib/syncer";
import { fmtDateShort, fmtTime, kortAccount, todayStr } from "@/lib/format";
import type { LivePos, Trade, TradeGroup } from "@/lib/types";
import { Toggle } from "./ui/Toggle";
import { SyncerInstellingen } from "./SyncerInstellingen";
import { SyncerLive } from "./SyncerLive";
import { Druppel } from "./ui/Vloei";
import { LaadRijen } from "./ui/Laden";

// Het syncer-paneel leest niets extra uit je database. Het kijkt naar je trades:
// komt dezelfde trade (zelfde instrument, richting en minuut) op meer accounts voor,
// dan is dat een kopie. De eerste is het hoofdaccount, de rest zijn volgers.

interface VolgerRij { naam: string; kopieen: number; vertragingMs: number; prijsVerschil: number; metPrijs: number; }
interface Kopie { key: string; titel: string; datum: string; tijd: string; master: Trade; volgers: { naam: string; vertragingMs: number }[]; ontbreekt: string[]; }

function ms(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const x = Date.parse(a), y = Date.parse(b);
  return Number.isFinite(x) && Number.isFinite(y) ? y - x : null;
}

function fmtVertraging(v: number): string {
  if (v < 1000) return "onder 1 sec";
  if (v < 60000) return (v / 1000).toFixed(1).replace(".", ",") + " sec";
  return Math.round(v / 60000) + " min";
}

function KopieOverzicht({ groepen, onKies }: { groepen: TradeGroup[]; onKies: (id: string) => void }) {
  const [alleenVandaag, setAlleenVandaag] = useState(false);

  const data = useMemo(() => {
    const vandaag = todayStr();
    const bron = groepen.filter((g) => (alleenVandaag ? g.date === vandaag : true) && g.master.source === "auto");
    const kopieGroepen = bron.filter((g) => g.rows.length > 1);

    // Hoofdaccount = het account dat het vaakst als eerste in een kopie staat.
    const telMaster = new Map<string, number>();
    for (const g of kopieGroepen) { const n = g.master.account ?? "Onbekend"; telMaster.set(n, (telMaster.get(n) ?? 0) + 1); }
    const masterNaam = [...telMaster.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    // Alle accounts die ooit als volger voorkomen.
    const volgerNamen = new Set<string>();
    for (const g of kopieGroepen) for (const r of g.rows) { const n = r.account ?? "Onbekend"; if (n !== masterNaam) volgerNamen.add(n); }

    const rijen = new Map<string, VolgerRij & { som: number; prijsSom: number }>();
    const kopieen: Kopie[] = [];
    let kopieTotaal = 0, gemist = 0;
    for (const g of kopieGroepen) {
      const m = g.rows.find((r) => (r.account ?? "Onbekend") === masterNaam) ?? g.master;
      const volgers: Kopie["volgers"] = [];
      for (const r of g.rows) {
        const n = r.account ?? "Onbekend";
        if (r === m || n === masterNaam) continue;
        const v = Math.max(0, ms(m.entry_time, r.entry_time) ?? 0);
        volgers.push({ naam: n, vertragingMs: v });
        const x = rijen.get(n) ?? { naam: n, kopieen: 0, vertragingMs: 0, prijsVerschil: 0, metPrijs: 0, som: 0, prijsSom: 0 };
        x.kopieen++; x.som += v;
        if (m.entry_price != null && r.entry_price != null) { x.prijsSom += Math.abs(r.entry_price - m.entry_price); x.metPrijs++; }
        rijen.set(n, x);
      }
      const aanwezig = new Set(volgers.map((v) => v.naam));
      const ontbreekt = [...volgerNamen].filter((n) => !aanwezig.has(n));
      kopieTotaal += volgers.length; gemist += ontbreekt.length;
      kopieen.push({
        key: g.key, datum: g.date, tijd: m.entry_time ?? g.time, master: m, volgers, ontbreekt,
        titel: [(m.instrument ?? "").split(" ")[0], m.direction === "short" ? "short" : "long"].join(" ").trim(),
      });
    }
    const volgers: VolgerRij[] = [...rijen.values()].map((x) => ({
      naam: x.naam, kopieen: x.kopieen, vertragingMs: x.kopieen ? x.som / x.kopieen : 0,
      prijsVerschil: x.metPrijs ? x.prijsSom / x.metPrijs : 0, metPrijs: x.metPrijs,
    })).sort((a, b) => b.kopieen - a.kopieen);
    const dekking = kopieTotaal + gemist ? Math.round((kopieTotaal / (kopieTotaal + gemist)) * 100) : null;
    const gemVertraging = volgers.length ? volgers.reduce((s, v) => s + v.vertragingMs * v.kopieen, 0) / Math.max(1, volgers.reduce((s, v) => s + v.kopieen, 0)) : 0;
    return { masterNaam, volgers, kopieen: kopieen.sort((a, b) => (a.tijd < b.tijd ? 1 : -1)).slice(0, 20), aantal: kopieGroepen.length, kopieTotaal, gemist, dekking, gemVertraging };
  }, [groepen, alleenVandaag]);

  return (
    <div className="sectie">
      <div className="syncer-kop">
        <Toggle label="Alleen vandaag" hint="Anders alles in de gekozen periode" aan={alleenVandaag} onChange={setAlleenVandaag} />
      </div>

      {!data.aantal ? (
        <p className="leeg">
          {alleenVandaag ? "Vandaag is er nog niets gekopieerd." : "Nog geen gekopieerde trades."}
          <span className="syncer-leeg-uitleg"> Zodra de copier draait en dezelfde trade op meerdere accounts staat, zie je hier wie volgt en hoe snel.</span>
        </p>
      ) : (
        <>
          <div className="glass cijfers" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
            <div><span>Gekopieerd</span><strong>{data.dekking == null ? "-" : data.dekking + "%"}</strong></div>
            <div><span>Gemist</span><strong className={data.gemist ? "min" : ""}>{data.gemist}</strong></div>
            <div><span>Gemiddelde vertraging</span><strong>{fmtVertraging(data.gemVertraging)}</strong></div>
          </div>
          <div className="rij-twee">
            <section className="glass paneel">
              <div className="paneel-kop"><h2>Laatste kopieën</h2></div>
              <div className="accounts">
                {data.kopieen.map((k) => {
                  const mis = k.ontbreekt.length > 0;
                  return (
                    <button type="button" key={k.key} className={"kopie-rij" + (mis ? " mis" : "")} onClick={() => onKies(k.key)}>
                      <span className="kopie-merk" aria-hidden="true">{mis ? "!" : "✓"}</span>
                      <span><strong>{k.titel}</strong><small>{mis ? "Niet gekopieerd naar " + k.ontbreekt.map(kortAccount).join(", ") : `Naar ${k.volgers.length} ${k.volgers.length === 1 ? "volger" : "volgers"}`}</small></span>
                      <small style={{ textAlign: "right" }}>{fmtDateShort(k.datum)}<br />{fmtTime(k.tijd)}</small>
                    </button>
                  );
                })}
              </div>
            </section>
            <section className="glass paneel">
              <div className="paneel-kop"><h2>Per volger</h2></div>
              <div className="accounts">
                {data.volgers.map((v) => (
                  <div className="acc-rij" key={v.naam} style={{ gap: 12 }}>
                    <span><strong title={v.naam}>{kortAccount(v.naam)}</strong><br /><small className="zacht">{v.kopieen} kopieën, {fmtVertraging(v.vertragingMs)} later</small></span>
                    <span style={{ textAlign: "right" }}><small className="zacht">Prijsverschil</small><br />{v.metPrijs ? (v.prijsVerschil < 0.005 ? "gelijk" : v.prijsVerschil.toFixed(2).replace(".", ",") + " punt") : "-"}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

type Tab = "live" | "instellingen" | "kopieen";

function sinds(ms: number | null): string {
  if (ms == null) return "";
  const s = Math.round(ms / 1000);
  if (s < 5) return "net nu";
  if (s < 90) return s + " sec geleden";
  return Math.round(s / 60) + " min geleden";
}

export function Syncer({ sy, groepen, trades, live, verberg, onKies }: {
  sy: ReturnType<typeof useSyncer>; groepen: TradeGroup[]; trades: Trade[]; live: LivePos[]; verberg: boolean; onKies: (id: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("live");

  // accounts en instrumenten die we uit je trades kennen
  const accounts = useMemo(() => {
    const s = new Set<string>();
    trades.forEach((t) => { if (t.account) s.add(t.account); });
    sy.status.rek?.forEach((x) => s.add(x.n));
    if (sy.config.master) s.add(sy.config.master);
    sy.config.volgers.forEach((v) => s.add(v.naam));
    return [...s].sort();
  }, [trades, sy.status.rek, sy.config.master, sy.config.volgers]);
  const instrumenten = useMemo(() => {
    const s = new Set<string>();
    trades.forEach((t) => { if (t.instrument) s.add(t.instrument.split(" ")[0].toUpperCase()); });
    return [...s];
  }, [trades]);

  const echt = sy.status.test === false;
  return (
    <div className="sectie">
      <section className="glass sync-stand" role="status">
        <span className={"sync-lamp " + (sy.online ? "ok" : sy.gezien ? "uit" : "")} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5" /></svg></span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2>{!sy.geladen ? "Verbinden met de copier" : sy.online ? "Copier verbonden" : sy.gezien ? "Copier offline" : "Nog niet gekoppeld"}</h2>
          <p>{sy.status.laatste ? "Laatste actie: " + sy.status.laatste : sy.gezien ? "Laatste signaal " + sinds(sy.sindsMs) : "Koppel de copier bij Instellingen."}</p>
        </div>
        {sy.gezien ? <div className={"sync-modus" + (echt ? " echt" : "")}><strong>{echt ? "Echte orders" : "Testmodus"}</strong><span>{echt ? "Trades gaan naar je volgers" : "Er wordt niets echt gekopieerd"}</span></div> : null}
      </section>
      {sy.fout ? <div className="melding melding-fout" role="alert">{sy.fout}</div> : null}
      <div className="seg" role="tablist" aria-label="Syncer" style={{ alignSelf: "flex-start" }}>
        <Druppel actief={tab} />
        {([["live", "Accounts"], ["kopieen", "Kopieën"], ["instellingen", "Instellingen"]] as [Tab, string][]).map(([k, t]) => (
          <button type="button" role="tab" aria-selected={tab === k} key={k} className={"seg-knop" + (tab === k ? " aan" : "")} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      {tab === "live" ? <SyncerLive trades={trades} live={live} status={sy.status} online={sy.online} config={sy.config} accounts={accounts} verberg={verberg} /> : null}
      {tab === "instellingen" ? (
        sy.geladen
          ? <SyncerInstellingen opgeslagen={sy.config} accounts={accounts} instrumenten={instrumenten} geheim={sy.geheim} online={sy.online} gezien={sy.gezien} bewaar={sy.bewaar} />
          : <LaadRijen n={5} />
      ) : null}
      {tab === "kopieen" ? <KopieOverzicht groepen={groepen} onKies={onKies} /> : null}
    </div>
  );
}
