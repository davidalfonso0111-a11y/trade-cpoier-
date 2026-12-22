"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fmtDuration, fmtSigned, kortAccount } from "@/lib/format";
import { LETTER, LETTER_KOP, LOCALE } from "@/lib/config";
import { useDevice } from "../three/device";
import { pointer, smoothPointer } from "../three/pointer";
import { maakTextuur } from "./bouwstenen";
import { Model, Spiegel, Stadsgezicht, useOmgeving } from "./echt";
import { UITKOMST, type KamerTrade, type Verdieping } from "./types";

// De verdieping is een lange galerij. Elke trade staat als glazen paneel langs het pad, de nieuwste vooraan.
const STAP = 3.5, START = -1.75, STUK = 7;      // afstand tussen panelen, eerste paneel, lengte van één stuk galerij (zelfde maten als in Blender)
const plek = (i: number) => ({ x: i % 2 ? 2.15 : -2.15, z: START - i * STAP, r: i % 2 ? -0.5 : 0.5 });

function rond(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

function tekenTrade(t: KamerTrade, verberg: boolean) {
  const kl = UITKOMST[t.uitkomst], KOP = LETTER_KOP, TXT = LETTER;
  return maakTextuur(1280, 1720, (c) => {
    c.scale(2, 2);
    const g = c.createLinearGradient(0, 0, 640, 860); g.addColorStop(0, "rgba(22,58,104,.92)"); g.addColorStop(0.5, "rgba(6,20,42,.95)"); g.addColorStop(1, "rgba(9,34,68,.94)");
    c.fillStyle = g; rond(c, 6, 6, 628, 848, 38); c.fill(); c.strokeStyle = "rgba(205,240,255,.6)"; c.lineWidth = 4; c.stroke();
    c.fillStyle = kl; rond(c, 44, 48, 118, 58, 29); c.fill(); c.fillStyle = "#04101f"; c.font = `700 34px ${TXT}`; c.textAlign = "center"; c.fillText(t.uitkomst, 103, 90);
    c.textAlign = "right"; c.fillStyle = "#b9d6ec"; c.font = `500 28px ${TXT}`; c.fillText(new Date(t.exit_time ?? t.trade_date + "T12:00:00").toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short" }), 596, 88);
    c.textAlign = "left"; c.fillStyle = "#fff"; c.font = `900 44px ${KOP}`; c.fillText((t.instrument ?? "Handmatig").split(" ")[0] + (t.direction ? " " + t.direction : ""), 44, 180);
    const bedrag = verberg ? "••••" : fmtSigned(t.pnl_cents, false); let m = 116; do { c.font = `900 ${m}px ${KOP}`; m -= 4; } while (c.measureText(bedrag).width > 550);
    c.fillStyle = kl; c.shadowColor = kl; c.shadowBlur = 26; c.fillText(bedrag, 40, 304); c.shadowBlur = 0;
    // instap naar uitstap: alleen echte prijzen, geen verzonnen koersverloop
    if (t.entry_price != null && t.exit_price != null) {
      const omhoog = t.exit_price - t.entry_price, vlak = omhoog === 0, y1 = vlak ? 440 : omhoog > 0 ? 500 : 384, y2 = vlak ? 440 : omhoog > 0 ? 384 : 500;
      c.fillStyle = "rgba(170,220,255,.08)"; rond(c, 40, 342, 560, 200, 22); c.fill();
      c.strokeStyle = kl; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(92, y1); c.lineTo(548, y2); c.stroke();
      c.fillStyle = "#fff"; [[92, y1], [548, y2]].forEach(([x, y]) => { c.beginPath(); c.arc(x, y, 12, 0, 7); c.fill(); });
      c.font = `500 25px ${TXT}`; c.fillStyle = "#d9eefc"; c.textAlign = "left"; c.fillText("In " + t.entry_price, 64, y1 + (y1 > y2 ? 34 : -22)); c.textAlign = "right"; c.fillText("Uit " + t.exit_price, 578, y2 + (y1 > y2 ? -20 : 38)); c.textAlign = "left";
    }
    const rij = (l: string, w: string, x: number, y: number) => { c.fillStyle = "#9dbdd6"; c.font = `500 25px ${TXT}`; c.fillText(l, x, y); c.fillStyle = "#fff"; c.font = `600 33px ${TXT}`; c.fillText(w, x, y + 40); };
    rij("Contracten", t.contracts != null ? String(t.contracts) : "—", 44, 598); rij("Duur", fmtDuration(t.duration_seconds), 250, 598);
    rij("Tijd", t.entry_time ? new Date(t.entry_time).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }) : "—", 456, 598);
    c.strokeStyle = "rgba(170,220,255,.22)"; c.lineWidth = 2; c.beginPath(); c.moveTo(44, 672); c.lineTo(596, 672); c.stroke();
    c.font = `500 27px ${TXT}`; c.fillStyle = t.note ? "#e6f7ff" : "#86a6bf";
    const woorden = (t.note || "Nog geen uitleg bij deze trade.").replace(/\s+/g, " ").split(" "); let regel = "", y = 718, n = 0;
    for (const w of woorden) { if (c.measureText(regel + w).width > 540) { if (++n === 3) { regel = regel.trimEnd() + "…"; break; } c.fillText(regel, 44, y); regel = ""; y += 38; } regel += w + " "; }
    c.fillText(regel, 44, y);
  });
}

function Paneel({ t, i, nu, verberg, onKies, onNaar }: { t: KamerTrade; i: number; nu: number; verberg: boolean; onKies: (g: string) => void; onNaar: (i: number) => void }) {
  const dev = useDevice();
  const { x, z, r } = plek(i);
  const kl = UITKOMST[t.uitkomst];
  const tex = useMemo(() => tekenTrade(t, verberg), [t, verberg]);
  useEffect(() => () => tex.dispose(), [tex]);
  const g = useRef<THREE.Group>(null), s = useRef({ o: dev.reduced ? 1 : 0, h: 0, t: i }), [over, setOver] = useState(false);
  const actief = nu === i, licht = useMemo(() => new THREE.Color(kl).multiplyScalar(actief ? 3.2 : 1.5), [kl, actief]);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1), a = s.current; a.t += d;
    // panelen draaien open en komen omhoog zodra je in de buurt komt
    const doel = i - nu < 5 ? 1 : 0;
    a.o += (doel - a.o) * (dev.reduced ? 1 : 1 - Math.exp(-d * 2.6)); a.h += ((actief || over ? 1 : 0) - a.h) * (1 - Math.exp(-d * 6));
    if (!g.current) return;
    g.current.position.set(x, -2.6 * (1 - a.o) + (dev.reduced ? 0 : Math.sin(a.t * 1.1) * 0.02), z);
    g.current.rotation.y = r + (1 - a.o) * (i % 2 ? -1.9 : 1.9) - r * 0.25 * a.h; g.current.scale.setScalar(1 + a.h * 0.045);
  });
  return (
    <group ref={g} position={[x, -2.6, z]}>
      <mesh position={[0, 1.7, 0.026]}
        onPointerOver={(e) => { e.stopPropagation(); setOver(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setOver(false); document.body.style.cursor = ""; }}
        onClick={(e) => { if (e.delta > 8) return; e.stopPropagation(); document.body.style.cursor = ""; if (actief) onKies(t.groep); else onNaar(i); }}>
        <planeGeometry args={[1.75, 2.35]} /><meshBasicMaterial map={tex} transparent color={[0.95, 0.95, 0.95]} />
      </mesh>
      <mesh position={[0, 1.7, 0]}><boxGeometry args={[1.86, 2.46, 0.045]} /><meshStandardMaterial color="#0c1f36" transparent opacity={0.5} roughness={0.04} metalness={0.2} envMapIntensity={1.6} /></mesh>
      {[-0.935, 0.935].map((k) => <mesh key={k} position={[k, 1.7, 0]}><boxGeometry args={[0.012, 2.46, 0.05]} /><meshBasicMaterial color={licht} /></mesh>)}
      <mesh position={[0, 0.49, 0.1]}><boxGeometry args={[1.8, 0.012, 0.012]} /><meshBasicMaterial color={licht} /></mesh>
    </group>
  );
}

// de drie schermen op het bureau: zelfde plek en hoek als in Blender
const HOEK = 0.42, SCHERMEN = [[-0.66, 0.3], [0, 0], [0.66, -0.3]].map(([a, q]) => {
  const c = Math.cos(HOEK), n = Math.sin(HOEK), b = 0.12 - Math.abs(a) * 0.18, r = HOEK + q;
  return { x: -2.75 + a * c - b * n + Math.sin(r) * 0.0165, z: 2.6 - (a * n + b * c) + Math.cos(r) * 0.0165, r };
});

function Camera({ nu, aantal, slinger }: { nu: number; aantal: number; slinger: React.RefObject<number> }) {
  const { camera, size } = useThree(), dev = useDevice();
  const v = useMemo(() => ({ p: new THREE.Vector3(0, 1.72, 7.4), k: new THREE.Vector3(0, 1.5, -6), dp: new THREE.Vector3(), dk: new THREE.Vector3(), t: 0 }), []);
  useFrame((_, ruw) => {
    const dt = Math.min(ruw, 0.1); v.t += dt; smoothPointer(dt); slinger.current *= Math.exp(-dt * 2.5);
    const smal = size.width / size.height < 0.9;
    if (nu < 0 || !aantal) { v.dp.set(0, 1.72, 6.55); v.dk.set(0.05, 1.42, -6); }
    else { const q = plek(nu), n = smal ? 4.1 : 3.45; v.dp.set(q.x * 0.1 - q.x * (smal ? 0 : 0.12), 1.7, q.z + n); v.dk.set(q.x * (smal ? 0.93 : 0.72), 1.6, q.z - (smal ? 0 : 0.5)); }
    const loop = v.dp.distanceTo(v.p) > 0.35 && !dev.reduced ? Math.sin(v.t * 9) * 0.014 : 0;      // lichte stapbeweging
    const k = dev.reduced ? 1 : 1 - Math.exp(-dt * 1.9); v.p.lerp(v.dp, k); v.k.lerp(v.dk, k);
    camera.position.set(v.p.x + pointer.x * 0.12, v.p.y + loop + pointer.y * 0.05, v.p.z);
    camera.lookAt(v.k.x + pointer.x * 0.35 + slinger.current, v.k.y + pointer.y * 0.18, v.k.z);
  });
  return null;
}

export function Binnen({ verdieping, verberg, nu, onNaar, onKies, slinger, onKlaar }: {
  verdieping: Verdieping; verberg: boolean; nu: number; onNaar: (i: number) => void; onKies: (g: string) => void; slinger: React.RefObject<number>; onKlaar?: () => void;
}) {
  const dev = useDevice();
  const t = verdieping.trades, stukken = Math.max(1, Math.ceil(t.length / 2)), hier = Math.floor(Math.max(0, nu) / 2);
  useOmgeving("kamer.hdr");
  useEffect(() => { const x = setTimeout(() => onKlaar?.(), 120); return () => { clearTimeout(x); document.body.style.cursor = ""; }; }, [onKlaar]);
  const lijn = useMemo(() => [...t].reverse(), [t]);
  // beeldschermen op het bureau: totaal, verloop en laatste trades van dit account
  const schermen = useMemo(() => {
    const KOP = LETTER_KOP, plus = "#34d17c", min = "#f87171";
    const basis = (teken: (c: CanvasRenderingContext2D) => void) => maakTextuur(1024, 624, (c) => { const g = c.createLinearGradient(0, 0, 0, 624); g.addColorStop(0, "#0b2243"); g.addColorStop(1, "#050d1b"); c.fillStyle = g; c.fillRect(0, 0, 1024, 624); teken(c); });
    const kop = (c: CanvasRenderingContext2D, x: string) => { c.fillStyle = "#9dc0da"; c.font = `600 34px ${LETTER}`; c.textAlign = "left"; c.fillText(x, 48, 76); };
    return [
      basis((c) => { kop(c, kortAccount(verdieping.naam)); c.fillStyle = verdieping.pnl >= 0 ? plus : min; const som = verberg ? "••••" : fmtSigned(verdieping.pnl); let m = 150; do { c.font = `900 ${m}px ${KOP}`; m -= 4; } while (c.measureText(som).width > 940); c.fillText(som, 40, 290);
        [["TP", verdieping.tp, plus], ["BE", verdieping.be, "#a3b5c9"], ["SL", verdieping.sl, min]].forEach(([n, a, k], i) => { c.fillStyle = k as string; c.font = `900 92px ${KOP}`; c.fillText(String(a), 48 + i * 310, 490); c.fillStyle = "#9dc0da"; c.font = `600 34px ${LETTER}`; c.fillText(n as string, 48 + i * 310, 545); }); }),
      basis((c) => { kop(c, "Verloop"); let s = 0; const r = [0, ...lijn.map((x) => (s += x.pnl_cents))], hi = Math.max(...r, 1), lo = Math.min(...r, 0), X = (i: number) => 48 + (928 * i) / Math.max(1, r.length - 1), Y = (v: number) => 570 - ((v - lo) / (hi - lo)) * 420;
        c.strokeStyle = "rgba(160,215,255,.14)"; c.lineWidth = 2; for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(48, 150 + k * 105); c.lineTo(976, 150 + k * 105); c.stroke(); }
        c.beginPath(); r.forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)))); c.strokeStyle = "#00e5ff"; c.lineWidth = 7; c.lineJoin = "round"; c.stroke(); c.lineTo(976, 570); c.lineTo(48, 570); const f = c.createLinearGradient(0, 150, 0, 570); f.addColorStop(0, "rgba(0,229,255,.34)"); f.addColorStop(1, "rgba(59,130,246,0)"); c.fillStyle = f; c.fill(); }),
      basis((c) => { kop(c, "Laatste trades"); t.slice(0, 6).forEach((x, i) => { const y = 160 + i * 78; c.fillStyle = UITKOMST[x.uitkomst]; c.beginPath(); c.arc(64, y - 12, 11, 0, 7); c.fill(); c.fillStyle = "#e6f7ff"; c.font = `900 42px ${KOP}`; c.textAlign = "left"; c.fillText(((x.instrument ?? "Trade").split(" ")[0] + " " + (x.direction ?? "")).trim(), 100, y); c.fillStyle = UITKOMST[x.uitkomst]; c.textAlign = "right"; c.fillText(verberg ? "••••" : fmtSigned(x.pnl_cents, false), 976, y); }); }),
    ];
  }, [verdieping.naam, verdieping.pnl, verdieping.tp, verdieping.be, verdieping.sl, verberg, lijn, t]);
  useEffect(() => () => schermen.forEach((x) => x.dispose()), [schermen]);
  const ver = dev.low ? 3 : 5, zCam = nu < 0 ? 3 : plek(nu).z;

  return (
    <>
      <Camera nu={nu} aantal={t.length} slinger={slinger} />
      <Stadsgezicht naam={dev.low ? "stad_hoog_klein" : "stad_hoog"} helder={0.85} draai={1.1} />
      {hier <= 1 ? <Model naam="ontvangst" spiegelVloer={!dev.low} /> : null}
      {Array.from({ length: stukken }).map((_, k) => (k >= hier - 1 && k <= hier + ver ? <Model key={k} naam="galerij" z={-k * STUK} spiegelVloer={!dev.low} /> : null))}
      <Model naam="eind" z={-Math.min(stukken, hier + ver + 1) * STUK} />
      {dev.low ? null : <Spiegel b={9.4} d={(ver + 3) * STUK} z={-(hier - 1) * STUK - ((ver + 1) * STUK) / 2 + 3.5} />}
      <mesh position={[-4.72, 2.05, zCam - 10]} rotation-y={Math.PI / 2} raycast={() => null}><planeGeometry args={[60, 4.1]} /><meshStandardMaterial color="#0a1a2c" transparent opacity={0.16} roughness={0.02} metalness={0.9} envMapIntensity={1.4} depthWrite={false} /></mesh>
      {hier <= 1 ? SCHERMEN.map((s, i) => <mesh key={i} position={[s.x, 1.115, s.z]} rotation-y={s.r} raycast={() => null}><planeGeometry args={[0.615, 0.375]} /><meshBasicMaterial map={schermen[i]} color={[1.5, 1.5, 1.5]} /></mesh>) : null}
      {t.map((x, i) => (i >= nu - 2 && i <= nu + 9 ? <Paneel key={x.id} t={x} i={i} nu={nu} verberg={verberg} onKies={onKies} onNaar={onNaar} /> : null))}
    </>
  );
}
