"use client";
import { useEffect, useRef } from "react";

export type Puls = "klopt" | "snel" | "uit" | "vlak";
const KLEUR: Record<Puls, [string, string]> = { klopt: ["#34d17c", "52,209,124"], snel: ["#00e5ff", "0,229,255"], uit: ["#a3b5c9", "163,181,201"], vlak: ["#f87171", "248,113,113"] };

// vorm van één hartslag: P-golf, QRS-piek en T-golf (t loopt van 0 tot 1)
function slag(t: number): number {
  const g = (m: number, b: number, h: number) => h * Math.exp(-((t - m) ** 2) / (2 * b * b));
  return g(0.16, 0.022, 0.13) - g(0.262, 0.0085, 0.17) + g(0.29, 0.0105, 1) - g(0.322, 0.011, 0.32) + g(0.47, 0.036, 0.24);
}

// Hartslagmonitor met diepte: een lichtgevend lint boven een raster in perspectief. Vlakke lijn = niet gekoppeld.
export function Hartslag({ stand, naam, hoogte = 124 }: { stand: Puls; naam: string; hoogte?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const doel = useRef(stand);
  useEffect(() => { doel.current = stand; }, [stand]);
  useEffect(() => {
    const el = ref.current!, c = el.getContext("2d")!;
    const stil = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, b = 0, h = 0, laatst = performance.now(), fase = Math.random(), kracht = doel.current === "klopt" || doel.current === "snel" ? 1 : 0, zicht = true;
    let spoor: number[] = [];
    const maat = () => { const r = el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); b = Math.max(40, r.width); h = r.height; el.width = b * d; el.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); };
    const ro = new ResizeObserver(maat); ro.observe(el); maat();
    const io = new IntersectionObserver(([e]) => { zicht = e.isIntersecting; }); io.observe(el);
    const LAGEN = 26, DX = 0.72, DY = -0.74;
    const teken = (nu: number) => {
      const dt = Math.min(0.05, (nu - laatst) / 1000); laatst = nu;
      if (zicht || !spoor.length) {
        const s = doel.current, leeft = s === "klopt" || s === "snel";
        kracht += ((leeft ? 1 : 0) - kracht) * Math.min(1, dt * 3);
        const [vol, rgb] = KLEUR[s], breed = b - LAGEN * DX - 10, n = Math.round(breed / 1.5), basis = h * 0.76, top = h * 0.4;
        const slagen = s === "snel" ? 1.75 : 1.05, stappen = stil ? (spoor.length ? 0 : n) : Math.max(1, Math.round(n * dt * 0.42));
        for (let i = 0; i < stappen; i++) { fase += slagen / (n * 0.42); spoor.push(slag(fase % 1) * kracht + (Math.sin(fase * 47) * 0.012 + Math.sin(fase * 91) * 0.008) * (0.15 + kracht)); }
        spoor = spoor.slice(-n); while (spoor.length < n) spoor.unshift(0);
        c.clearRect(0, 0, b, h);
        // raster dat naar achteren wegloopt
        c.lineWidth = 1;
        for (let k = 0; k <= 5; k++) { const y = basis + 5 + (h - basis - 6) * (k / 5) ** 1.5; c.strokeStyle = `rgba(${rgb},${0.06 + k * 0.022})`; c.beginPath(); c.moveTo(0, y); c.lineTo(b, y); c.stroke(); }
        for (let k = -7; k <= 7; k++) { c.strokeStyle = `rgba(${rgb},.1)`; c.beginPath(); c.moveTo(b / 2 + k * b * 0.055, basis + 5); c.lineTo(b / 2 + k * b * 0.12, h); c.stroke(); }
        const pad = (ox: number, oy: number, m = 1) => { c.beginPath(); for (let i = 0; i < n; i++) { const x = 4 + (i / (n - 1)) * breed + ox, y = basis - spoor[i] * top * m + oy; if (i) c.lineTo(x, y); else c.moveTo(x, y); } };
        // weerspiegeling in de vloer
        c.globalAlpha = 0.16; pad(0, 9, -0.42); c.strokeStyle = vol; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1;
        // zijkant van het lint, van achter naar voor
        for (let k = LAGEN; k >= 1; k--) { pad(k * DX, k * DY); c.strokeStyle = `rgba(${rgb},${0.035 + (1 - k / LAGEN) ** 1.6 * 0.2})`; c.lineWidth = 1.6; c.stroke(); }
        // gevuld vlak onder de lijn
        pad(0, 0); c.lineTo(4 + breed, basis + 5); c.lineTo(4, basis + 5); c.closePath(); const g = c.createLinearGradient(0, basis - top, 0, basis + 5); g.addColorStop(0, `rgba(${rgb},.42)`); g.addColorStop(1, `rgba(${rgb},.02)`); c.fillStyle = g; c.fill();
        const v = c.createLinearGradient(0, 0, breed, 0); v.addColorStop(0, `rgba(${rgb},.18)`); v.addColorStop(0.55, vol); v.addColorStop(1, "#ffffff");
        pad(0, 0); c.strokeStyle = v; c.lineWidth = 2.4; c.lineJoin = "round"; c.shadowColor = vol; c.shadowBlur = 11; c.stroke();
        const y = basis - spoor[n - 1] * top; c.beginPath(); c.arc(4 + breed, y, 3.4, 0, 7); c.fillStyle = "#fff"; c.shadowBlur = 18; c.fill(); c.shadowBlur = 0;
      }
      raf = requestAnimationFrame(teken);
    };
    raf = requestAnimationFrame(teken);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, []);
  const uitleg = stand === "vlak" ? "niet gekoppeld" : stand === "uit" ? "staat uit" : stand === "snel" ? "gekoppeld, trade loopt" : "gekoppeld";
  return <canvas ref={ref} className="hartslag" style={{ height: hoogte }} role="img" aria-label={`${naam}: ${uitleg}`} />;
}
