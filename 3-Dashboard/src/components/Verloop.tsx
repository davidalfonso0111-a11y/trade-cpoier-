"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { fmtDateShort, fmtSigned } from "@/lib/format";
import type { DayPoint } from "@/lib/stats";

// Vervangt het oude 'heuvellandschap': één staaf per dag en een lijn met je totaal.
function stapGrootte(max: number): number {
  const ruw = max / 2, p = Math.pow(10, Math.floor(Math.log10(Math.max(1, ruw))));
  const f = ruw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

// laat alle waarden vloeiend naar hun nieuwe stand bewegen
function useVloeiend(doel: number[]): number[] {
  const [toon, setToon] = useState<number[]>(() => doel.map(() => 0));
  const nu = useRef<number[]>(toon);
  const sleutel = doel.join(",");
  useEffect(() => {
    const van = doel.map((_, i) => nu.current[i] ?? nu.current[nu.current.length - 1] ?? 0);
    const start = performance.now();
    let raf = 0;
    const stil = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stap = (t: number) => {
      const p = stil ? 1 : Math.min(1, (t - start) / 900), e = 1 - Math.pow(1 - p, 4);
      nu.current = doel.map((d, i) => van[i] + (d - van[i]) * e);
      setToon(nu.current);
      if (p < 1) raf = requestAnimationFrame(stap);
    };
    raf = requestAnimationFrame(stap);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sleutel]);
  return doel.map((_, i) => toon[i] ?? 0);
}

export function Verloop({ dagen, verberg, opDag }: { dagen: DayPoint[]; verberg: boolean; opDag: (d: string) => void }) {
  const vak = useRef<HTMLDivElement>(null);
  const [b, setB] = useState(800);
  const [kies, setKies] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = vak.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setB(Math.max(260, e.contentRect.width)));
    ro.observe(el); return () => ro.disconnect();
  }, [dagen.length > 0]);   // het vak bestaat pas als er dagen zijn
  const lijst = useMemo(() => dagen.slice(-60), [dagen]);
  const n = lijst.length;
  const waarden = useVloeiend(useMemo(() => [...lijst.map((d) => d.cumulative), ...lijst.map((d) => d.pnl)], [lijst]));
  const cum = waarden.slice(0, n), dag = waarden.slice(n);

  const H1 = 216, H2 = 124, G = 34, smal = b < 460, L = verberg || smal ? 6 : 86, R = 14, H = H1 + G + H2 + 24;
  const ruw = lijst.map((d) => d.cumulative);
  const s1 = stapGrootte(Math.max(...ruw.map(Math.abs), 100));
  const hoog = Math.ceil(Math.max(0, ...ruw) / s1) * s1 || s1, laag = Math.floor(Math.min(0, ...ruw) / s1) * s1;
  const y1 = (v: number) => 18 + (H1 - 18) * (1 - (v - laag) / (hoog - laag));
  const m2 = Math.max(100, ...lijst.map((d) => Math.abs(d.pnl)));
  const mid2 = H1 + G + H2 / 2, y2 = (v: number) => (v / m2) * (H2 / 2 - 3);
  const stap = (b - L - R) / Math.max(1, n), x = (i: number) => L + stap * (i + 0.5);
  const breed = Math.min(30, Math.max(3, stap * 0.56)), D = breed > 9 ? Math.min(8, breed * 0.3) : 0;
  const lijn = cum.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y1(v).toFixed(1)}`).join("");
  const ticks: number[] = []; for (let v = laag; v <= hoog + 1; v += s1) ticks.push(v);
  const om = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((b - L) / 84))));
  const zoek = (e: React.PointerEvent) => {
    const r = vak.current!.getBoundingClientRect();
    setKies(Math.max(0, Math.min(n - 1, Math.floor((e.clientX - r.left - L) / stap))));
  };
  const k = kies != null && kies < n ? kies : null;

  if (!n) return <p className="leeg">Nog geen dagen met trades in deze periode.</p>;
  return (
    <>
      <div className="v-uitleg">
        <span><i className="lijn" />Je totaal, opgeteld per dag</span>
        <span><i style={{ background: "var(--winst)" }} />Dag met winst</span>
        <span><i style={{ background: "var(--verlies)" }} />Dag met verlies</span>
      </div>
      <div className="verloop" ref={vak} onPointerMove={zoek} onPointerDown={zoek} onPointerLeave={() => setKies(null)}>
        <svg height={H} viewBox={`0 0 ${b} ${H}`} role="img" aria-label={`Verloop over ${n} dagen${verberg ? "" : ", eindstand " + fmtSigned(ruw[n - 1], false)}`}
          onClick={() => { if (k != null) opDag(lijst[k].date); }} style={{ cursor: "pointer" }}>
          <defs><linearGradient id="vv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#00e5ff" stopOpacity=".62" /><stop offset=".55" stopColor="#2f7df6" stopOpacity=".34" /><stop offset="1" stopColor="#1d4ed8" stopOpacity=".1" /></linearGradient>
            <linearGradient id="vw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6df0a8" /><stop offset="1" stopColor="#17995a" stopOpacity=".7" /></linearGradient>
            <linearGradient id="vr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff9c9c" /><stop offset="1" stopColor="#b93333" stopOpacity=".7" /></linearGradient></defs>
          {ticks.map((t) => <g key={t}><line x1={L} x2={b - R} y1={y1(t)} y2={y1(t)} className={t === 0 ? "v-nul" : "v-raster"} />
            {verberg ? null : <text x={smal ? L : L - 9} y={y1(t) + (smal ? -5 : 4)} textAnchor={smal ? "start" : "end"}>{fmtSigned(t, false).replace("US", "")}</text>}</g>)}
          <g className="an-lijn">
          <path d={`${lijn}L${x(n - 1)} ${y1(0)}L${x(0)} ${y1(0)}Z`} fill="url(#vv)" />
          {/* achterkant van het lint, voor diepte */}
          {[5, 4, 3, 2, 1].map((q) => <path key={q} d={lijn} className="v-diep" transform={`translate(${q * 1.3} ${-q * 1.1})`} opacity={0.34 - q * 0.055} />)}
          <path d={lijn} className="v-lijn" />
          {n > 1 ? <path d={lijn} pathLength={100} className="an-licht" strokeWidth="2.4" /> : null}
          </g>
          {k == null ? <circle cx={x(n - 1)} cy={y1(cum[n - 1])} r="5" className="v-stip an-stip" /> : null}
          <line x1={L} x2={b - R} y1={mid2} y2={mid2} className="v-nul" />
          {dag.map((v, i) => {
            const h = Math.max(1.5, Math.abs(y2(v))), plus = v >= 0, X = x(i) - (breed + D) / 2, Y = plus ? mid2 - h : mid2;
            return (
              <g key={lijst[i].date} opacity={k == null || k === i ? 1 : 0.35} style={{ transition: "opacity .2s" }}>
                <g className={"an-staaf" + (plus ? "" : " neer")}>
                {D ? <><path d={`M${X + breed} ${Y}l${D} ${-D * 0.7}v${h}l${-D} ${D * 0.7}Z`} fill={plus ? "#0f6e40" : "#7d1f1f"} /><path d={`M${X} ${Y}l${D} ${-D * 0.7}h${breed}l${-D} ${D * 0.7}Z`} fill={plus ? "#a8ffd0" : "#ffc4c4"} opacity=".92" /></> : null}
                <rect x={X} y={Y} width={breed} height={h} fill={`url(#${plus ? "vw" : "vr"})`} />
                {breed > 12 && h > 8 ? <rect x={X + breed * 0.13} y={Y + 2} width={breed * 0.13} height={h - 4} rx={1.5} fill="#fff" className="an-glans" style={{ animationDelay: `${i * 0.18}s` }} /> : null}
                </g>
              </g>
            );
          })}
          {lijst.map((d, i) => (i % om === 0 ? <text key={d.date} x={x(i)} y={H - 3} textAnchor="middle">{fmtDateShort(d.date)}</text> : null))}
          {k != null ? <><line x1={x(k)} x2={x(k)} y1={4} y2={H1 + G + H2} stroke="rgba(212,246,255,.4)" /><circle cx={x(k)} cy={y1(cum[k])} r="5" className="v-stip" /></> : null}
        </svg>
        {k != null ? (
          <div className="v-tip" style={{ left: Math.min(b - 178, Math.max(0, x(k) + (x(k) > b * 0.6 ? -190 : 14))) }}>
            {fmtDateShort(lijst[k].date)}, {lijst[k].count} {lijst[k].count === 1 ? "trade" : "trades"}
            <strong className={lijst[k].pnl >= 0 ? "plus" : "min"}>{fmtSigned(lijst[k].pnl, verberg)}</strong>
            <span className="zacht">Totaal {fmtSigned(lijst[k].cumulative, verberg)}</span>
          </div>
        ) : null}
      </div>
    </>
  );
}
