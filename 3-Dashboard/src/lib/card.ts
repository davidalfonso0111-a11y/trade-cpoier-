import { CURRENCY, LOCALE } from "./config";

export type Formaat = "post" | "story" | "vierkant";
export type Thema = "dalfon" | "ijs";

export interface KaartRij {
  naam: string;       // echte accountnaam
  pnl: number;        // cent
  tp: number; be: number; sl: number;
  trades: number;
}

export interface KaartOpties {
  appNaam: string;
  datum: string;       // YYYY-MM-DD
  rijen: KaartRij[];   // alleen de accounts die je hebt gekozen
  toonBedragen: boolean;
  toonNamen: boolean;
  toonAantalAccounts: boolean;
  toonTellers: boolean;
  handle: string;
  formaat: Formaat;
  thema: Thema;
}

export const MATEN: Record<Formaat, [number, number]> = { post: [1080, 1350], story: [1080, 1920], vierkant: [1080, 1080] };

const PAL = {
  dalfon: { bg1: "#0b2147", bg2: "#04070d", glow: "rgba(0,229,255,.22)", lijn: "rgba(140,210,255,.30)", hoofd: ["#ffffff", "#8fe9ff", "#3b82f6"], tekst: "#e6f7ff", zacht: "#93abc0", plus: "#34d17c", min: "#f87171", nul: "#a3b5c9" },
  ijs:    { bg1: "#2a5b94", bg2: "#0b1f3d", glow: "rgba(220,245,255,.28)", lijn: "rgba(220,240,255,.38)", hoofd: ["#ffffff", "#e6f7ff", "#a9d8ff"], tekst: "#ffffff", zacht: "#bcd6ec", plus: "#6ff0a8", min: "#ffa3a3", nul: "#cfdeec" },
} as const;

const SERIF = '"Hanken Grotesk Variable", system-ui, sans-serif';
const SANS = '"Hanken Grotesk Variable", system-ui, sans-serif';

export async function laadLetters() {
  try {
    await Promise.all([
      document.fonts.load(`300 80px ${SERIF}`), document.fonts.load(`400 40px ${SERIF}`),
      document.fonts.load(`500 30px ${SANS}`), document.fonts.load(`700 30px ${SANS}`),
    ]);
  } catch { /* de systeemletter springt dan in */ }
}

function geld(cent: number, teken: boolean): string {
  const f = new Intl.NumberFormat(LOCALE, { style: "currency", currency: CURRENCY, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(Math.abs(cent) / 100);
  if (!teken) return f;
  return (cent > 0 ? "+" : cent < 0 ? "−" : "") + f;
}

function datumTekst(d: string): string {
  return new Date(d + "T12:00:00").toLocaleDateString(LOCALE, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function afgerond(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function pasTekstAan(c: CanvasRenderingContext2D, t: string, max: number): string {
  if (c.measureText(t).width <= max) return t;
  let s = t;
  while (s.length > 1 && c.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s + "…";
}

export function tekenKaart(canvas: HTMLCanvasElement, o: KaartOpties) {
  const [W, H] = MATEN[o.formaat];
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const p = PAL[o.thema];
  const story = o.formaat === "story";

  // ----- achtergrond -----
  const bg = c.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, p.bg1); bg.addColorStop(1, p.bg2);
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const gl = c.createRadialGradient(W * 0.88, H * 0.06, 0, W * 0.88, H * 0.06, W * 0.95);
  gl.addColorStop(0, p.glow); gl.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = gl; c.fillRect(0, 0, W, H);
  const gl2 = c.createRadialGradient(W * 0.05, H * 0.98, 0, W * 0.05, H * 0.98, W * 0.8);
  gl2.addColorStop(0, p.glow.replace(/[\d.]+\)$/, ".10)")); gl2.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = gl2; c.fillRect(0, 0, W, H);

  // fijne diagonale lijnen en korrel
  c.save();
  c.globalAlpha = 0.05; c.strokeStyle = p.hoofd[1]; c.lineWidth = 1;
  for (let x = -H; x < W; x += 34) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.stroke(); }
  c.restore();
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.save();
  for (let i = 0; i < 5200; i++) { c.globalAlpha = r() * 0.05; c.fillStyle = r() < 0.5 ? "#fff" : "#000"; c.fillRect(r() * W, r() * H, 1.6, 1.6); }
  c.restore();

  // lijst met gouden rand en hoekmerken
  const m = 46;
  c.strokeStyle = p.lijn; c.lineWidth = 2;
  afgerond(c, m, m, W - m * 2, H - m * 2, 34); c.stroke();
  c.strokeStyle = p.hoofd[1]; c.lineWidth = 4;
  const hk = 64;
  for (const [x, y, dx, dy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]] as const) {
    c.beginPath(); c.moveTo(x, y + dy * hk); c.lineTo(x, y); c.lineTo(x + dx * hk, y); c.stroke();
  }

  const pad = 104;
  const inner = W - pad * 2;

  // ----- kop -----
  c.textBaseline = "alphabetic";
  c.fillStyle = p.tekst; c.font = `600 44px ${SERIF}`; c.textAlign = "left";
  c.fillText(o.appNaam, pad, 158);
  c.fillStyle = p.zacht; c.font = `500 26px ${SANS}`; c.textAlign = "right";
  c.fillText(datumTekst(o.datum), W - pad, 156);
  c.strokeStyle = p.lijn; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(pad, 192); c.lineTo(W - pad, 192); c.stroke();

  // ----- totaal -----
  const totaal = o.rijen.reduce((a, b) => a + b.pnl, 0);
  const tp = o.rijen.reduce((a, b) => a + b.tp, 0), be = o.rijen.reduce((a, b) => a + b.be, 0), sl = o.rijen.reduce((a, b) => a + b.sl, 0);
  const heldY = story ? 470 : 400;
  const kleurTotaal = totaal > 0 ? p.plus : totaal < 0 ? p.min : p.nul;

  const heldTekst = o.toonBedragen ? geld(totaal, true) : totaal > 0 ? "Groene dag" : totaal < 0 ? "Rode dag" : "Neutrale dag";
  let maat = o.toonBedragen ? 168 : 132;
  c.textAlign = "left";
  do { c.font = `300 ${maat}px ${SERIF}`; maat -= 4; } while (c.measureText(heldTekst).width > inner && maat > 60);
  if (totaal >= 0) {
    const g = c.createLinearGradient(0, heldY - 140, 0, heldY + 10);
    g.addColorStop(0, p.hoofd[0]); g.addColorStop(0.55, p.hoofd[1]); g.addColorStop(1, p.hoofd[2]);
    c.fillStyle = g;
  } else c.fillStyle = kleurTotaal;
  c.shadowColor = totaal >= 0 ? "rgba(0,229,255,.35)" : "rgba(248,113,113,.3)"; c.shadowBlur = 40;
  c.fillText(heldTekst, pad, heldY);
  c.shadowBlur = 0;

  const aantalTrades = o.rijen.reduce((a, b) => Math.max(a, b.trades), 0);
  const delen: string[] = [];
  delen.push(aantalTrades + (aantalTrades === 1 ? " trade" : " trades"));
  if (o.toonAantalAccounts) delen.push(o.rijen.length + (o.rijen.length === 1 ? " account" : " accounts"));
  c.fillStyle = p.zacht; c.font = `500 34px ${SANS}`;
  c.fillText(delen.join("   |   "), pad, heldY + 66);

  // ----- tellers -----
  let y = heldY + 130;
  if (o.toonTellers) {
    const pillen: [string, number, string][] = [["TP", tp, p.plus], ["BE", be, p.nul], ["SL", sl, p.min]];
    let x = pad;
    for (const [naam, n, kleur] of pillen) {
      c.font = `700 30px ${SANS}`;
      const t = `${naam}  ${n}`;
      const w = c.measureText(t).width + 56;
      c.fillStyle = "rgba(255,255,255,.04)"; afgerond(c, x, y, w, 64, 32); c.fill();
      c.strokeStyle = kleur; c.globalAlpha = 0.7; c.lineWidth = 2; afgerond(c, x, y, w, 64, 32); c.stroke(); c.globalAlpha = 1;
      c.fillStyle = kleur; c.textAlign = "left"; c.fillText(t, x + 28, y + 43);
      x += w + 18;
    }
    y += 64 + 56;
  } else y += 10;

  // ----- accounts -----
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const voetY = H - 150;
  const ruimte = voetY - y - 20;
  const rijH = Math.min(story ? 150 : 128, Math.max(story ? 104 : 92, Math.floor(ruimte / Math.max(1, o.rijen.length))));
  const maxRijen = Math.max(1, Math.min(o.rijen.length, Math.floor(ruimte / rijH)));
  const zichtbaar = o.rijen.length > maxRijen ? o.rijen.slice(0, maxRijen - 1) : o.rijen;
  const rest = o.rijen.length - zichtbaar.length;

  zichtbaar.forEach((rij, i) => {
    const ry = y + i * rijH;
    c.fillStyle = "rgba(255,255,255,.035)"; afgerond(c, pad, ry, inner, rijH - 14, 22); c.fill();
    c.strokeStyle = p.lijn; c.lineWidth = 1; afgerond(c, pad, ry, inner, rijH - 14, 22); c.stroke();
    const kl = rij.pnl > 0 ? p.plus : rij.pnl < 0 ? p.min : p.nul;
    c.fillStyle = kl; afgerond(c, pad + 22, ry + 22, 8, rijH - 14 - 44, 4); c.fill();
    c.textAlign = "left"; c.fillStyle = p.tekst; c.font = `600 34px ${SANS}`;
    const naam = o.toonNamen ? rij.naam : "Account " + (letters[i] ?? i + 1);
    const naamMax = o.toonBedragen ? inner * 0.5 : inner * 0.62;
    c.fillText(pasTekstAan(c, naam, naamMax), pad + 52, ry + (rijH - 14) / 2 + 12);
    c.textAlign = "right";
    if (o.toonBedragen) {
      c.fillStyle = kl; c.font = `600 40px ${SERIF}`;
      c.fillText(geld(rij.pnl, true), pad + inner - 30, ry + (rijH - 14) / 2 + 14);
    } else {
      c.font = `700 28px ${SANS}`; c.fillStyle = kl;
      const uit = rij.pnl > 0 ? "Winst" : rij.pnl < 0 ? "Verlies" : "Break-even";
      c.fillText(uit, pad + inner - 30, ry + (rijH - 14) / 2 + 10);
    }
  });
  if (rest > 0) {
    c.textAlign = "left"; c.fillStyle = p.zacht; c.font = `500 28px ${SANS}`;
    c.fillText(`+ ${rest} ${rest === 1 ? "ander account" : "andere accounts"}`, pad + 6, y + zichtbaar.length * rijH + 26);
  }

  // ----- voet -----
  c.strokeStyle = p.lijn; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(pad, voetY + 6); c.lineTo(W - pad, voetY + 6); c.stroke();
  c.textAlign = "left"; c.fillStyle = p.tekst; c.font = `600 32px ${SANS}`;
  if (o.handle.trim()) c.fillText(o.handle.trim().startsWith("@") ? o.handle.trim() : "@" + o.handle.trim(), pad, voetY + 66);
  c.textAlign = "right"; c.fillStyle = p.zacht; c.font = `500 24px ${SANS}`;
  c.fillText("Ik volg mijn regels. De uitslag volgt.", W - pad, voetY + 64);
}

export function kaartBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((res) => canvas.toBlob((b) => res(b), "image/png"));
}
