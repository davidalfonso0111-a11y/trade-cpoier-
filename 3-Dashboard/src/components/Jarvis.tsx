"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ASSISTANT_NAME } from "@/lib/config";
import { lokaleChat, maakContext, vraagCoach } from "@/lib/coach";
import type { LivePos, Trade } from "@/lib/types";
import { Btn } from "./ui/Btn";
import { Toggle } from "./ui/Toggle";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Druk, praat, antwoord. Jarvis zegt nooit iets uit zichzelf en luistert alleen nadat je op de knop drukt.
type Fase = "rust" | "luistert" | "denkt" | "praat";
const OPSLAG = "dalfon-jarvis-stem";

function kiesStem(): SpeechSynthesisVoice | null {
  const nl = speechSynthesis.getVoices().filter((v) => /^nl/i.test(v.lang));
  // de online stemmen klinken natuurlijk, de ingebouwde robotachtig
  const punten = (v: SpeechSynthesisVoice) => (/natural|online|neural/i.test(v.name) ? 8 : 0) + (/google|siri|enhanced|premium/i.test(v.name) ? 4 : 0) + (/nl-BE/i.test(v.lang) ? 1 : 0);
  return nl.sort((a, b) => punten(b) - punten(a))[0] ?? null;
}

export function Jarvis({ trades, live, vandaag, token }: { trades: Trade[]; live: LivePos[]; vandaag: string; token: string | null }) {
  const [open, setOpen] = useState(false);
  const [fase, setFase] = useState<Fase>("rust");
  const [vraag, setVraag] = useState("");
  const [antwoord, setAntwoord] = useState("");
  const [fout, setFout] = useState<string | null>(null);
  const [hardop, setHardop] = useState(true);
  const [tekst, setTekst] = useState("");
  const [kanLuisteren, setKanLuisteren] = useState(false);
  const herkenner = useRef<any>(null);
  const beurt = useRef(0);               // oude antwoorden na een onderbreking negeren
  const hardopRef = useRef(true);
  const historie = useRef<{ role: "user" | "assistant"; content: string }[]>([]);
  const data = useRef({ trades, live, vandaag });
  useEffect(() => { data.current = { trades, live, vandaag }; hardopRef.current = hardop; });

  useEffect(() => {
    setKanLuisteren(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
    try { setHardop(localStorage.getItem(OPSLAG) !== "0"); } catch { /* */ }
    return () => { beurt.current++; try { herkenner.current?.abort(); speechSynthesis.cancel(); } catch { /* */ } };
  }, []);

  const stop = useCallback(() => {
    beurt.current++;
    try { herkenner.current?.abort(); } catch { /* */ }
    try { speechSynthesis.cancel(); } catch { /* */ }
    setFase("rust");
  }, []);

  const beantwoord = useCallback(async (v: string) => {
    const mijn = ++beurt.current;
    setVraag(v); setAntwoord(""); setFout(null); setFase("denkt");
    const d = data.current;
    historie.current = [...historie.current, { role: "user" as const, content: v }].slice(-12);
    const ai = await vraagCoach(token, {
      soort: "chat",
      context: { ...maakContext(d.trades, d.vandaag, d.live[0] ?? null), modus: `Je bent ${ASSISTANT_NAME}, een gesproken assistent. Beantwoord alleen wat gevraagd wordt, in hoogstens drie korte gesproken zinnen, zonder opsommingen, symbolen, begroeting of extra advies.` },
      berichten: historie.current,
    });
    if (mijn !== beurt.current) return;
    const uit = ai ?? lokaleChat(v, d.trades, d.vandaag);
    historie.current = [...historie.current, { role: "assistant" as const, content: uit }];
    setAntwoord(uit);
    if (!hardopRef.current || typeof speechSynthesis === "undefined") { setFase("rust"); return; }
    const u = new SpeechSynthesisUtterance(uit.replace(/−/g, "min "));
    const s = kiesStem();
    u.lang = s?.lang ?? "nl-BE"; if (s) u.voice = s;
    u.volume = 0.65; u.rate = 1; u.pitch = 1;
    u.onend = u.onerror = () => { if (mijn === beurt.current) setFase("rust"); };
    setFase("praat");
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }, [token]);

  const luister = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setOpen(true); setFout(null); setVraag(""); setAntwoord("");
    if (!SR) return;
    stop();
    const mijn = beurt.current;
    // iPhone staat geluid alleen toe na een tik: hier alvast stil ontgrendelen
    try { if (hardopRef.current) { const leeg = new SpeechSynthesisUtterance(" "); leeg.volume = 0; speechSynthesis.speak(leeg); } } catch { /* */ }
    const r = new SR();
    let gehoord = "";
    r.lang = "nl-BE"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    r.onresult = (e: any) => { gehoord = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(" ").trim(); if (mijn === beurt.current) setVraag(gehoord); };
    r.onerror = (e: any) => {
      if (mijn !== beurt.current || e.error === "aborted" || e.error === "no-speech") return;
      setFout(e.error === "not-allowed" || e.error === "service-not-allowed" ? "De microfoon staat uit. Sta hem toe in je browser en druk opnieuw." : "Luisteren lukte niet. Druk opnieuw of typ je vraag.");
      beurt.current++; setFase("rust");
    };
    r.onend = () => {
      if (mijn !== beurt.current) return;
      if (gehoord) beantwoord(gehoord); else { setFase("rust"); setFout("Ik hoorde niets. Druk op de knop en stel je vraag."); }
    };
    herkenner.current = r;
    try { r.start(); setFase("luistert"); } catch { setFout("Luisteren lukte niet. Druk opnieuw."); }
  }, [beantwoord, stop]);

  const druk = () => {
    if (fase === "rust") luister();
    else if (fase === "luistert") { try { herkenner.current?.stop(); } catch { stop(); } }   // klaar met praten: nu antwoorden
    else stop();
  };
  const label = fase === "luistert" ? "Ik luister" : fase === "denkt" ? "Even kijken" : fase === "praat" ? "Antwoordt" : "";

  return (
    <div className={"jarvis fase-" + fase}>
      {open ? (
        <section className="glass jarvis-venster" aria-label={ASSISTANT_NAME} aria-live="polite">
          <div className="jarvis-kop"><div><strong>{ASSISTANT_NAME}</strong>{label ? <span>{label}</span> : null}</div>
            <button className="modal-sluit" onClick={() => { stop(); setOpen(false); }} aria-label="Sluiten">×</button></div>
          {vraag ? <p className="jarvis-vraag">{vraag}</p> : null}
          {fase === "luistert" ? <div className="jarvis-golf" aria-hidden="true">{Array.from({ length: 9 }).map((_, i) => <i key={i} style={{ animationDelay: (i % 5) * 0.11 + "s" }} />)}</div> : null}
          {fase === "denkt" ? <span className="typen" aria-label="Denkt na"><i /><i /><i /></span> : null}
          {antwoord ? <p className="jarvis-antwoord">{antwoord}</p> : null}
          {fout ? <p className="jarvis-fout">{fout}</p> : null}
          {!vraag && !antwoord && !fout && fase === "rust" ? <p className="jarvis-antwoord">{kanLuisteren ? "Druk op de knop en stel je vraag." : "Deze browser kan niet luisteren. Typ je vraag hieronder."}</p> : null}
          {fase === "rust" ? (
            <form onSubmit={(e) => { e.preventDefault(); const v = tekst.trim(); if (v) { setTekst(""); beantwoord(v); } }}>
              <input value={tekst} onChange={(e) => setTekst(e.target.value)} maxLength={500} placeholder="Of typ je vraag" aria-label="Vraag aan Jarvis" />
              <Btn klein type="submit" disabled={!tekst.trim()}>Vraag</Btn>
            </form>
          ) : null}
          <Toggle label="Antwoord hardop" hint={hardop ? "Je hoort het antwoord" : "Je leest alleen het antwoord"} aan={hardop}
            onChange={(v) => { setHardop(v); if (!v && fase === "praat") stop(); try { localStorage.setItem(OPSLAG, v ? "1" : "0"); } catch { /* */ } }} />
        </section>
      ) : null}
      <button className="jarvis-knop" onClick={druk} aria-label={fase === "rust" ? `Vraag iets aan ${ASSISTANT_NAME}` : fase === "luistert" ? "Klaar met praten" : "Stop"}>
        {fase === "praat" || fase === "denkt"
          ? <svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" /></svg>
          : <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>}
      </button>
    </div>
  );
}
