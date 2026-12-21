"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ASSISTANT_NAME, MAX_TRADES_PER_DAY, USER_NAME } from "@/lib/config";
import { lokaleChat, maakContext, vraagCoach } from "@/lib/coach";
import { groupTrades } from "@/lib/stats";
import type { LivePos, Trade } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Fase = "uit" | "praat" | "luistert" | "denkt" | "wacht";

function geldWoorden(cent: number): string {
  const d = Math.round(Math.abs(cent) / 100);
  return (cent < 0 ? "min " : "") + d + " dollar";
}

function begroeting(trades: Trade[], live: LivePos[], vandaag: string): string {
  const uur = new Date().getHours();
  const dagdeel = uur < 12 ? "Goedemorgen" : uur < 18 ? "Goedemiddag" : "Goedenavond";
  const naam = USER_NAME ? " " + USER_NAME : "";
  const dag = trades.filter((t) => t.trade_date === vandaag);
  const groepen = groupTrades(dag);
  const accounts = new Set(trades.map((t) => t.account).filter(Boolean));
  const contracten = dag.reduce((s, t) => s + (t.contracts ?? 0), 0);
  const pnl = dag.reduce((s, t) => s + t.pnl_cents, 0);
  const z: string[] = [`${dagdeel}${naam}. Welkom terug.`];
  if (accounts.size) z.push(`Ik volg ${accounts.size} ${accounts.size === 1 ? "account" : "accounts"}.`);
  if (live.length) {
    const p = live[0];
    z.push(`Er loopt nu een trade: ${p.direction === "long" ? "long" : "short"} ${p.contracts} contracten ${p.instrument?.split(" ")[0] ?? ""}, open resultaat ${geldWoorden(p.unrealized_cents)}.`);
  }
  if (groepen.length) {
    z.push(`Vandaag ${groepen.length} van je ${MAX_TRADES_PER_DAY} trades genomen, ${contracten} contracten over al je accounts, samen ${geldWoorden(pnl)}.`);
    const sl = groepen.filter((g) => g.outcome === "SL").length;
    const tp = groepen.some((g) => g.outcome === "TP");
    if (tp) z.push("Je hebt een TP binnen. Je dag zit erop.");
    else if (sl >= 2) z.push("Twee verliezen. Volgens je regels ben je klaar voor vandaag.");
    else z.push(`Je hebt nog ${Math.max(0, MAX_TRADES_PER_DAY - groepen.length)} trades over. Alleen een echte setup.`);
  } else z.push("Vandaag nog geen trades. Wacht op je venster en je setup.");
  z.push("Zeg maar iets als je me nodig hebt.");
  return z.join(" ");
}

export function Jarvis({ trades, live, vandaag, token, nieuwBericht, ring = 0 }: {
  trades: Trade[]; live: LivePos[]; vandaag: string; token: string | null; ring?: number;
  nieuwBericht?: string | null;          // tekst die Jarvis vanzelf moet uitspreken (bijv. na een trade)
}) {
  const [fase, setFase] = useState<Fase>("uit");
  const [ondertitel, setOndertitel] = useState("");
  const [gehoord, setGehoord] = useState("");
  const [fout, setFout] = useState<string | null>(null);
  const herkenner = useRef<any>(null);
  const actief = useRef(false);
  const stem = useRef<SpeechSynthesisVoice | null>(null);
  const historie = useRef<{ role: "user" | "assistant"; content: string }[]>([]);
  const data = useRef({ trades, live, vandaag });
  useEffect(() => { data.current = { trades, live, vandaag }; });

  const kanLuisteren = useMemo(() => typeof window !== "undefined" && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition), []);

  useEffect(() => {
    const kies = () => {
      const v = speechSynthesis.getVoices();
      stem.current = v.find((x) => /nl-BE/i.test(x.lang)) ?? v.find((x) => /^nl/i.test(x.lang)) ?? null;
    };
    if (typeof speechSynthesis === "undefined") return;
    kies();
    speechSynthesis.addEventListener("voiceschanged", kies);
    return () => speechSynthesis.removeEventListener("voiceschanged", kies);
  }, []);

  const luister = useCallback(() => {
    if (!actief.current || !herkenner.current) return;
    try { herkenner.current.start(); setFase("luistert"); } catch { /* draait al */ }
  }, []);

  const spreek = useCallback((tekst: string) => new Promise<void>((klaar) => {
    setOndertitel(tekst);
    if (typeof speechSynthesis === "undefined") { klaar(); return; }
    try { herkenner.current?.abort(); } catch { /* */ }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(tekst);
    u.lang = stem.current?.lang ?? "nl-BE";
    if (stem.current) u.voice = stem.current;
    u.rate = 1.02; u.pitch = 0.92;
    u.onend = () => klaar();
    u.onerror = () => klaar();
    setFase("praat");
    speechSynthesis.speak(u);
  }), []);

  const antwoord = useCallback(async (vraag: string) => {
    setFase("denkt");
    const { trades, live, vandaag } = data.current;
    historie.current = [...historie.current, { role: "user" as const, content: vraag }].slice(-12);
    const ai = await vraagCoach(token, {
      soort: "chat",
      context: { ...maakContext(trades, vandaag, live[0] ?? null), modus: `Je bent ${ASSISTANT_NAME}, een gesproken assistent. Antwoord in maximaal drie korte gesproken zinnen, zonder opsommingen of symbolen.` },
      berichten: historie.current,
    });
    const tekst = ai ?? lokaleChat(vraag, trades, vandaag);
    historie.current = [...historie.current, { role: "assistant" as const, content: tekst }];
    await spreek(tekst);
    luister();
  }, [spreek, luister, token]);

  // spraakherkenning opzetten
  useEffect(() => {
    if (!kanLuisteren) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const r = new SR();
    r.lang = "nl-BE"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e: any) => {
      let tekst = "", definitief = false;
      for (let i = e.resultIndex; i < e.results.length; i++) { tekst += e.results[i][0].transcript; if (e.results[i].isFinal) definitief = true; }
      setGehoord(tekst);
      if (definitief && tekst.trim()) antwoord(tekst.trim());
    };
    r.onerror = (e: any) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { setFout("De microfoon is geweigerd. Sta hem toe in je browser en start Jarvis opnieuw."); actief.current = false; setFase("uit"); }
    };
    r.onend = () => { if (actief.current) setTimeout(() => { if (actief.current && !speechSynthesis.speaking) luister(); }, 250); };
    herkenner.current = r;
    return () => { try { r.abort(); } catch { /* */ } };
  }, [kanLuisteren, antwoord, luister]);

  // berichten van buitenaf (na een trade) worden uitgesproken als Jarvis aan staat
  useEffect(() => {
    if (!nieuwBericht || !actief.current) return;
    spreek(nieuwBericht).then(luister);
  }, [nieuwBericht, spreek, luister]);

  async function start() {
    setFout(null);
    actief.current = true;
    const { trades, live, vandaag } = data.current;
    await spreek(begroeting(trades, live, vandaag));
    if (kanLuisteren) luister(); else { setFase("wacht"); setFout("Deze browser kan niet luisteren. Gebruik Chrome of Edge om met je stem te praten."); }
  }
  function stop() {
    actief.current = false;
    try { herkenner.current?.abort(); } catch { /* */ }
    try { speechSynthesis.cancel(); } catch { /* */ }
    setFase("uit"); setGehoord("");
  }

  const label = fase === "uit" ? `Start ${ASSISTANT_NAME}` : fase === "praat" ? "Spreekt" : fase === "luistert" ? "Luistert" : fase === "denkt" ? "Denkt na" : "Klaar";

  return (
    <div className={"jarvis fase-" + fase}>
      <button className="jarvis-bol" onClick={fase === "uit" ? start : stop} aria-label={fase === "uit" ? `Start ${ASSISTANT_NAME}` : `Stop ${ASSISTANT_NAME}`}>
        <svg className="j-reactor" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="96" className="h-dun" />
          <g className="h-draai"><circle cx="100" cy="100" r="92" className="h-streep" /></g>
          <g className="h-draai-terug"><path d="M100 18 A82 82 0 0 1 182 100" className="h-boog" /><path d="M100 182 A82 82 0 0 1 18 100" className="h-boog" /></g>
          <circle cx="100" cy="100" r="72" className="h-spoor" />
          <circle cx="100" cy="100" r="72" className="h-vul" strokeDasharray={452.4} strokeDashoffset={452.4 * (1 - ring)} transform="rotate(-90 100 100)" />
          {Array.from({ length: 60 }).map((_, i) => <line key={i} x1="100" y1="3" x2="100" y2={i % 5 === 0 ? 12 : 8} className="h-tik" transform={`rotate(${i * 6} 100 100)`} />)}
          {Array.from({ length: 10 }).map((_, i) => <rect key={"s" + i} x="96" y="40" width="8" height="14" rx="1.5" className="j-segment" transform={`rotate(${i * 36} 100 100)`} />)}
        </svg>
        <span className="j-kern" />
        <span className="j-golf">{Array.from({ length: 5 }).map((_, i) => <i key={i} style={{ animationDelay: i * 0.11 + "s" }} />)}</span>
      </button>
      <div className="jarvis-tekst">
        <span className="jarvis-kop"><strong>{ASSISTANT_NAME}</strong><span className="jarvis-fase">{label}</span><span className="jarvis-wr">winrate {Math.round(ring * 100)}%</span></span>
        {fase === "luistert" && gehoord ? <p className="jarvis-gehoord">“{gehoord}”</p> : null}
        {fase !== "uit" && ondertitel ? <p className="jarvis-ondertitel">{ondertitel}</p> : null}
        {fase === "uit" && !fout ? <p className="jarvis-ondertitel">Tik op de reactor. {ASSISTANT_NAME} begroet je en luistert daarna naar je stem.</p> : null}
        {fout ? <p className="jarvis-fout">{fout}</p> : null}
      </div>
    </div>
  );
}
