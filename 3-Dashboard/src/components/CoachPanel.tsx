"use client";
import { useEffect, useRef, useState } from "react";
import { fmtMoney } from "@/lib/format";
import type { CoachMsg, LivePos } from "@/lib/types";
import { Btn } from "./ui/Btn";
import { CountUp } from "./ui/CountUp";

const SOORT: Record<CoachMsg["kind"], string> = { trade: "Na je trade", live: "Tijdens je trade", chat: "Gesprek" };
const IDEEEN = ["Hoe ging mijn dag?", "Wat is mijn winrate?", "Waar maak ik de meeste fouten?", "Wat moet ik nu doen?"];

function minuten(iso: string) { return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); }

export function LiveKaart({ p, verberg }: { p: LivePos; verberg: boolean }) {
  const kl = p.unrealized_cents > 0 ? "plus" : p.unrealized_cents < 0 ? "min" : "nul";
  return (
    <div className={"live-kaart " + kl}>
      <div className="live-kop"><span className="puls" aria-hidden="true" /><strong>Lopende trade</strong><span className="zacht">{minuten(p.opened_at)} min open</span></div>
      <div className="live-rij">
        <span>{p.direction === "long" ? "Long" : "Short"} {p.contracts}× {p.instrument}</span>
        <strong className={"live-bedrag " + kl}>
          {verberg ? "••••" : <CountUp waarde={p.unrealized_cents} duur={600} formaat={(v) => (v > 0 ? "+" : v < 0 ? "−" : "") + fmtMoney(Math.abs(Math.round(v)), false, false)} />}
        </strong>
      </div>
    </div>
  );
}

export function CoachPanel({ berichten, bezig, live, verberg, verstuur }: {
  berichten: CoachMsg[]; bezig: boolean; live: LivePos | null; verberg: boolean; verstuur: (t: string) => void;
}) {
  const [tekst, setTekst] = useState("");
  const lijst = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = lijst.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [berichten.length, bezig]);

  function zend(v: string) { if (!v.trim()) return; verstuur(v); setTekst(""); }

  return (
    <section className="coach" aria-label="Je coach">
      {live ? <LiveKaart p={live} verberg={verberg} /> : null}
      <div className="coach-lijst" ref={lijst} aria-live="polite">
        {berichten.length === 0 ? (
          <div className="coach-leeg">
            <p>Ik reageer na elke trade en zeg iets tijdens een lopende trade. Je kunt me ook gewoon iets vragen.</p>
          </div>
        ) : null}
        {berichten.map((m) => (
          <div key={m.id} className={"bericht " + (m.role === "user" ? "ik" : "coach-b") + " k-" + m.kind}>
            {m.role === "assistant" ? <span className="bericht-soort">{SOORT[m.kind]}</span> : null}
            <p>{m.body}</p>
          </div>
        ))}
        {bezig ? <div className="bericht coach-b"><span className="typen" aria-label="De coach schrijft"><i /><i /><i /></span></div> : null}
      </div>
      <div className="ideeen">
        {IDEEEN.map((i) => <button key={i} className="chip" onClick={() => zend(i)}>{i}</button>)}
      </div>
      <form className="coach-invoer" onSubmit={(e) => { e.preventDefault(); zend(tekst); }}>
        <input value={tekst} maxLength={1000} onChange={(e) => setTekst(e.target.value)} placeholder="Vraag iets aan je coach" aria-label="Bericht aan je coach" />
        <Btn soort="hoofd" type="submit" disabled={bezig || !tekst.trim()}>Stuur</Btn>
      </form>
    </section>
  );
}
