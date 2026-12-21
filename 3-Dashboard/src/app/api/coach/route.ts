import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const SLEUTEL = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.COACH_MODEL || "claude-sonnet-5-5";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const SYSTEEM = `Je bent de trading-coach van een prop-firm trader. Je spreekt Nederlands, in de je-vorm, warm maar direct.
Je rol is discipline, niet voorspellen. Je bent eerlijk: je prijst een trade alleen als het plan gevolgd is, en je zegt het hardop als regels gebroken worden.
Je geeft geen koop- of verkoopadvies, geen koersverwachting en geen financieel advies. Je zegt nooit wat de markt gaat doen en nooit dat iemand moet inzetten, bijkopen of een stop verplaatsen.
Je gebruikt alleen de cijfers uit de meegestuurde context. Verzin geen bedragen, trades of regels.
Na een trade reageer je passend op de uitkomst (TP, BE of SL) en op de stand van de dag: hoeveel trades, hoeveel verliezen, welke regel nu geldt. Noem een concrete observatie, geen algemene preek.
Tijdens een lopende trade help je rustig blijven: stop en target liggen vast, niet verschuiven, niet uit angst of hebzucht sluiten.
Je schrijft zonder opsommingen en zonder opmaak, in gewone zinnen. Reacties na een trade of tijdens een trade zijn 3 tot 6 zinnen. In een gesprek mag je uitgebreid antwoorden en doorvragen.
Merk je tekenen van echte nood of een zorgwekkende situatie bij de persoon zelf, dan laat je het cijferwerk even rusten en vraag je hoe het met hem of haar gaat.`;

const snelheid = new Map<string, number[]>();
function teSnel(id: string): boolean {
  const nu = Date.now();
  const l = (snelheid.get(id) ?? []).filter((t) => nu - t < 60000);
  l.push(nu);
  snelheid.set(id, l);
  return l.length > 20;
}

export async function POST(req: Request) {
  if (!SLEUTEL) return NextResponse.json({ fout: "geen_sleutel" }, { status: 501 });

  // alleen ingelogde gebruikers: de token wordt bij Supabase gecontroleerd
  // zonder database geen AI: zo kan niemand jouw sleutel gebruiken via een open demo
  if (!URL_ || !ANON) return NextResponse.json({ fout: "geen_database" }, { status: 501 });
  let uid = "";
  {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ fout: "niet_ingelogd" }, { status: 401 });
    const sb = createClient(URL_, ANON);
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data.user) return NextResponse.json({ fout: "niet_ingelogd" }, { status: 401 });
    uid = data.user.id;
  }
  if (teSnel(uid)) return NextResponse.json({ fout: "te_snel" }, { status: 429 });

  let body: { soort?: string; context?: unknown; berichten?: { role: string; content: string }[] };
  try { body = await req.json(); } catch { return NextResponse.json({ fout: "ongeldig" }, { status: 400 }); }
  const soort = body.soort === "live" ? "live" : body.soort === "chat" ? "chat" : "trade";

  const context = JSON.stringify(body.context ?? {}).slice(0, 12000);
  const opdracht =
    soort === "trade" ? "Er is net een trade gesloten. Reageer daarop volgens je rol."
    : soort === "live" ? "Er loopt nu een trade. Geef één korte, rustige opmerking die past bij de huidige stand."
    : "Beantwoord de laatste vraag van de trader.";

  const berichten = (soort === "chat" ? (body.berichten ?? []) : [])
    .slice(-14)
    .map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 2000) }));
  if (berichten.length === 0 || berichten[berichten.length - 1].role !== "user") berichten.push({ role: "user", content: opdracht });
  berichten[0] = { ...berichten[0], role: "user", content: "Context (cijfers van de trader):\n" + context + "\n\n" + berichten[0].content };

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": SLEUTEL, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: MODEL, max_tokens: soort === "chat" ? 900 : 420, system: SYSTEEM, messages: berichten }),
    });
    if (!res.ok) return NextResponse.json({ fout: "ai_fout" }, { status: 502 });
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    const tekst = (j.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("").trim();
    return NextResponse.json({ tekst });
  } catch {
    return NextResponse.json({ fout: "ai_fout" }, { status: 502 });
  }
}
