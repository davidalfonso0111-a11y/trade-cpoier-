"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import { Btn } from "./ui/Btn";

export function Login() {
  const [modus, setModus] = useState<"in" | "nieuw">("in");
  const [email, setEmail] = useState("");
  const [ww, setWw] = useState("");
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<{ soort: "fout" | "ok"; tekst: string } | null>(null);

  async function verstuur(e: React.FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBezig(true); setMelding(null);
    if (modus === "in") {
      const { error } = await sb.auth.signInWithPassword({ email, password: ww });
      if (error) setMelding({ soort: "fout", tekst: error.message === "Invalid login credentials" ? "E-mailadres of wachtwoord klopt niet." : error.message });
    } else {
      const { data, error } = await sb.auth.signUp({ email, password: ww });
      if (error) setMelding({ soort: "fout", tekst: error.message });
      else if (!data.session) setMelding({ soort: "ok", tekst: "Account gemaakt. Bevestig je e-mailadres via de mail die je kreeg en log daarna in." });
    }
    setBezig(false);
  }

  return (
    <main className="login-wrap">
      <form className="glass login" onSubmit={verstuur}>
        <div className="login-merk">{APP_NAME}</div>
        <p className="login-tekst">{APP_TAGLINE}</p>
        <label className="veld">
          <span>E-mailadres</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="veld">
          <span>Wachtwoord</span>
          <input type="password" autoComplete={modus === "in" ? "current-password" : "new-password"} required minLength={8} value={ww} onChange={(e) => setWw(e.target.value)} />
        </label>
        {melding ? <p className={"melding melding-" + melding.soort} role="alert">{melding.tekst}</p> : null}
        <Btn soort="hoofd" type="submit" disabled={bezig} className="breed">{bezig ? "Bezig..." : modus === "in" ? "Inloggen" : "Account maken"}</Btn>
        <button type="button" className="tekstknop" onClick={() => { setModus(modus === "in" ? "nieuw" : "in"); setMelding(null); }}>
          {modus === "in" ? "Nog geen account? Maak er een" : "Heb je al een account? Log in"}
        </button>
      </form>
    </main>
  );
}
