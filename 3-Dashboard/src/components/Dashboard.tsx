"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_NAME, MAX_TRADES_PER_DAY } from "@/lib/config";
import { DEMO, getSupabase } from "@/lib/supabase";
import { useTrades } from "@/lib/useTrades";
import { useCoach } from "@/lib/useCoach";
import { useSyncer } from "@/lib/syncer";
import { computeStats, groupKey, groupTrades, inPeriod, tradesToCsv } from "@/lib/stats";
import { fmtDateLong, fmtDuration, fmtSigned, fmtTime, kortAccount, todayStr } from "@/lib/format";
import { outcomeOf, type LivePos, type Period, type Trade, type TradeGroup } from "@/lib/types";
import { Login } from "./Login";
import { Jarvis } from "./Jarvis";
import { AddTrade } from "./AddTrade";
import { Calendar } from "./Calendar";
import { CoachPanel, LiveKaart } from "./CoachPanel";
import { ShareCard } from "./ShareCard";
import { Syncer } from "./Syncer";
import { TradeDrawer } from "./TradeDrawer";
import { Verloop } from "./Verloop";
import { Ring3D, Staven, type Staaf } from "./Diagrammen";
import { Btn } from "./ui/Btn";
import { CountUp } from "./ui/CountUp";
import { Geld } from "./ui/Geld";
import { Ijs, LaadSectie } from "./ui/Laden";
import { Merk } from "./ui/Merk";
import { Beweging } from "./ui/Beweging";
import { Druppel, VloeiendLicht } from "./ui/Vloei";
import { Toggle } from "./ui/Toggle";
import { Toasts, type Toast } from "./Toasts";
import type { Verdieping } from "./gebouw/types";

const Gebouw = dynamic(() => import("./gebouw/Gebouw").then((m) => m.Gebouw), { ssr: false, loading: () => <div className="gebouw"><Ijs h={2000} r={1} /></div> });

const PERIODES: [Period, string][] = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"], ["alles", "Alles"]];
const PERIODENAAM: Record<Period, string> = { dag: "Vandaag", week: "Deze week", maand: "Deze maand", alles: "Alles samen" };

type Sectie = "overzicht" | "gebouw" | "trades" | "syncer" | "coach";
const SECTIES: { id: Sectie; naam: string; uitleg: string; icoon: React.ReactNode }[] = [
  { id: "overzicht", naam: "Overzicht", uitleg: "Hoe je er nu voor staat", icoon: <><rect x="3.5" y="3.5" width="7" height="9" rx="2" /><rect x="13.5" y="3.5" width="7" height="5" rx="2" /><rect x="13.5" y="11.5" width="7" height="9" rx="2" /><rect x="3.5" y="15.5" width="7" height="5" rx="2" /></> },
  { id: "gebouw", naam: "Gebouw", uitleg: "Elk account heeft zijn eigen verdieping", icoon: <><path d="M5 21V5.5L14 3v18M14 8l5 1.5V21M3 21h18" /><path d="M8 9h3M8 13h3M8 17h3" /></> },
  { id: "trades", naam: "Trades", uitleg: "Je logboek, dag per dag", icoon: <><path d="M7 4v3M7 15v5M17 4v5M17 17v3" /><rect x="4.5" y="7" width="5" height="8" rx="1.5" /><rect x="14.5" y="9" width="5" height="8" rx="1.5" /></> },
  { id: "syncer", naam: "Syncer", uitleg: "Je copier: accounts, kopieën en instellingen", icoon: <path d="M20 11a8 8 0 0 0-14-4.5L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4.5l2-2.5M20 20v-5h-5" /> },
  { id: "coach", naam: "Coach", uitleg: "Schriftelijke feedback op je trades", icoon: <path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z" /> },
];

function Gletsjer() {
  return (
    <div className="gletsjer" aria-hidden="true"><i /><i /><i />
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <g fill="#cfefff">
          <path d="M0 640 260 470 420 1000H0z" opacity=".035" /><path d="M260 470 610 760 420 1000z" opacity=".055" /><path d="M610 760 900 560 1080 1000H420z" opacity=".03" />
          <path d="M900 560 1230 740 1080 1000z" opacity=".06" /><path d="M1230 740 1600 470V1000H1080z" opacity=".035" /><path d="M1180 0 1600 0V300L1390 210z" opacity=".04" /><path d="M1390 210 1600 300V470L1450 420z" opacity=".055" />
        </g>
        <g stroke="#d9f5ff" strokeWidth="1" opacity=".13" fill="none"><path d="M0 640 260 470 610 760 900 560 1230 740 1600 470M260 470 420 1000 610 760M900 560 1080 1000 1230 740M1180 0 1390 210 1600 300M1390 210 1450 420 1600 470" /></g>
      </svg>
      <Beweging />
    </div>
  );
}

export function Dashboard() {
  const [sessie, setSessie] = useState<{ uid: string; token: string } | null | "laden">("laden");
  useEffect(() => {
    if (DEMO) { setSessie({ uid: "demo", token: "" }); return; }
    const sb = getSupabase()!;
    sb.auth.getSession().then(({ data }) => setSessie(data.session ? { uid: data.session.user.id, token: data.session.access_token } : null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSessie(s ? { uid: s.user.id, token: s.access_token } : null));
    return () => sub.subscription.unsubscribe();
  }, []);
  return (
    <>
      <Gletsjer />
      <VloeiendLicht />
      {sessie === "laden" ? (
        <div className="schil"><aside className="glass zij"><Merk /></aside><main className="hoofd"><div className="mob-kop"><Merk klein /></div><div className="pagina-kop"><Ijs h={32} b={190} /></div><LaadSectie /></main></div>
      ) : sessie === null ? <Login /> : <Binnen uid={sessie.uid} token={sessie.token} />}
    </>
  );
}

function TradeRij({ g, verberg, open }: { g: TradeGroup; verberg: boolean; open: () => void }) {
  return (
    <button className="trade-rij" onClick={open}>
      <span className={"badge badge-" + g.outcome}>{g.outcome}</span>
      <span className="trade-naam">{g.master.instrument ?? "Handmatig"} {g.master.direction ? <em className={"richting " + g.master.direction}>{g.master.direction}</em> : null}</span>
      <span className="trade-meta zacht">{[g.rows.length > 1 ? g.rows.length + " accounts" : "", fmtTime(g.master.exit_time), g.master.duration_seconds != null ? fmtDuration(g.master.duration_seconds) : ""].filter(Boolean).join(", ")}</span>
      <Geld cent={g.pnl} verberg={verberg} className="trade-bedrag" />
    </button>
  );
}

function Binnen({ uid, token }: { uid: string; token: string }) {
  const [sectie, setSectieRuw] = useState<Sectie>("overzicht");
  const [ingang, setIngang] = useState<string | null>(null);       // account waar je vanuit het overzicht naar binnen stapt
  const [periode, setPeriode] = useState<Period>("maand");
  const [verberg, setVerberg] = useState(false);
  const [toevoegen, setToevoegen] = useState(false);
  const [kaartDatum, setKaartDatum] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [aantalZichtbaar, setAantalZichtbaar] = useState(30);
  const toastId = useRef(1);
  const laatsteToast = useRef({ sleutel: "", t: 0 });

  // de sectie staat in het adres: terugknop en bladwijzers werken
  useEffect(() => {
    const lees = () => { const h = location.hash.slice(1) as Sectie; setSectieRuw(SECTIES.some((s) => s.id === h) ? h : "overzicht"); };
    lees(); window.addEventListener("hashchange", lees); return () => window.removeEventListener("hashchange", lees);
  }, []);
  const naar = useCallback((s: Sectie, account: string | null = null) => { setIngang(account); location.hash = s; setSectieRuw(s); window.scrollTo({ top: 0 }); }, []);

  useEffect(() => { try { setVerberg(localStorage.getItem("goudboek-verberg") === "1"); } catch { /* */ } }, []);
  const zetVerberg = (v: boolean) => { setVerberg(v); try { localStorage.setItem("goudboek-verberg", v ? "1" : "0"); } catch { /* */ } };

  const meld = useCallback((tekst: string, soort: Toast["soort"] = "info") => {
    const id = toastId.current++;
    setToasts((x) => [...x.slice(-2), { id, tekst, soort }]);
    setTimeout(() => setToasts((x) => x.filter((t) => t.id !== id)), 5200);
  }, []);

  const coach = useCoach(token || null, true);
  const coachRef = useRef(coach);
  const tradesRef = useRef<Trade[]>([]);
  const verbergRef = useRef(verberg);
  useEffect(() => { verbergRef.current = verberg; coachRef.current = coach; });

  const onNieuw = useCallback((t: Trade) => {
    const sleutel = groupKey(t);
    const nu = Date.now();
    if (laatsteToast.current.sleutel === sleutel && nu - laatsteToast.current.t < 6000) return;
    laatsteToast.current = { sleutel, t: nu };
    // even wachten: kopieën op andere accounts komen vlak na elkaar binnen
    setTimeout(() => {
      const g = groupTrades(tradesRef.current).find((x) => x.key === sleutel);
      if (!g) return;
      meld(`${g.outcome} binnen${verbergRef.current ? "" : ": " + fmtSigned(g.pnl, false)}`, g.outcome);
      coachRef.current.reageerTrade(g, tradesRef.current, todayStr());
    }, 700);
  }, [meld]);
  const onLive = useCallback((p: LivePos | null, vorige: LivePos | null) => {
    if (p) coachRef.current.reageerLive(p, vorige, tradesRef.current, todayStr());
  }, []);

  const { trades, live, status, geladen, bezig, fout, voegToe, zetNotitie, verwijder } = useTrades({ actief: true, onNieuw, onLive });
  const sy = useSyncer(uid, true);
  useEffect(() => { tradesRef.current = trades; }, [trades]);

  const gefilterd = useMemo(() => inPeriod(trades, periode), [trades, periode]);
  const stats = useMemo(() => computeStats(gefilterd), [gefilterd]);
  const groepen = useMemo(() => groupTrades(gefilterd), [gefilterd]);
  const alleGroepen = useMemo(() => groupTrades(trades), [trades]);
  const allStats = useMemo(() => computeStats(trades), [trades]);
  const vandaag = todayStr();

  // open resultaat: van de copier als die draait, anders uit de lopende posities
  const openCent = sy.online && sy.status.rek?.length ? sy.status.rek.reduce((s, r) => s + r.u, 0) : live.reduce((s, l) => s + l.unrealized_cents, 0);
  const loopt = live.length > 0 || (sy.online && !!sy.status.rek?.some((r) => r.p > 0));

  const verdiepingen: Verdieping[] = useMemo(() => {
    const m = new Map<string, Verdieping>();
    for (const t of trades) { const n = t.account ?? "Handmatig"; if (!m.has(n)) m.set(n, { naam: n, pnl: 0, tp: 0, be: 0, sl: 0, trades: [] }); }
    for (const g of groepen) for (const r of g.rows) {
      const f = m.get(r.account ?? "Handmatig")!;
      const o = outcomeOf(r);
      f.pnl += r.pnl_cents; if (o === "TP") f.tp++; else if (o === "BE") f.be++; else f.sl++;
      f.trades.push({ ...r, groep: g.key, note: r.note ?? g.master.note, uitkomst: o });
    }
    return [...m.values()].map((f) => ({ ...f, trades: f.trades.reverse() })).sort((a, b) => b.naam.localeCompare(a.naam));
  }, [trades, groepen]);

  // waar en wanneer je verdient: per weekdag, per uur van instap en per richting
  const verdeling = useMemo(() => {
    const maak = (namen: string[]) => namen.map((naam): Staaf => ({ naam, cent: 0, aantal: 0 }));
    const week = maak(["ma", "di", "wo", "do", "vr"]), uur = new Map<string, Staaf>(), soort = new Map<string, Staaf>();
    const tel = (x: Staaf | undefined, g: TradeGroup) => { if (x) { x.cent += g.pnl; x.aantal++; } };
    for (const g of groepen) {
      tel(week[(new Date(g.date + "T12:00:00").getDay() + 6) % 7], g);
      if (g.master.entry_time) { const u = new Date(g.master.entry_time).toLocaleTimeString("nl-BE", { hour: "2-digit", hourCycle: "h23" }).slice(0, 2) + "u"; if (!uur.has(u)) uur.set(u, { naam: u, cent: 0, aantal: 0 }); tel(uur.get(u), g); }
      const s = [g.master.instrument?.split(" ")[0] ?? "Handmatig", g.master.direction].filter(Boolean).join(" "); if (!soort.has(s)) soort.set(s, { naam: s, cent: 0, aantal: 0 }); tel(soort.get(s), g);
    }
    return { week, uur: [...uur.values()].sort((a, b) => a.naam.localeCompare(b.naam)).slice(0, 10), soort: [...soort.values()].sort((a, b) => b.aantal - a.aantal).slice(0, 6) };
  }, [groepen]);

  const perDag = useMemo(() => {
    const m = new Map<string, TradeGroup[]>();
    for (const g of [...groepen].reverse()) { const a = m.get(g.date); if (a) a.push(g); else m.set(g.date, [g]); }
    return [...m.entries()];
  }, [groepen]);

  const openGroep = open ? alleGroepen.find((g) => g.key === open) ?? null : null;
  const vandaagGroepen = alleGroepen.filter((g) => g.date === vandaag);
  const kaartStandaard = allStats.days.length ? allStats.days[allStats.days.length - 1].date : vandaag;
  const statusTekst = status === "live" ? "Live" : status === "demo" ? "Voorbeeldgegevens" : status === "laden" ? "Verbinden" : "Opnieuw verbinden";
  const nuSectie = SECTIES.find((s) => s.id === sectie)!;

  function exporteer() {
    const u = URL.createObjectURL(new Blob([tradesToCsv(trades)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = u; a.download = "dalfon-trades.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }

  const vandaagUitleg = vandaagGroepen.some((g) => g.outcome === "TP") ? "TP binnen. Je dag is klaar."
    : allStats.todaySl >= 2 ? "Twee verliezen. Je dag is klaar."
    : `${vandaagGroepen.length} van ${MAX_TRADES_PER_DAY} trades genomen`;

  return (
    <div className="schil" data-sectie={sectie}>
      <div className={"laadbalk" + (!geladen || (bezig && status !== "live") ? " aan" : "")} aria-hidden="true" />
      <aside className="glass zij">
        <Merk />
        <nav className="nav" aria-label="Secties">
          <Druppel actief={sectie} />
          {SECTIES.map((s) => (
            <button key={s.id} className={"nav-knop" + (sectie === s.id ? " aan" : "")} aria-current={sectie === s.id ? "page" : undefined} onClick={() => naar(s.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">{s.icoon}</svg>{s.naam}
              {s.id === "syncer" && loopt ? <i className="nav-stip" title="Er loopt een trade" /> : null}
            </button>
          ))}
        </nav>
        <div className="zij-onder">
          <Toggle label="Verberg bedragen" aan={verberg} onChange={zetVerberg} />
          <span className={"status status-" + status}><i />{statusTekst}</span>
          {!DEMO ? <Btn soort="stil" klein onClick={() => getSupabase()?.auth.signOut()}>Uitloggen</Btn> : null}
        </div>
      </aside>

      <main className="hoofd">
        <div className="mob-kop"><Merk klein /><span className={"status status-" + status}><i />{statusTekst}</span></div>
        <header className="pagina-kop">
          <div><h1>{nuSectie.naam}</h1><p>{nuSectie.uitleg}</p></div>
          <div className="pagina-acties">
            {sectie === "trades" ? <><Btn onClick={() => setToevoegen(true)}>Trade toevoegen</Btn><Btn soort="stil" onClick={exporteer}>Exporteren</Btn></> : null}
            {sectie === "overzicht" ? <Btn onClick={() => setKaartDatum(kaartStandaard)}>Kaartje maken</Btn> : null}
            {sectie !== "coach" && sectie !== "syncer" ? (
              <div className="seg" role="group" aria-label="Periode">
                <Druppel actief={periode} />
                {PERIODES.map(([k, l]) => <button key={k} aria-pressed={periode === k} className={"seg-knop" + (periode === k ? " aan" : "")} onClick={() => setPeriode(k)}>{l}</button>)}
              </div>
            ) : null}
          </div>
        </header>
        {fout ? <p className="melding melding-fout" role="alert">{fout}</p> : null}

        {!geladen ? <LaadSectie /> : sectie === "overzicht" ? (
          <div className="sectie" key="overzicht">
            <section className="glass held" aria-label="Je stand">
              <div className="held-links">
                <div>
                  <span className="held-label">{PERIODENAAM[periode]}</span>
                  <h2 className="held-bedrag"><Geld cent={stats.total} verberg={verberg} /></h2>
                  <div className="hero-chips"><span className="mini TP">TP {stats.tp}</span><span className="mini BE">BE {stats.be}</span><span className="mini SL">SL {stats.sl}</span></div>
                </div>
                <div className="held-dag">
                  <div><span className="held-label">Resultaat vandaag</span><strong><Geld cent={allStats.todayPnl} verberg={verberg} /></strong></div>
                  <div><div className="pips">{Array.from({ length: MAX_TRADES_PER_DAY }).map((_, i) => { const g = vandaagGroepen[i]; return <i key={i} className={"pip" + (g ? " " + g.outcome : "")} title={g ? g.outcome : "Nog vrij"} />; })}</div>
                    <span className="zacht" style={{ fontSize: 13.5 }}>{vandaagUitleg}</span></div>
                </div>
                {live[0] ? <LiveKaart p={live[0]} verberg={verberg} /> : loopt ? <div className="live-kaart"><div className="live-kop"><span className="puls" /><strong>Er loopt een trade</strong></div><Geld cent={openCent} verberg={verberg} className="live-bedrag" /></div> : null}
              </div>
              <div className="held-toren">
                {verdiepingen.length ? <Gebouw compact verdiepingen={verdiepingen} verberg={verberg} onKies={setOpen} onBinnen={(n) => naar("gebouw", n)} /> : null}
              </div>
            </section>
            <section className="glass cijfers" aria-label="Kerncijfers">
              <div><span>Winrate</span><strong><CountUp waarde={stats.winrate * 100} formaat={(v) => Math.round(v) + "%"} /></strong></div>
              <div><span>Trades</span><strong><CountUp waarde={stats.count} formaat={(v) => String(Math.round(v))} /></strong></div>
              <div><span>Beste dag</span><strong>{stats.bestDay ? <Geld cent={stats.bestDay.pnl} verberg={verberg} /> : "—"}</strong></div>
              <div><span>Slechtste dag</span><strong>{stats.worstDay ? <Geld cent={stats.worstDay.pnl} verberg={verberg} /> : "—"}</strong></div>
              <div><span>Gemiddelde duur</span><strong>{fmtDuration(stats.avgDuration)}</strong></div>
            </section>
            <section className="glass paneel"><div className="paneel-kop"><h2>Verloop</h2><span className="zacht">Tik op een dag voor een kaartje</span></div><Verloop dagen={stats.days} verberg={verberg} opDag={setKaartDatum} /></section>
            <div className="diagrammen">
              <section className="glass paneel"><div className="paneel-kop"><h2>Uitkomsten</h2></div><Ring3D tp={stats.tp} be={stats.be} sl={stats.sl} /></section>
              <section className="glass paneel"><div className="paneel-kop"><h2>Per weekdag</h2></div><Staven data={verdeling.week} verberg={verberg} leeg="Nog geen trades in deze periode." /></section>
              <section className="glass paneel"><div className="paneel-kop"><h2>Per uur van instap</h2></div><Staven data={verdeling.uur} verberg={verberg} leeg="Nog geen instaptijden in deze periode." /></section>
              <section className="glass paneel"><div className="paneel-kop"><h2>Long en short</h2></div><Staven data={verdeling.soort} verberg={verberg} leeg="Nog geen trades in deze periode." /></section>
            </div>
            <div className="rij-twee">
              <section className="glass paneel">
                <div className="paneel-kop"><h2>Laatste trades</h2><Btn soort="stil" klein onClick={() => naar("trades")}>Alle trades</Btn></div>
                {groepen.length ? groepen.slice(-5).reverse().map((g) => <TradeRij key={g.key} g={g} verberg={verberg} open={() => setOpen(g.key)} />) : <p className="leeg">Nog geen trades in deze periode.</p>}
              </section>
              <section className="glass paneel">
                <div className="paneel-kop"><h2>Per account</h2></div>
                <div className="accounts">{[...verdiepingen].reverse().map((v) => (
                  <button key={v.naam} className="account-rij" onClick={() => naar("gebouw", v.naam)}><strong title={v.naam}>{kortAccount(v.naam)}</strong><Geld cent={v.pnl} verberg={verberg} /><small>{v.trades.length} trades, TP {v.tp}, SL {v.sl}</small></button>
                ))}</div>
              </section>
            </div>
          </div>
        ) : sectie === "gebouw" ? (
          verdiepingen.length ? <Gebouw key="gebouw" verdiepingen={verdiepingen} verberg={verberg} onKies={setOpen} start={ingang} geblokkeerd={!!openGroep} /> : <div className="glass paneel"><p className="leeg">Zodra er trades zijn, krijgt elk account hier zijn verdieping.</p></div>
        ) : sectie === "trades" ? (
          <div className="sectie" key="trades"><div className="rij-kal">
            <section className="glass paneel"><Calendar dagen={allStats.days} verberg={verberg} opDag={setKaartDatum} /><p className="zacht klein-tekst">Tik op een dag om er een deelbaar kaartje van te maken.</p></section>
            <section className="glass paneel">
              <div className="paneel-kop"><h2>{groepen.length} {groepen.length === 1 ? "trade" : "trades"}</h2><Geld cent={stats.total} verberg={verberg} className="dag-som" /></div>
              {perDag.length === 0 ? <p className="leeg">Nog geen trades in deze periode.</p> : null}
              {perDag.slice(0, aantalZichtbaar).map(([datum, lijst]) => (
                <div key={datum} className="dag-groep">
                  <div className="dag-kop"><div><strong>{fmtDateLong(datum)}</strong><Geld cent={lijst.reduce((s, g) => s + g.pnl, 0)} verberg={verberg} className="dag-som" /></div><Btn klein soort="stil" onClick={() => setKaartDatum(datum)}>Kaartje</Btn></div>
                  {lijst.map((g) => <TradeRij key={g.key} g={g} verberg={verberg} open={() => setOpen(g.key)} />)}
                </div>
              ))}
              {perDag.length > aantalZichtbaar ? <div className="midden"><Btn onClick={() => setAantalZichtbaar((n) => n + 30)}>Toon meer</Btn></div> : null}
            </section>
          </div></div>
        ) : sectie === "syncer" ? (
          <Syncer key="syncer" sy={sy} groepen={alleGroepen} trades={trades} live={live} verberg={verberg} onKies={setOpen} />
        ) : (
          <section className="glass paneel sectie" key="coach"><CoachPanel berichten={coach.berichten} bezig={coach.bezig} live={live[0] ?? null} verberg={verberg} verstuur={(t) => coach.stuur(t, trades, live[0] ?? null, vandaag)} /></section>
        )}
        <footer className="voet zacht">{APP_NAME} is een logboek, geen financieel advies.
          <span className="mob-alleen"> <button className="tekstknop" onClick={() => zetVerberg(!verberg)}>{verberg ? "Toon bedragen" : "Verberg bedragen"}</button>{!DEMO ? <button className="tekstknop" onClick={() => getSupabase()?.auth.signOut()}>Uitloggen</button> : null}</span>
        </footer>
      </main>

      <Jarvis trades={trades} live={live} vandaag={vandaag} token={token || null} />
      {toevoegen ? <AddTrade sluit={() => setToevoegen(false)} opslaan={async (t) => { const f = await voegToe(t); if (!f) meld("Trade opgeslagen"); return f; }} /> : null}
      {kaartDatum ? <ShareCard datum={kaartDatum} trades={trades} sluit={() => setKaartDatum(null)} meld={meld} /> : null}
      {openGroep ? <TradeDrawer key={openGroep.key} groep={openGroep} verberg={verberg} sluit={() => setOpen(null)} zetNotitie={zetNotitie} verwijder={verwijder} uid={DEMO ? null : uid} /> : null}
      <Toasts lijst={toasts} sluit={(id) => setToasts((x) => x.filter((t) => t.id !== id))} />
    </div>
  );
}
