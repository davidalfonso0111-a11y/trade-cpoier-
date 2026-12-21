"use client";
import { useEffect, useMemo, useState } from "react";
import { DEMO } from "@/lib/supabase";
import type { SyncerConfig, SyncerVolger } from "@/lib/syncer";
import { Btn } from "./ui/Btn";
import { Toggle } from "./ui/Toggle";

const STANDAARD_INSTRUMENTEN = ["MNQ", "NQ", "MES", "ES"];

function gelijk(a: SyncerConfig, b: SyncerConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function nieuweVolger(naam: string): SyncerVolger {
  return { naam, aan: false, modus: "factor", waarde: 1, instrumenten: [], max: 10 };
}

export function SyncerInstellingen({ opgeslagen, accounts, instrumenten, geheim, online, gezien, bewaar }: {
  opgeslagen: SyncerConfig;
  accounts: string[];
  instrumenten: string[];
  geheim: string;
  online: boolean;
  gezien: string | null;
  bewaar: (c: SyncerConfig) => Promise<string | null>;
}) {
  const [concept, setConcept] = useState<SyncerConfig>(opgeslagen);
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ soort: "ok" | "fout"; tekst: string } | null>(null);
  const [vraagLive, setVraagLive] = useState(false);
  const [toonGeheim, setToonGeheim] = useState(false);
  const [gekopieerd, setGekopieerd] = useState(false);

  // Komt er van buiten een nieuwe opgeslagen stand binnen (bijv. een ander scherm), en heb je niets aangepast, dan volgen we die.
  const [laatsteOpgeslagen, setLaatsteOpgeslagen] = useState(opgeslagen);
  useEffect(() => {
    if (!gelijk(opgeslagen, laatsteOpgeslagen)) {
      if (gelijk(concept, laatsteOpgeslagen)) setConcept(opgeslagen);
      setLaatsteOpgeslagen(opgeslagen);
    }
  }, [opgeslagen, laatsteOpgeslagen, concept]);

  const vuil = !gelijk(concept, opgeslagen);

  // Alle accounts die we kennen, behalve het hoofdaccount, krijgen een kaartje.
  const volgerKaarten = useMemo(() => {
    const namen = new Set<string>(accounts);
    concept.volgers.forEach((v) => namen.add(v.naam));
    namen.delete(concept.master);
    return [...namen].sort().map((n) => concept.volgers.find((v) => v.naam === n) ?? nieuweVolger(n));
  }, [accounts, concept.volgers, concept.master]);

  const kiesInstr = useMemo(() => {
    const s = new Set<string>(STANDAARD_INSTRUMENTEN);
    instrumenten.forEach((i) => s.add(i));
    concept.volgers.forEach((v) => v.instrumenten.forEach((i) => s.add(i)));
    return [...s];
  }, [instrumenten, concept.volgers]);

  function zetVolger(naam: string, patch: Partial<SyncerVolger>) {
    setMelding(null);
    setConcept((c) => {
      const bestaand = c.volgers.find((v) => v.naam === naam) ?? nieuweVolger(naam);
      const nieuw = { ...bestaand, ...patch };
      const rest = c.volgers.filter((v) => v.naam !== naam);
      return { ...c, volgers: [...rest, nieuw].sort((a, b) => a.naam.localeCompare(b.naam)) };
    });
  }

  function kiesMaster(naam: string) {
    setMelding(null);
    setConcept((c) => ({ ...c, master: naam, volgers: c.volgers.filter((v) => v.naam !== naam) }));
  }

  function wisselInstr(v: SyncerVolger, i: string) {
    const heeft = v.instrumenten.includes(i);
    zetVolger(v.naam, { instrumenten: heeft ? v.instrumenten.filter((x) => x !== i) : [...v.instrumenten, i] });
  }

  async function opslaan(bevestigd = false) {
    // Van testmodus naar echte orders: eerst een duidelijke bevestiging.
    if (opgeslagen.testmodus && !concept.testmodus && !bevestigd) { setVraagLive(true); return; }
    setVraagLive(false);
    setBezig(true); setMelding(null);
    const f = await bewaar(concept);
    setBezig(false);
    if (f) setMelding({ soort: "fout", tekst: "Opslaan mislukt: " + f });
    else setMelding({ soort: "ok", tekst: DEMO ? "Demo: dit is niet echt opgeslagen. Koppel je database om het echt te gebruiken." : online ? "Opgeslagen. De copier past het binnen 15 seconden toe." : "Opgeslagen. De copier past het toe zodra hij verbinding heeft." });
  }

  async function kopieer(tekst: string) {
    try { await navigator.clipboard.writeText(tekst); setGekopieerd(true); setTimeout(() => setGekopieerd(false), 2500); } catch { setMelding({ soort: "fout", tekst: "Kopiëren lukte niet. Selecteer de tekst zelf." }); }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "(komt na het koppelen van je database)";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "(komt na het koppelen van je database)";
  const configTekst = `dashboard_url=${url}\ndashboard_key=${key}\ndashboard_geheim=${geheim || "(wordt gemaakt zodra je voor het eerst opslaat)"}`;

  return (
    <div className="syncer-inst">
      <div className={"syncer-modus " + (concept.testmodus ? "test" : "live")} role="status">
        {concept.testmodus
          ? <><strong>Testmodus</strong><span>De copier doet alleen alsof en schrijft in zijn log wat hij zou doen. Er gaan geen echte orders naar je volgers.</span></>
          : <><strong>Echte orders</strong><span>De copier plaatst echte orders op je volgers zodra je op het hoofdaccount tradet.</span></>}
      </div>

      <Toggle label="Testmodus" hint={concept.testmodus ? "Aan: er wordt niets echt gekopieerd" : "Uit: echte orders op je volgers"} aan={concept.testmodus}
        onChange={(v) => { setMelding(null); setConcept((c) => ({ ...c, testmodus: v })); }} />

      <section className="vak"><h3>Hoofdaccount</h3>
      <p className="zacht">Op dit account trade je zelf. De rest volgt.</p>
      <div className="chips">
        {accounts.length ? accounts.map((a) => (
          <button type="button" key={a} className={"chip" + (concept.master === a ? " aan" : "")} onClick={() => kiesMaster(a)}>{a}</button>
        )) : <span className="zacht">Er zijn nog geen accounts bekend. Zodra er trades zijn, verschijnen ze hier.</span>}
      </div>

      </section>
      <section className="vak"><h3>Afronden van aantallen</h3>
      <div className="chips">
        {(["dichtbij", "omlaag", "omhoog"] as const).map((a) => (
          <button type="button" key={a} className={"chip" + (concept.afronden === a ? " aan" : "")} onClick={() => { setMelding(null); setConcept((c) => ({ ...c, afronden: a })); }}>
            {a === "dichtbij" ? "Dichtbij" : a === "omlaag" ? "Naar beneden" : "Naar boven"}
          </button>
        ))}
      </div>

      </section>
      <section className="vak"><h3>Volgers</h3>
      {concept.master === "" ? <p className="zacht">Kies eerst je hoofdaccount.</p> : null}
      <div className="syncer-volgers">
        {volgerKaarten.map((v) => (
          <div className={"syncer-volger" + (v.aan ? " aan" : "")} key={v.naam}>
            <Toggle label={v.naam} hint={v.aan ? "Kopieert mee" : "Staat uit"} aan={v.aan} onChange={(x) => zetVolger(v.naam, { aan: x })} />
            {v.aan ? (
              <div className="syncer-volger-body">
                <div className="chips">
                  <button type="button" className={"chip" + (v.modus === "factor" ? " aan" : "")} onClick={() => zetVolger(v.naam, { modus: "factor" })}>Factor</button>
                  <button type="button" className={"chip" + (v.modus === "vast" ? " aan" : "")} onClick={() => zetVolger(v.naam, { modus: "vast" })}>Vast aantal</button>
                </div>
                <div className="syncer-getallen">
                  <label className="veld"><span>{v.modus === "factor" ? "Factor (1 = gelijk, 0,5 = de helft)" : "Aantal contracten"}</span>
                    <input type="number" inputMode="decimal" min={0.1} max={50} step={v.modus === "factor" ? 0.1 : 1} value={v.waarde}
                      onChange={(e) => zetVolger(v.naam, { waarde: Number(e.target.value) })} /></label>
                  <label className="veld"><span>Maximaal open</span>
                    <input type="number" inputMode="numeric" min={1} max={100} step={1} value={v.max}
                      onChange={(e) => zetVolger(v.naam, { max: Math.round(Number(e.target.value)) })} /></label>
                </div>
                <span className="syncer-label-klein">Welke instrumenten (niets gekozen = alles)</span>
                <div className="chips">
                  {kiesInstr.map((i) => (
                    <button type="button" key={i} className={"chip" + (v.instrumenten.includes(i) ? " aan" : "")} onClick={() => wisselInstr(v, i)}>{i}</button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ))}
        {!volgerKaarten.length && concept.master ? <p className="zacht">Geen andere accounts gevonden. Accounts verschijnen hier zodra er trades van zijn.</p> : null}
      </div>

      </section>

      {vraagLive ? (
        <div className="syncer-bevestig" role="alertdialog" aria-label="Echte orders aanzetten">
          <strong>Echte orders aanzetten?</strong>
          <span>Vanaf nu kopieert de copier elke trade van {concept.master || "je hoofdaccount"} met echte orders naar je volgers. Controleer eerst of de aantallen kloppen.</span>
          <div className="syncer-knoppen">
            <Btn soort="gevaar" onClick={() => opslaan(true)}>Ja, echte orders aan</Btn>
            <Btn soort="glas" onClick={() => { setVraagLive(false); setConcept((c) => ({ ...c, testmodus: true })); }}>Blijf in testmodus</Btn>
          </div>
        </div>
      ) : (
        <div className="syncer-knoppen syncer-opslaan">
          <Btn soort="hoofd" disabled={!vuil || bezig} onClick={() => opslaan(false)}>{bezig ? "Bezig..." : "Opslaan"}</Btn>
          <Btn soort="stil" disabled={!vuil || bezig} onClick={() => { setConcept(opgeslagen); setMelding(null); }}>Ongedaan maken</Btn>
          {vuil ? <span className="zacht">Nog niet opgeslagen</span> : null}
        </div>
      )}
      {melding ? <div className={"melding " + (melding.soort === "ok" ? "melding-ok" : "melding-fout")} role="status">{melding.tekst}</div> : null}

      <section className="vak"><h3>Koppel de copier</h3>
      <p className="zacht">Zet deze drie regels in het configbestand van de copier op je VPS (<code>TradingSyncer.config.txt</code>) en haal het # ervoor weg. Daarna volgt de copier dit scherm.</p>
      <pre className="syncer-code" aria-label="Regels voor het configbestand">{toonGeheim ? configTekst : configTekst.replace(/(dashboard_geheim=).+/, "$1••••••••••••••••")}</pre>
      <div className="syncer-knoppen">
        <Btn soort="glas" klein onClick={() => setToonGeheim((x) => !x)}>{toonGeheim ? "Verberg de code" : "Toon de code"}</Btn>
        <Btn soort="glas" klein disabled={!geheim} onClick={() => kopieer(configTekst)}>{gekopieerd ? "Gekopieerd" : "Kopieer de drie regels"}</Btn>
        <span className={"syncer-pil " + (online ? "ok" : "uit")}>{online ? "Copier is verbonden" : gezien ? "Copier is offline" : "Nog niet gekoppeld"}</span>
      </div>
      <p className="zacht klein-tekst">Houd de code privé. Wie hem heeft kan jouw instellingen lezen. De copier kan niets wijzigen in je database behalve zijn eigen status.</p>
      </section>
    </div>
  );
}

