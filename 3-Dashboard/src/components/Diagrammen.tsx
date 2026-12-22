"use client";
import { useEffect, useId, useRef, useState } from "react";
import { fmtSigned } from "@/lib/format";
import { CountUp } from "./ui/CountUp";

export interface Staaf { naam: string; cent: number; aantal: number }

// Getallen die vloeiend naar hun nieuwe stand bewegen, zodat grafieken groeien in plaats van verspringen
export function useVloeit(doel: number[], duur = 1000): number[] {
  const [toon, setToon] = useState<number[]>(() => doel.map(() => 0));
  const nu = useRef<number[]>(toon), sleutel = doel.join(",");
  useEffect(() => {
    const van = doel.map((_, i) => nu.current[i] ?? 0), start = performance.now(), stil = window.matchMedia("(prefers-reduced-motion: reduce)").matches; let raf = 0;
    const stap = (t: number) => { const p = stil ? 1 : Math.min(1, (t - start) / duur), e = 1 - (1 - p) ** 4; nu.current = doel.map((d, i) => van[i] + (d - van[i]) * e); setToon(nu.current); if (p < 1) raf = requestAnimationFrame(stap); };
    raf = requestAnimationFrame(stap); return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);
  return doel.map((_, i) => toon[i] ?? 0);
}

// Glazen staven met diepte. Groen omhoog is winst, rood omlaag is verlies.
export function Staven({ data, verberg, leeg }: { data: Staaf[]; verberg: boolean; leeg: string }) {
  const vak = useRef<HTMLDivElement>(null), [b, setB] = useState(360), [kies, setKies] = useState<number | null>(null);
  useEffect(() => { const el = vak.current; if (!el) return; const ro = new ResizeObserver(([e]) => setB(Math.max(200, e.contentRect.width))); ro.observe(el); return () => ro.disconnect(); }, []);
  const v = useVloeit(data.map((d) => d.cent));
  const H = 210, boven = 24, onder = 30, max = Math.max(1, ...data.map((d) => Math.abs(d.cent))), pos = Math.max(0, ...data.map((d) => d.cent)), neg = Math.max(0, ...data.map((d) => -d.cent));
  const ruimte = H - boven - onder, tot = Math.max(max, pos + neg), nul = boven + ruimte * (pos / tot || 0.5), stap = b / Math.max(1, data.length), w = Math.min(44, stap * 0.52), D = Math.min(11, w * 0.3);
  const beste = data.reduce<Staaf | null>((m, d) => (d.aantal && (!m || d.cent > m.cent) ? d : m), null), gekozen = kies != null ? data[kies] : beste;
  return (
    <div className="staven" ref={vak} onPointerLeave={() => setKies(null)}>
      {data.some((d) => d.aantal) ? <>
        <p className="staven-stand" aria-live="polite">{gekozen ? <><span>{kies == null ? "Beste: " : ""}{gekozen.naam}, {gekozen.aantal} {gekozen.aantal === 1 ? "trade" : "trades"}</span><strong className={gekozen.cent > 0 ? "plus" : gekozen.cent < 0 ? "min" : "nul"}>{fmtSigned(gekozen.cent, verberg)}</strong></> : null}</p>
        <svg width="100%" height={H} viewBox={`0 0 ${b} ${H}`} role="img" aria-label={data.map((d) => `${d.naam}: ${fmtSigned(d.cent, verberg)}`).join(", ")}>
          <defs>{[["w", "#6df0a8", "#17995a"], ["v", "#ff9c9c", "#b93333"]].map(([k, a, z]) => <linearGradient key={k} id={"st" + k} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} stopOpacity=".95" /><stop offset="1" stopColor={z} stopOpacity=".62" /></linearGradient>)}</defs>
          <path d={`M0 ${nul}H${b - D}L${b} ${nul - D * 0.7}H${D}Z`} fill="rgba(160,215,255,.09)" /><line x1="0" x2={b} y1={nul} y2={nul} stroke="rgba(170,220,255,.35)" />
          {data.map((d, i) => {
            const h = Math.max(d.aantal ? 2 : 0, (Math.abs(v[i]) / tot) * ruimte), x = stap * i + (stap - w - D) / 2, plus = v[i] >= 0, y = plus ? nul - h : nul, kl = plus ? ["#a8ffd0", "#0f6e40"] : ["#ffc4c4", "#7d1f1f"];
            return (
              <g key={d.naam} opacity={kies == null || kies === i ? 1 : 0.38} style={{ transition: "opacity .25s" }} onPointerEnter={() => setKies(i)} onPointerDown={() => setKies(i)}>
                <rect x={stap * i} y="0" width={stap} height={H} fill="transparent" />
                {h ? <g className={"an-staaf" + (plus ? "" : " neer")}><ellipse cx={x + w / 2 + D / 2} cy={nul + 2} rx={w * 0.72} ry="4" fill="rgba(0,6,20,.5)" />
                  <path d={`M${x + w} ${y}l${D} ${-D * 0.7}v${h}l${-D} ${D * 0.7}Z`} fill={kl[1]} opacity=".85" /><path d={`M${x} ${y}l${D} ${-D * 0.7}h${w}l${-D} ${D * 0.7}Z`} fill={kl[0]} opacity=".92" />
                  <rect x={x} y={y} width={w} height={h} fill={`url(#st${plus ? "w" : "v"})`} /><rect x={x + w * 0.12} y={y + 2} width={w * 0.13} height={Math.max(0, h - 4)} rx="2" fill="#fff" opacity=".3" className="an-glans" style={{ animationDelay: `${i * 0.32}s` }} /></g> : null}
                <text x={stap * (i + 0.5)} y={H - 6} textAnchor="middle" className={kies === i ? "aan" : ""}>{d.naam}</text>
              </g>
            );
          })}
        </svg>
      </> : <p className="leeg">{leeg}</p>}
    </div>
  );
}

// Liggende ring met dikte: hoe je trades eindigden
export function Ring3D({ tp, be, sl }: { tp: number; be: number; sl: number }) {
  const v = useVloeit([tp, be, sl]), som = v[0] + v[1] + v[2] || 1, n = tp + be + sl;
  const K = [["TP", "#34d17c", "#0f7a45", tp], ["BE", "#a3b5c9", "#52647a", be], ["SL", "#f87171", "#9c2f2f", sl]] as const;
  const boog = (a0: number, a1: number, dy: number) => {
    if (a1 - a0 < 0.002) return "";
    const R = 118, r = 72, P = (a: number, q: number) => `${(150 + Math.cos(a) * q).toFixed(2)} ${(88 + dy + Math.sin(a) * q * 0.54).toFixed(2)}`, g = a1 - a0 > Math.PI ? 1 : 0;
    return `M${P(a0, R)}A${R} ${R * 0.54} 0 ${g} 1 ${P(a1, R)}L${P(a1, r)}A${r} ${r * 0.54} 0 ${g} 0 ${P(a0, r)}Z`;
  };
  let a = -Math.PI / 2; const st = v.map((x) => { const l = (x / som) * Math.PI * 2, s = [a + 0.02, a + Math.max(0.021, l - 0.02)]; a += l; return s; });
  return (
    <div className="ring3d">
      <svg viewBox="0 0 300 190" role="img" aria-label={`TP ${tp}, BE ${be}, SL ${sl}`}>
        <ellipse cx="150" cy="142" rx="122" ry="34" fill="rgba(0,6,20,.45)" />
        <g className="an-ring">
        {n ? Array.from({ length: 13 }).map((_, k) => <g key={k}>{K.map(([q, licht, donker], i) => <path key={q} d={boog(st[i][0], st[i][1], 26 - k * 2)} fill={k === 12 ? licht : donker} opacity={k === 12 ? 0.94 : 0.8} />)}</g>) : null}
        {n ? K.map(([q], i) => <path key={q} d={boog(st[i][0], st[i][1], 2)} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="1" />) : null}
        {n ? <ellipse cx="150" cy="90" rx="118" ry="63.7" pathLength={100} className="an-licht" strokeWidth="2.4" /> : null}
        </g>
      </svg>
      <ul>{K.map(([q, licht, , x]) => <li key={q}><i style={{ background: licht }} />{q}<strong><CountUp waarde={x} formaat={(y) => String(Math.round(y))} /></strong><span>{n ? Math.round((x / n) * 100) : 0}%</span></li>)}</ul>
    </div>
  );
}

// Klein gevuld verloop voor op een kaart
export function Vonk({ punten, h = 74 }: { punten: number[]; h?: number }) {
  const id = "vk" + useId().replace(/[^a-z0-9]/gi, ""), p = punten.length > 1 ? punten : [0, ...(punten.length ? punten : [0])];
  const v = useVloeit(p, 700), hi = Math.max(...p, 0), lo = Math.min(...p, 0), s = hi - lo || 1, X = (i: number) => (i / (v.length - 1)) * 300, Y = (y: number) => 8 + (1 - (y - lo) / s) * (h - 20);
  const d = v.map((y, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(y).toFixed(1)}`).join(""), n = (Y(0) / h) * 100, stil = hi === lo;
  const G = stil ? "#a3b5c9" : "#34d17c", R = stil ? "#a3b5c9" : "#f87171";
  // boven de nullijn groen, eronder rood
  return (
    <svg className="vonk" viewBox={`0 0 300 ${h}`} preserveAspectRatio="none" height={h} aria-hidden="true">
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}><stop offset="0" stopColor={G} stopOpacity=".62" /><stop offset={n + "%"} stopColor={G} stopOpacity=".12" /><stop offset={n + "%"} stopColor={R} stopOpacity=".12" /><stop offset="1" stopColor={R} stopOpacity=".62" /></linearGradient>
        <linearGradient id={id + "l"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}><stop offset={n + "%"} stopColor={G} /><stop offset={n + "%"} stopColor={R} /></linearGradient>
      </defs>
      <g className="an-lijn"><path d={`${d}L300 ${Y(0)}L0 ${Y(0)}Z`} fill={`url(#${id})`} /><line x1="0" x2="300" y1={Y(0)} y2={Y(0)} stroke="rgba(170,220,255,.25)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke={`url(#${id}l)`} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      {stil ? null : <path d={d} pathLength={100} className="an-licht" strokeWidth="1.8" />}</g>
    </svg>
  );
}
