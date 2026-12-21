import { fmtDateLong, fmtMoney, fmtDuration } from "./format";
import { MAX_DAILY_LOSS_USD, MAX_TRADES_PER_DAY } from "./config";
import { computeStats, groupTrades } from "./stats";
import type { LivePos, Trade, TradeGroup } from "./types";

// ----- context die naar de coach gaat: compact, zonder accountnamen of persoonlijke gegevens -----
export function maakContext(trades: Trade[], vandaag: string, live: LivePos | null) {
  const stats = computeStats(trades);
  const groepen = groupTrades(trades);
  const dag = groepen.filter((g) => g.date === vandaag);
  const recent = groepen.slice(-12).map((g) => ({
    datum: g.date, uitkomst: g.outcome, resultaat_usd: Math.round(g.pnl / 100),
    instrument: g.master.instrument, richting: g.master.direction, duur: fmtDuration(g.master.duration_seconds),
    notitie: g.master.note ? g.master.note.slice(0, 160) : null,
  }));
  return {
    vandaag,
    regels: { max_trades_per_dag: MAX_TRADES_PER_DAY, max_dagverlies_usd: MAX_DAILY_LOSS_USD },
    vandaag_stand: {
      trades: dag.length, resultaat_usd: Math.round(stats.todayPnl / 100), verliezen: stats.todaySl,
      uitkomsten: dag.map((g) => g.outcome),
    },
    totaal: { trades: stats.count, tp: stats.tp, be: stats.be, sl: stats.sl, winrate_pct: Math.round(stats.winrate * 100), resultaat_usd: Math.round(stats.total / 100) },
    laatste_trades: recent,
    lopende_trade: live ? {
      instrument: live.instrument, richting: live.direction, contracten: live.contracts,
      open_resultaat_usd: Math.round(live.unrealized_cents / 100),
      minuten_open: Math.max(0, Math.round((Date.now() - new Date(live.opened_at).getTime()) / 60000)),
    } : null,
  };
}

// ----- vaste reacties als er geen AI-sleutel is: situatiegebonden, nooit vlijend -----
const kies = <T,>(a: T[], seed: number) => a[Math.abs(seed) % a.length];

export function lokaleReactie(g: TradeGroup, alle: Trade[], vandaag: string): string {
  const groepen = groupTrades(alle).filter((x) => x.date === vandaag);
  const nr = groepen.length;
  const sl = groepen.filter((x) => x.outcome === "SL").length;
  const dagPnl = groepen.reduce((s, x) => s + x.pnl, 0);
  const bedrag = fmtMoney(Math.abs(g.pnl), false, true);
  const seed = g.master.id.length + nr + Math.round(g.pnl / 100);
  const regels: string[] = [];

  if (g.outcome === "TP") {
    regels.push(kies([
      `TP binnen: ${bedrag} op ${g.master.instrument ?? "je trade"}. Goed uitgevoerd, en dat telt zwaarder dan het bedrag.`,
      `Plan gevolgd en uitbetaald: +${bedrag}. Hou dit gevoel vast voor de volgende keer dat je twijfelt.`,
      `Mooi, +${bedrag}. Het bedrag is leuk, het belangrijkste is dat je trade volgens je regels verliep.`,
    ], seed));
    regels.push("Je dag is hiermee klaar. Een TP is geen uitnodiging om de markt nog eens te testen: neem het en sluit het scherm.");
    if (g.master.duration_seconds && g.master.duration_seconds < 90) regels.push("Hij was wel erg snel dicht. Check straks of je setup echt klaar was of dat je te haastig instapte.");
  } else if (g.outcome === "BE") {
    regels.push(kies([
      "Break-even. Je kapitaal is beschermd, en dat is geen verlies.",
      "BE: niets verdiend, niets verloren. Dat is een prima uitkomst als de markt tegen je draaide.",
      "Op break-even gesloten. Rustig blijven: dit is discipline, geen mislukking.",
    ], seed));
    regels.push(nr >= MAX_TRADES_PER_DAY ? `Dit was je ${nr}e trade van vandaag, dus je limiet is bereikt. Klaar voor vandaag.` : "Wacht op een nieuwe, echte setup. Instappen om het gemiste terug te halen is precies de fout die je wilt vermijden.");
  } else {
    regels.push(kies([
      `SL geraakt: −${bedrag}. Dat hoort erbij, zolang je stop op de plek stond die je vooraf bepaalde.`,
      `Verlies van ${bedrag}. Eén verlies is een kost van het vak. Het gaat erom wat je nu doet.`,
      `−${bedrag}. Adem even. De volgende beslissing is belangrijker dan deze.`,
    ], seed));
    if (sl >= 2) regels.push("Dit was je tweede verlies vandaag. Volgens je regels is je dag nu afgelopen: sluit het platform en kom morgen terug.");
    else regels.push("Eén verlies. Doe niet meteen een revanche-trade. Leg eerst vast waarom hij verloor, en pak alleen een volgende als er een echte setup staat.");
  }
  if (-dagPnl >= MAX_DAILY_LOSS_USD * 100) regels.push(`Je dagverlies is nu ${fmtMoney(-dagPnl, false, true)}, je grens is ${fmtMoney(MAX_DAILY_LOSS_USD * 100, false, true)}. Stoppen is hier geen advies maar de regel.`);
  regels.push("Voeg straks een screenshot en een korte uitleg toe aan de trade. Over een maand ben je daar blij mee.");
  return regels.join(" ");
}

export function lokaleLive(p: LivePos, vorige: LivePos | null): string | null {
  const nu = p.unrealized_cents;
  const bedrag = fmtMoney(Math.abs(nu), false, true);
  const was = vorige?.unrealized_cents ?? 0;
  const seed = Math.round(nu / 100) + p.contracts;
  if (!vorige) return `Trade open: ${p.direction === "long" ? "long" : "short"} ${p.contracts}× ${p.instrument}. Controleer nu dat je stop staat en weet waar je target ligt voordat je iets anders doet.`;
  if (was <= 0 && nu > 0) return "Je staat nu in winst. Niets aanpassen uit enthousiasme: je stop en target zijn al bepaald.";
  if (was >= 0 && nu < 0) return `Je staat nu onder water (${bedrag}). Dit is de tijd waarin mensen hun stop verplaatsen. Doe dat niet.`;
  if (nu > 0 && nu - was > 15000) return kies([
    `Je staat ${bedrag} in winst. Laat je target het werk doen en pak niet halverwege winst als je plan dat niet zegt.`,
    `+${bedrag} open. Blijf bij je plan, sluit niet uit angst en rek je target niet uit uit hebzucht.`,
  ], seed);
  if (nu < 0 && was - nu > 15000) return `Je open verlies loopt op naar ${bedrag}. Je stop beschermt je. Niet bijkopen, niet verschuiven.`;
  return null;
}

export function lokaleChat(vraag: string, trades: Trade[], vandaag: string): string {
  const q = vraag.toLowerCase();
  const s = computeStats(trades);
  const dag = groupTrades(trades).filter((g) => g.date === vandaag);
  const over = Math.max(0, MAX_TRADES_PER_DAY - dag.length);
  if (/(hoeveel|nog).*(trades?|over)|mag ik|nu doen|stoppen/.test(q)) {
    if (dag.some((g) => g.outcome === "TP")) return "Je hebt vandaag een TP, dus volgens je regels is je dag klaar.";
    if (s.todaySl >= 2) return "Je hebt twee verliezen vandaag, dus volgens je regels stop je nu.";
    return over ? `Volgens je teller heb je vandaag nog ${over} ${over === 1 ? "trade" : "trades"} over.` : "Je hebt je maximum aantal trades voor vandaag bereikt.";
  }
  if (/(vandaag|today|mijn dag)/.test(q)) return dag.length
    ? `Vandaag ${dag.length} ${dag.length > 1 ? "trades" : "trade"}: ${dag.map((g) => g.outcome).join(", ")}. Samen ${fmtMoney(s.todayPnl, false, true)}.`
    : "Je hebt vandaag nog geen trades.";
  if (/(winrate|win rate|percentage)/.test(q)) return `Je winrate is ${Math.round(s.winrate * 100)}% over ${s.count} trades: ${s.tp} TP, ${s.be} BE en ${s.sl} SL.`;
  if (/(beste|best)/.test(q)) return s.bestDay ? `Je beste dag was ${fmtDateLong(s.bestDay.date)} met ${fmtMoney(s.bestDay.pnl, false, true)}.` : "Er is nog geen dag met winst.";
  if (/(slechtste|worst)/.test(q)) return s.worstDay ? `Je slechtste dag was ${fmtDateLong(s.worstDay.date)} met ${fmtMoney(s.worstDay.pnl, false, true)}.` : "Er is nog geen dag met verlies.";
  if (/(account)/.test(q)) {
    const m = new Map<string, number>();
    for (const t of trades) m.set(t.account ?? "Handmatig", (m.get(t.account ?? "Handmatig") ?? 0) + t.pnl_cents);
    const l = [...m.entries()].sort((a, b) => b[1] - a[1]);
    return l.length ? `Je hebt ${l.length} ${l.length === 1 ? "account" : "accounts"}. ${l[0][0]} staat het best met ${fmtMoney(l[0][1], false, true)}.` : "Er zijn nog geen accounts met trades.";
  }
  if (/(laatste|vorige)/.test(q)) { const g = groupTrades(trades).pop(); return g ? `Je laatste trade was ${g.master.instrument ?? "handmatig"} ${g.master.direction ?? ""} op ${fmtDateLong(g.date)}: ${g.outcome}, ${fmtMoney(g.pnl, false, true)}.` : "Er zijn nog geen trades."; }
  if (/(totaal|winst|verlies|hoeveel)/.test(q)) return `Je totaal staat op ${fmtMoney(s.total, false, true)} over ${s.count} trades.`;
  return "Dat kan ik nog niet beantwoorden. Vraag me naar vandaag, je winrate, je totaal, je accounts, je laatste trade of je beste dag.";
}

export async function vraagCoach(
  token: string | null,
  body: { soort: "trade" | "live" | "chat"; context: unknown; berichten?: { role: "user" | "assistant"; content: string }[] },
): Promise<string | null> {
  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { tekst?: string };
    return j.tekst?.trim() || null;
  } catch { return null; }
}
