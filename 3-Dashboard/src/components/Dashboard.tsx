"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { APP_NAME, APP_TAGLINE, MAX_TRADES_PER_DAY } from "@/lib/config";
import { DEMO, getSupabase } from "@/lib/supabase";
import { useTrades } from "@/lib/useTrades";
import { useCoach } from "@/lib/useCoach";
import { computeStats, groupKey, groupTrades, inPeriod, tradesToCsv } from "@/lib/stats";
import { fmtDateLong, fmtDateShort, fmtDuration, fmtMoney, fmtSigned, fmtTime, todayStr } from "@/lib/format";
import { outcomeOf, type Outcome, type Period, type Trade, type TradeGroup } from "@/lib/types";
import { Login } from "./Login";
import { Jarvis } from "./Jarvis";
import { AddTrade } from "./AddTrade";
import { Calendar } from "./Calendar";
import { CoachPanel } from "./CoachPanel";
import { ShareCard } from "./ShareCard";
import { Syncer } from "./Syncer";
import { TradeDrawer } from "./TradeDrawer";
import { Btn } from "./ui/Btn";
import { CountUp } from "./ui/CountUp";
import { Tilt } from "./ui/Tilt";
import { Toggle } from "./ui/Toggle";
import { Toasts, type Toast } from "./Toasts";
import type { StageTrade } from "./three/TradeStage";
import type { TorenVerdieping } from "./three/Toren";

const Backdrop = dynamic(() => import("./three/Backdrop").then((m) => m.Backdrop), { ssr: false });
const Landscape = dynamic(() => import("./three/Landscape").then((m) => m.Landscape), { ssr: false });
const Toren = dynamic(() => import("./three/Toren").then((m) => m.Toren), { ssr: false });
const TradeStage = dynamic(() => import("./three/TradeStage").then((m) => m.TradeStage), { ssr: false });

const PERIODES: [Period, string][] = [["dag", "Dag"], ["week", "Week"], ["maand", "Maand"], ["alles", "Alles"]];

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
      <Backdrop />
      {sessie === "laden" ? <div className="laden" role="status">Even laden...</div>
        : sessie === null ? <Login />
        : <Binnen uid={sessie.uid} token={sessie.token} />}
    </>
  );
}

function Ring({ waarde }: { waarde: number }) {
  const r = 38, omtrek = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="ring-spoor" />
      <circle cx="50" cy="50" r={r} className="ring-balk" strokeDasharray={omtrek} strokeDashoffset={omtrek * (1 - waarde)} transform="rotate(-90 50 50)" />
    </svg>
  );
}

function Hud({ trades, dagen, status }: { trades: number; dagen: number; status: string }) {
  const [klok, setKlok] = useState("");
  useEffect(() => {
    const f = () => setKlok(new Date().toLocaleTimeString("nl-BE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + "  NY " + new Date().toLocaleTimeString("nl-BE", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit" }));
    f(); const i = setInterval(f, 1000); return () => clearInterval(i);
  }, []);
  return (
    <div className="hud" aria-hidden="true">
      <span className="hud-hoek lb" /><span className="hud-hoek rb" /><span className="hud-hoek lo" /><span className="hud-hoek ro" />
      <div className="hud-data">
        <span>SYS {status.toUpperCase()}</span>
        <span>TRADES {String(trades).padStart(3, "0")}</span>
        <span>DAGEN {String(dagen).padStart(3, "0")}</span>
        <span>{klok}</span>
      </div>
      <div className="hud-schaal">{Array.from({ length: 41 }).map((_, i) => <i key={i} className={i % 5 === 0 ? "lang" : ""} />)}</div>
    </div>
  );
}

function Binnen({ uid, token }: { uid: string; token: string }) {
  const [periode, setPeriode] = useState<Period>("maand");
  const [verberg, setVerberg] = useState(false);
  const [toevoegen, setToevoegen] = useState(false);
  const [kaartDatum, setKaartDatum] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [jarvisZeg, setJarvisZeg] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [aantalZichtbaar, setAantalZichtbaar] = useState(30);
  const toastId = useRef(1);
  const laatsteToast = useRef({ sleutel: "", t: 0 });

  useEffect(() => { try { setVerberg(localStorage.getItem("goudboek-verberg") === "1"); } catch { /* */ } }, []);
  const zetVerberg = (v: boolean) => { setVerberg(v); try { localStorage.setItem("goudboek-verberg", v ? "1" : "0"); } catch { /* */ } };

  const meld = useCallback((tekst: string, soort: Toast["soort"] = "info") => {
    const id = toastId.current++;
    setToasts((x) => [...x.slice(-2), { id, tekst, soort }]);
    setTimeout(() => setToasts((x) => x.filter((t) => t.id !== id)), 5200);
  }, []);

  const coach = useCoach(token || null, true);
  const tradesRef = useRef<Trade[]>([]);
  const verbergRef = useRef(verberg);
  useEffect(() => { verbergRef.current = verberg; }, [verberg]);

  const onNieuw = useCallback((t: Trade) => {
    const sleutel = groupKey(t);
    const nu = Date.now();
    if (laatsteToast.current.sleutel === sleutel && nu - laatsteToast.current.t < 6000) return;
    laatsteToast.current = { sleutel, t: nu };
    // even wachten: kopieën op andere accounts komen vlak na elkaar binnen
    setTimeout(() => {
      const g = groupTrades(tradesRef.current).find((x) => x.key === sleutel);
      if (!g) return;
      meld(`${g.outcome} binnen${verbergRef.current ? "" : ": " + fmtSigned(g.pnl, false, true)}`, g.outcome);
      coach.reageerTrade(g, tradesRef.current, todayStr());
    }, 700);
  }, [meld, coach]);

  const liveRef = useRef(coach);
  useEffect(() => { liveRef.current = coach; });
  const onLive = useCallback((p: import("@/lib/types").LivePos | null, vorige: import("@/lib/types").LivePos | null) => {
    if (p) liveRef.current.reageerLive(p, vorige, tradesRef.current, todayStr());
  }, []);

  const { trades, live, status, fout, voegToe, zetNotitie, verwijder } = useTrades({ actief: true, onNieuw, onLive });
  const laatsteGezegd = useRef<string | null>(null);
  useEffect(() => {
    const m = coach.berichten[coach.berichten.length - 1];
    if (!m || m.role !== "assistant" || m.kind === "chat" || laatsteGezegd.current === m.id) return;
    if (laatsteGezegd.current === null) { laatsteGezegd.current = m.id; return; }
    laatsteGezegd.current = m.id;
    setJarvisZeg(m.body);
  }, [coach.berichten]);
  const kies = useCallback((id: string) => { setFocus(id); setTimeout(() => setOpen(id), 720); }, []);
  useEffect(() => { tradesRef.current = trades; }, [trades]);

  const gefilterd = useMemo(() => inPeriod(trades, periode), [trades, periode]);
  const stats = useMemo(() => computeStats(gefilterd), [gefilterd]);
  const groepen = useMemo(() => groupTrades(gefilterd), [gefilterd]);
  const alleGroepen = useMemo(() => groupTrades(trades), [trades]);
  const allStats = useMemo(() => computeStats(trades), [trades]);
  const vandaag = todayStr();

  const reeks = useMemo(() => {
    if (stats.days.length >= 4) return [0, ...stats.days.map((d) => d.cumulative)];
    let s = 0;
    return [0, ...groepen.map((g) => (s += g.pnl))];
  }, [stats.days, groepen]);

  const stage: StageTrade[] = useMemo(() => groepen.slice(-18).map((g) => ({ id: g.key, pnl: g.pnl, outcome: g.outcome })), [groepen]);
  const verdiepingen: TorenVerdieping[] = useMemo(() => {
    const m = new Map<string, TorenVerdieping>();
    for (const g of groepen) for (const r of g.rows) {
      const naam = r.account ?? "Handmatig";
      const f = m.get(naam) ?? { name: naam, pnl: 0, tekst: "", count: 0, kamers: [] };
      f.pnl += r.pnl_cents; f.count++;
      f.kamers.push({ id: g.key, pnl: r.pnl_cents, outcome: outcomeOf(r) });
      m.set(naam, f);
    }
    return [...m.values()].map((f) => ({ ...f, tekst: fmtSigned(f.pnl, verberg, true), kamers: f.kamers.slice(-8) }));
  }, [groepen, verberg]);
  const hoverGroep = hover ? groepen.find((g) => g.key === hover) : null;
  const openGroep: TradeGroup | null = open ? alleGroepen.find((g) => g.key === open) ?? null : null;

  const perDag = useMemo(() => {
    const m = new Map<string, TradeGroup[]>();
    for (const g of [...groepen].reverse()) { const a = m.get(g.date); if (a) a.push(g); else m.set(g.date, [g]); }
    return [...m.entries()];
  }, [groepen]);

  const vandaagGroepen = alleGroepen.filter((g) => g.date === vandaag);
  const actieveLive = live[0] ?? null;
  const kaartStandaard = allStats.days.length ? allStats.days[allStats.days.length - 1].date : vandaag;

  function exporteer() {
    const b = new Blob([tradesToCsv(trades)], { type: "text/csv;charset=utf-8" });
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u; a.download = `${APP_NAME.toLowerCase()}-trades.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }

  const statusTekst = status === "live" ? "Live" : status === "demo" ? "Demo" : status === "laden" ? "Verbinden" : "Offline";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><defs><linearGradient id="gg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff0c2" /><stop offset=".6" stopColor="#e8c066" /><stop offset="1" stopColor="#a87b24" /></linearGradient></defs>
            <path d="M16 2 28 9v14L16 30 4 23V9z" fill="none" stroke="url(#gg)" strokeWidth="2" /><path d="M9 20l5-6 4 3 5-8" fill="none" stroke="url(#gg)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span className="brand-naam">{APP_NAME}</span>
          <span className={"status status-" + status} title={status === "demo" ? "Voorbeeldgegevens. Koppel je database om je echte trades te zien (zie README)." : status === "live" ? "Nieuwe trades verschijnen vanzelf" : undefined}><i />{status === "demo" ? "Demo-gegevens" : statusTekst}</span>
        </div>
        <div className="topbar-rest">
          <div className="seg" role="group" aria-label="Periode">
            {PERIODES.map(([k, l]) => <button key={k} className={"seg-knop" + (periode === k ? " aan" : "")} onClick={() => setPeriode(k)}>{l}</button>)}
          </div>
          <Toggle label="Bedragen verbergen" aan={verberg} onChange={zetVerberg} />
          <Btn soort="goud" onClick={() => setKaartDatum(kaartStandaard)}>Kaartje maken</Btn>
          <Btn onClick={() => setToevoegen(true)}>Trade toevoegen</Btn>
          <Btn soort="stil" onClick={exporteer}>Exporteren</Btn>
          {!DEMO ? <Btn soort="stil" onClick={() => getSupabase()?.auth.signOut()}>Uitloggen</Btn> : null}
        </div>
      </header>


      {fout ? <p className="melding melding-fout" role="alert">{fout}</p> : null}

      <section className="hero glass" aria-label="Overzicht">
        <Landscape reeks={reeks} />
        <Hud trades={stats.count} dagen={stats.days.length} status={statusTekst} />
        <Jarvis trades={trades} live={live} vandaag={vandaag} token={token || null} nieuwBericht={jarvisZeg} ring={stats.winrate} />
        <div className="hero-tekst">
          <p className="hero-label">{periode === "dag" ? "Vandaag" : periode === "week" ? "Deze week" : periode === "maand" ? "Deze maand" : "Totaal"}</p>
          <h1 className={"hero-bedrag " + (stats.total > 0 ? "plus" : stats.total < 0 ? "min" : "nul")}>
            {verberg ? "••••" : <CountUp waarde={stats.total} formaat={(v) => fmtSigned(Math.round(v), false, true)} />}
          </h1>
          <p className="hero-sub">{stats.count} {stats.count === 1 ? "trade" : "trades"} · {APP_TAGLINE}</p>
          <div className="hero-chips">
            <span className="mini TP">TP {stats.tp}</span><span className="mini BE">BE {stats.be}</span><span className="mini SL">SL {stats.sl}</span>
          </div>
        </div>
        <div className="hero-vandaag" aria-label="Trades van vandaag">
          <span className="hero-label">Vandaag</span>
          <div className="pips">
            {Array.from({ length: MAX_TRADES_PER_DAY }).map((_, i) => {
              const g = vandaagGroepen[i];
              return <i key={i} className={"pip" + (g ? " " + g.outcome : "")} title={g ? g.outcome : "Nog vrij"} />;
            })}
          </div>
          <span className="zacht">{vandaagGroepen.length} van {MAX_TRADES_PER_DAY}</span>
        </div>
      </section>

      <section className="kpi-grid" aria-label="Kerncijfers">
        <Tilt className="kpi">
          <div className="kpi-rij"><div><span className="kpi-label">Winrate</span><strong className="kpi-waarde"><CountUp waarde={Math.round(stats.winrate * 100)} formaat={(v) => Math.round(v) + "%"} /></strong></div><Ring waarde={stats.winrate} /></div>
          <span className="zacht">{stats.tp} van {stats.count} trades eindigden in TP</span>
        </Tilt>
        <Tilt className="kpi">
          <span className="kpi-label">Vandaag</span>
          <strong className={"kpi-waarde " + (stats.todayPnl > 0 ? "plus" : stats.todayPnl < 0 ? "min" : "")}>{verberg ? "••••" : <CountUp waarde={allStats.todayPnl} formaat={(v) => fmtSigned(Math.round(v), false, true)} />}</strong>
          <span className="zacht">{vandaagGroepen.length} van {MAX_TRADES_PER_DAY} trades gebruikt</span>
        </Tilt>
        <Tilt className="kpi">
          <span className="kpi-label">Beste dag</span>
          <strong className="kpi-waarde plus">{stats.bestDay ? (verberg ? "••••" : fmtSigned(stats.bestDay.pnl, false, true)) : "—"}</strong>
          <span className="zacht">{stats.bestDay ? fmtDateShort(stats.bestDay.date) : "Nog geen winstdag"}</span>
        </Tilt>
        <Tilt className="kpi">
          <span className="kpi-label">Gemiddelde duur</span>
          <strong className="kpi-waarde">{fmtDuration(stats.avgDuration)}</strong>
          <span className="zacht">per trade</span>
        </Tilt>
      </section>

      <section className="paneel glass toren-paneel">
        <div className="paneel-kop"><h2>Jouw toren</h2><span className="zacht">Elke account is een verdieping</span></div>
        {verdiepingen.length ? <Toren verdiepingen={verdiepingen} onSelect={kies} /> : <p className="leeg">Nog geen accounts met trades.</p>}
      </section>

      <section className="paneel glass syncer-paneel" aria-label="Syncer">
        <div className="paneel-kop"><h2>Syncer</h2><span className="zacht">Live per account, instellingen en kopieën</span></div>
        <Syncer groepen={groepen} trades={trades} live={live} uid={uid} verberg={verberg} onKies={kies} />
      </section>

      <div className="rij-twee">
        <section className="paneel glass">
          <div className="paneel-kop"><h2>Laatste trades</h2><span className="zacht">Tik op een blokje voor details</span></div>
          <div className="stage-wrap">
            {stage.length ? <TradeStage trades={stage} hover={hover} gekozen={open} focus={focus} onHover={setHover} onSelect={kies} /> : <p className="leeg">Nog geen trades in deze periode.</p>}
          </div>
          <div className="stage-info" aria-live="polite">
            {hoverGroep ? (
              <><span className={"badge badge-" + hoverGroep.outcome}>{hoverGroep.outcome}</span>
                <strong>{hoverGroep.master.instrument ?? "Handmatig"}</strong>
                <span className="zacht">{fmtDateShort(hoverGroep.date)} · {fmtTime(hoverGroep.master.exit_time)}</span>
                <strong className={hoverGroep.pnl > 0 ? "plus" : hoverGroep.pnl < 0 ? "min" : "nul"}>{fmtSigned(hoverGroep.pnl, verberg, true)}</strong></>
            ) : <span className="zacht">Goud is TP, blauw is BE en rood is SL. Nieuwe trades vallen live binnen.</span>}
          </div>
        </section>
        <section className="paneel glass coach-paneel">
          <div className="paneel-kop"><h2>Je coach</h2><span className="zacht">Reageert live op je trades</span></div>
          <CoachPanel berichten={coach.berichten} bezig={coach.bezig} live={actieveLive} verberg={verberg}
            verstuur={(t) => coach.stuur(t, trades, actieveLive, vandaag)} />
        </section>
      </div>

      <div className="rij-kal">
        <section className="paneel glass">
          <div className="paneel-kop"><h2>Kalender</h2></div>
          <Calendar dagen={allStats.days} verberg={verberg} opDag={(d) => setKaartDatum(d)} />
          <p className="zacht klein-tekst">Tik op een dag om er een deelbaar kaartje van te maken.</p>
        </section>
        <section className="paneel glass">
          <div className="paneel-kop"><h2>Trades</h2><span className="zacht">{groepen.length} in deze periode</span></div>
          {perDag.length === 0 ? <p className="leeg">Nog geen trades. Voeg er een toe, of wacht op je eerste automatische trade.</p> : null}
          {perDag.slice(0, aantalZichtbaar).map(([datum, lijst]) => {
            const som = lijst.reduce((s, g) => s + g.pnl, 0);
            return (
              <div key={datum} className="dag-groep">
                <div className="dag-kop">
                  <div><strong>{fmtDateLong(datum)}</strong><span className={"dag-som " + (som > 0 ? "plus" : som < 0 ? "min" : "nul")}>{fmtSigned(som, verberg, true)}</span></div>
                  <Btn klein soort="stil" onClick={() => setKaartDatum(datum)}>Kaartje</Btn>
                </div>
                {lijst.map((g) => (
                  <button key={g.key} className="trade-rij" onClick={() => { setFocus(g.key); setOpen(g.key); }}>
                    <span className={"badge badge-" + g.outcome}>{g.outcome}</span>
                    <span className="trade-naam">{g.master.instrument ?? "Handmatig"} {g.master.direction ? <em className={"richting " + g.master.direction}>{g.master.direction}</em> : null}</span>
                    <span className="trade-meta zacht">{g.rows.length > 1 ? g.rows.length + " accounts · " : ""}{fmtTime(g.master.exit_time)}{g.master.duration_seconds != null ? " · " + fmtDuration(g.master.duration_seconds) : ""}</span>
                    <strong className={"trade-bedrag " + (g.pnl > 0 ? "plus" : g.pnl < 0 ? "min" : "nul")}>{fmtSigned(g.pnl, verberg)}</strong>
                  </button>
                ))}
              </div>
            );
          })}
          {perDag.length > aantalZichtbaar ? <div className="midden"><Btn onClick={() => setAantalZichtbaar((n) => n + 30)}>Toon meer</Btn></div> : null}
        </section>
      </div>

      <footer className="voet zacht">{APP_NAME} is een logboek, geen financieel advies. Controleer altijd de regels van je prop firm voor je een copier of bot gebruikt.</footer>

      {toevoegen ? <AddTrade sluit={() => setToevoegen(false)} opslaan={async (t) => { const f = await voegToe(t); if (!f) meld("Trade opgeslagen"); return f; }} /> : null}
      {kaartDatum ? <ShareCard datum={kaartDatum} trades={trades} sluit={() => setKaartDatum(null)} meld={meld} /> : null}
      {openGroep ? <TradeDrawer groep={openGroep} verberg={verberg} sluit={() => { setOpen(null); setFocus(null); }} zetNotitie={zetNotitie} verwijder={verwijder} uid={DEMO ? null : uid} /> : null}
      <Toasts lijst={toasts} sluit={(id) => setToasts((x) => x.filter((t) => t.id !== id))} />
    </div>
  );
}

export type { Outcome };
void outcomeOf; void fmtMoney;
