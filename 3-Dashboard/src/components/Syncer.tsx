"use client";
import { useMemo, useState } from "react";
import { useSyncer } from "@/lib/syncer";
import { fmtDateShort, fmtTime, todayStr } from "@/lib/format";
import type { LivePos, Trade, TradeGroup } from "@/lib/types";
import { Toggle } from "./ui/Toggle";
import { SyncerInstellingen } from "./SyncerInstellingen";
import { SyncerLive } from "./SyncerLive";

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
    return { masterNaam, volgers, kopieen: kopieen.sort((a, b) => (a.tijd < b.tijd ? 1 : -1)).slice(0, 6), aantal: kopieGroepen.length, kopieTotaal, gemist, dekking, gemVertraging };
  }, [groepen, alleenVandaag]);

  return (
    <div className="syncer">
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
          <div className="syncer-tegels">
            <div className="syncer-tegel"><span className="kpi-label">Hoofdaccount</span><strong className="syncer-groot">{data.masterNaam}</strong></div>
            <div className="syncer-tegel"><span className="kpi-label">Volgers</span><strong className="syncer-groot">{data.volgers.length}</strong></div>
            <div className="syncer-tegel"><span className="kpi-label">Gekopieerd</span><strong className="syncer-groot">{data.dekking == null ? "-" : data.dekking + "%"}</strong>
              {data.gemist ? <span className="min syncer-klein">{data.gemist} keer gemist</span> : <span className="plus syncer-klein">Niets gemist</span>}</div>
            <div className="syncer-tegel"><span className="kpi-label">Gemiddelde vertraging</span><strong className="syncer-groot">{fmtVertraging(data.gemVertraging)}</strong></div>
          </div>

          <div className="syncer-tabel" role="table" aria-label="Volgers">
            <div className="syncer-rij syncer-hoofd" role="row"><span>Volger</span><span>Kopieën</span><span>Vertraging</span><span>Prijsverschil</span></div>
            {data.volgers.map((v) => (
              <div className="syncer-rij" role="row" key={v.naam}>
                <span className="syncer-naam">{v.naam}</span>
                <span>{v.kopieen}</span>
                <span>{fmtVertraging(v.vertragingMs)}</span>
                <span>{v.metPrijs ? (v.prijsVerschil < 0.005 ? "gelijk" : v.prijsVerschil.toFixed(2).replace(".", ",") + " punt") : "-"}</span>
              </div>
            ))}
          </div>

          <h3 className="syncer-sub">Laatste kopieën</h3>
          <ul className="syncer-lijst">
            {data.kopieen.map((k) => (
              <li key={k.key}>
                <button type="button" className="syncer-item" onClick={() => onKies(k.key)}>
                  <span className="syncer-titel">{k.titel}<span className="zacht"> {fmtDateShort(k.datum)} {fmtTime(k.tijd)}</span></span>
                  <span className="syncer-chips">
                    {k.volgers.map((v) => <span className="chip aan" key={v.naam} title={"Vertraging " + fmtVertraging(v.vertragingMs)}>{v.naam}</span>)}
                    {k.ontbreekt.map((n) => <span className="chip syncer-mis" key={n} title="Deze trade is hier niet gekopieerd">{n} ontbreekt</span>)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="zacht klein-tekst">Dit komt uit je trades. De instellingen van de copier (testmodus, grootte, welke volgers) staan in het configbestand op je VPS.</p>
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

export function Syncer({ groepen, trades, live, uid, verberg, onKies }: {
  groepen: TradeGroup[]; trades: Trade[]; live: LivePos[]; uid: string; verberg: boolean; onKies: (id: string) => void;
}) {
  const sy = useSyncer(uid, true);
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
    <div className="syncer-kader">
      <div className="syncer-status" role="status">
        <span className={"syncer-pil " + (sy.online ? "ok" : "uit")}>{sy.online ? "Copier verbonden" : sy.gezien ? "Copier offline" : "Nog niet gekoppeld"}</span>
        {sy.online ? <span className={"syncer-pil " + (echt ? "live" : "test")}>{echt ? "Echte orders" : "Testmodus"}</span> : null}
        {sy.gezien ? <span className="zacht">{sinds(sy.sindsMs)}</span> : null}
        {sy.status.laatste ? <span className="zacht syncer-laatste">Laatste actie: {sy.status.laatste}</span> : null}
      </div>
      {sy.fout ? <div className="melding melding-fout" role="alert">{sy.fout}</div> : null}
      <div className="chips syncer-tabs" role="tablist" aria-label="Syncer">
        {([["live", "Live per account"], ["instellingen", "Instellingen"], ["kopieen", "Kopieën"]] as [Tab, string][]).map(([k, t]) => (
          <button type="button" role="tab" aria-selected={tab === k} key={k} className={"chip" + (tab === k ? " aan" : "")} onClick={() => setTab(k)}>{t}</button>
        ))}
      </div>
      {tab === "live" ? <SyncerLive trades={trades} live={live} status={sy.status} online={sy.online} master={sy.config.master} verberg={verberg} /> : null}
      {tab === "instellingen" ? (
        sy.geladen
          ? <SyncerInstellingen opgeslagen={sy.config} accounts={accounts} instrumenten={instrumenten} geheim={sy.geheim} online={sy.online} gezien={sy.gezien} bewaar={sy.bewaar} />
          : <p className="leeg">Even laden...</p>
      ) : null}
      {tab === "kopieen" ? <KopieOverzicht groepen={groepen} onKies={onKies} /> : null}
    </div>
  );
}
