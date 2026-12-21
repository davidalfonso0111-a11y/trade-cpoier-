"use client";
import { Environment, Lightformer, MeshReflectorMaterial } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { fmtDateLong, fmtDuration, fmtSigned, kortAccount } from "@/lib/format";
import { LOCALE } from "@/lib/config";
import { useDevice } from "../three/device";
import { pointer, smoothPointer } from "../three/pointer";
import { Delen, Lijst, maakTextuur, naambord, nachtlucht, ramen, zaad } from "./bouwstenen";
import { UITKOMST, type KamerTrade, type Verdieping } from "./types";

// De verdieping is een lange galerij. Elke trade staat als glazen paneel langs het pad, de nieuwste vooraan.
const B = 9.4, HOOG = 4.1, STAP = 3.5, START = -7.6;      // breedte, hoogte, afstand tussen panelen, eerste paneel
const plek = (i: number) => ({ x: i % 2 ? 2.15 : -2.15, z: START - i * STAP, r: i % 2 ? -0.5 : 0.5 });

function rond(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }

function tekenTrade(t: KamerTrade, verberg: boolean) {
  const kl = UITKOMST[t.uitkomst], KOP = '"Hanken Grotesk Variable", sans-serif', TXT = '"Hanken Grotesk Variable", sans-serif';
  return maakTextuur(640, 860, (c) => {
    const g = c.createLinearGradient(0, 0, 640, 860); g.addColorStop(0, "rgba(38,92,158,.93)"); g.addColorStop(0.5, "rgba(10,32,66,.94)"); g.addColorStop(1, "rgba(16,58,110,.94)");
    c.fillStyle = g; rond(c, 6, 6, 628, 848, 38); c.fill(); c.strokeStyle = "rgba(205,240,255,.6)"; c.lineWidth = 4; c.stroke();
    c.fillStyle = kl; rond(c, 44, 48, 118, 58, 29); c.fill(); c.fillStyle = "#04101f"; c.font = `700 34px ${TXT}`; c.textAlign = "center"; c.fillText(t.uitkomst, 103, 90);
    c.textAlign = "right"; c.fillStyle = "#b9d6ec"; c.font = `500 28px ${TXT}`; c.fillText(new Date(t.exit_time ?? t.trade_date + "T12:00:00").toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short" }), 596, 88);
    c.textAlign = "left"; c.fillStyle = "#fff"; c.font = `450 44px ${KOP}`; c.fillText((t.instrument ?? "Handmatig").split(" ")[0] + (t.direction ? " " + t.direction : ""), 44, 180);
    const bedrag = verberg ? "••••" : fmtSigned(t.pnl_cents, false, true); let m = 116; do { c.font = `300 ${m}px ${KOP}`; m -= 4; } while (c.measureText(bedrag).width > 550);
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
  const actief = nu === i, licht = useMemo(() => new THREE.Color(kl).multiplyScalar(actief ? 2.6 : 1.3), [kl, actief]);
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
      <mesh position={[0, 1.72, 0.035]}
        onPointerOver={(e) => { e.stopPropagation(); setOver(true); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setOver(false); document.body.style.cursor = ""; }}
        onClick={(e) => { if (e.delta > 8) return; e.stopPropagation(); document.body.style.cursor = ""; if (actief) onKies(t.groep); else onNaar(i); }}>
        <planeGeometry args={[1.75, 2.35]} /><meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.72, 0]}><boxGeometry args={[1.86, 2.46, 0.05]} /><meshStandardMaterial color="#a9dcff" transparent opacity={0.3} roughness={0.05} metalness={0.5} /></mesh>
      {[-0.95, 0.95].map((k) => <mesh key={k} position={[k, 1.72, 0]}><boxGeometry args={[0.025, 2.46, 0.07]} /><meshBasicMaterial color={licht} toneMapped={false} /></mesh>)}
      <mesh position={[0, 0.27, 0]}><boxGeometry args={[1.5, 0.42, 0.34]} /><meshStandardMaterial color="#c8dcec" roughness={0.3} metalness={0.3} /></mesh>
      <mesh position={[0, 0.06, 0.19]}><boxGeometry args={[1.5, 0.03, 0.02]} /><meshBasicMaterial color={licht} toneMapped={false} /></mesh>
      <mesh position={[0, 0.012, 0.75]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.95, 32]} /><meshBasicMaterial color={kl} transparent opacity={actief ? 0.22 : 0.08} depthWrite={false} /></mesh>
    </group>
  );
}

// ruimte rond het pad: wanden, plafond, zithoeken, planten. Alleen het stuk rond de bezoeker wordt gebouwd.
function ruimte(van: number, tot: number, eind: number): Lijst {
  const l = new Lijst();
  for (let s = van; s < tot; s++) {
    const z = 2 - s * STAP; if (z < eind - 0.1) break; const m = z - STAP / 2;
    // rechts: houten lamellen met lichtlijnen
    l.blok(B / 2 + 0.1, HOOG / 2, m, 0.2, HOOG, STAP, "#3d2a1f");
    for (let k = 0; k < 9; k++) l.blok(B / 2 - 0.05, HOOG / 2, z - 0.2 - k * 0.39, 0.12, HOOG, 0.13, k % 2 ? "#96683f" : "#835734");
    l.licht(B / 2 - 0.06, HOOG / 2, z - 0.01, 0.05, HOOG, 0.045, "#56c8ff", 1.6).licht(B / 2 - 0.16, 0.06, m, 0.03, 0.05, STAP, "#00e5ff", 1.8);
    // links: raam van vloer tot plafond met zicht op de stad
    l.blok(-B / 2, HOOG / 2, z, 0.16, HOOG, 0.12, "#a9c6dd").blok(-B / 2, HOOG / 2, m, 0.09, HOOG, 0.05, "#a9c6dd").blok(-B / 2, 0.1, m, 0.2, 0.2, STAP, "#c3d9e9").blok(-B / 2, HOOG - 0.1, m, 0.2, 0.2, STAP, "#c3d9e9").blok(-B / 2, 2.75, m, 0.07, 0.04, STAP, "#a9c6dd");
    // plafond
    l.blok(0, HOOG + 0.05, m, B + 0.4, 0.1, STAP, "#24466f");
    for (const x of [-1.05, 1.05]) l.licht(x, HOOG - 0.02, m, 0.07, 0.03, STAP, "#d9f3ff", 2);
    l.blok(0, HOOG - 0.05, z, B, 0.12, 0.16, "#3a628f").licht(-3.6, HOOG - 0.03, m, 0.9, 0.025, 0.9, "#fff0d4", 1.35).licht(3.6, HOOG - 0.03, m, 0.9, 0.025, 0.9, "#fff0d4", 1.35);
    // loper
    l.licht(-1.2, 0.012, m, 0.03, 0.012, STAP, "#2bb4ff", 1.5).licht(1.2, 0.012, m, 0.03, 0.012, STAP, "#2bb4ff", 1.5);
    // aankleding
    const w = Math.abs(s) % 4;
    if (s >= 3) {
      l.plant(-B / 2 + 0.6, 0, z - 0.2, 1.5, s).plant(B / 2 - 0.65, 0, z - 0.2, 1.3, s + 2);
      if (w === 0) l.bank(-3.95, 0, m, 0.9, Math.PI / 2, "#2f66b8").buis(-3.05, 0.2, m, 0.5, 0.4, "#dcebf6");
      if (w === 1) l.bureau(3.75, 0, m, 0.86, -Math.PI / 2, "#35c8ff", 2);
      if (w === 2) { l.blok(3.95, 0.45, m, 0.5, 0.9, 1.9, "#d9e8f4").bol(3.95, 1.07, m - 0.5, 0.34, "#4aa8ff").bol(3.95, 1.03, m + 0.1, 0.26, "#dff4ff").plant(3.95, 0.9, m + 0.65, 0.6, s); }
      if (w === 3) l.bank(3.95, 0, m, 0.9, -Math.PI / 2, "#23528f").plant(-3.9, 0, m, 1.9, s);
      l.buis(w % 2 ? 3.7 : -3.7, HOOG - 0.45, m, 0.02, 0.9, "#a9c4da").lamp(w % 2 ? 3.7 : -3.7, HOOG - 0.98, m, 0.32, "#ffe4b5", 1.7);
    }
  }
  if (van <= 0) {   // ontvangst: tradingdesk links, lounge rechts
    l.bureau(-3.1, 0, -2.6, 1.25, Math.PI / 2 + 0.35, "#39d0ff", 3).mens(-3.5, 0, -4.7, "#5f9be8", 1.72);
    l.blok(3.05, 0.012, -2.7, 2.7, 0.02, 3.3, "#2a5a9c").bank(3.95, 0.02, -2.7, 1.15, -Math.PI / 2, "#3b78d0").blok(2.55, 0.32, -2.7, 0.7, 0.06, 1.3, "#b9cfe0").blok(2.55, 0.16, -2.7, 0.4, 0.3, 0.9, "#8ea9c1").plant(2.55, 0.35, -3, 0.42, 3);
    l.plant(-4, 0, 0.4, 1.9, 1).plant(4, 0, 0.3, 1.9, 2).plant(-4.1, 0, -5.4, 1.7, 4).plant(4.1, 0, -5.4, 1.7, 5);
    for (let k = 0; k < 3; k++) l.buis(2.6, HOOG - 0.5 - k * 0.12, -1.9 - k * 0.75, 0.02, 1 + k * 0.24, "#a9c4da").lamp(2.6, HOOG - 1.1 - k * 0.24, -1.9 - k * 0.75, 0.34, "#ffe4b5", 1.7);
  }
  const zE = eind;
  l.blok(0, HOOG / 2, zE - 0.1, B + 0.4, HOOG, 0.2, "#1c4175").licht(0, 0.08, zE + 0.03, B, 0.05, 0.03, "#00e5ff", 2);
  for (let k = 0; k < 22; k++) l.blok(-B / 2 + 0.25 + k * 0.425, HOOG / 2, zE + 0.02, 0.09, HOOG, 0.06, "#2f5a90");
  return l;
}

function Uitzicht() {
  const g = useRef<THREE.Group>(null), ref = useRef<THREE.InstancedMesh>(null), tex = useMemo(ramen, []);
  const { camera } = useThree(), N = 46;
  useEffect(() => {
    const r = zaad(5), o = new THREE.Object3D(), c = new THREE.Color(), m = ref.current!;
    for (let i = 0; i < N; i++) { const h = 9 + r() * 20; o.position.set(-15 - r() * 34, h / 2 - 15, 14 - (i / N) * 100 + r() * 4); o.scale.set(3 + r() * 4, h, 3 + r() * 4); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(0.58, 0.4, 0.55 + r() * 0.35)); }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
    return () => tex.dispose();
  }, [tex]);
  // de stad schuift traag mee, zodat het uitzicht nooit ophoudt
  useFrame(() => { if (g.current) g.current.position.z = camera.position.z * 0.86; });
  return <group ref={g}><instancedMesh ref={ref} args={[undefined, undefined, N]} raycast={() => null} frustumCulled={false}><boxGeometry /><meshBasicMaterial map={tex} fog={false} /></instancedMesh></group>;
}

function Camera({ nu, aantal, slinger }: { nu: number; aantal: number; slinger: React.RefObject<number> }) {
  const { camera, size } = useThree(), dev = useDevice();
  const v = useMemo(() => ({ p: new THREE.Vector3(0, 1.75, 5.2), k: new THREE.Vector3(0, 1.75, -6), dp: new THREE.Vector3(), dk: new THREE.Vector3(), t: 0 }), []);
  useFrame((_, ruw) => {
    const dt = Math.min(ruw, 0.1); v.t += dt; smoothPointer(dt); slinger.current *= Math.exp(-dt * 2.5);
    const smal = size.width / size.height < 0.9;
    if (nu < 0 || !aantal) { v.dp.set(0, 1.78, smal ? 5 : 3.7); v.dk.set(0, 1.62, -9); }
    else { const q = plek(nu), n = smal ? 4.1 : 3.45; v.dp.set(q.x * 0.1 - q.x * (smal ? 0 : 0.12), 1.7, q.z + n); v.dk.set(q.x * (smal ? 0.93 : 0.72), 1.6, q.z - (smal ? 0 : 0.5)); }
    const loop = v.dp.distanceTo(v.p) > 0.35 && !dev.reduced ? Math.sin(v.t * 9) * 0.014 : 0;      // lichte stapbeweging
    const k = dev.reduced ? 1 : 1 - Math.exp(-dt * 1.9); v.p.lerp(v.dp, k); v.k.lerp(v.dk, k);
    camera.position.set(v.p.x + pointer.x * 0.12, v.p.y + loop + pointer.y * 0.05, v.p.z);
    camera.lookAt(v.k.x + pointer.x * 0.35 + slinger.current, v.k.y + pointer.y * 0.18, v.k.z);
  });
  return null;
}

export function Binnen({ verdieping, verberg, nu, onNaar, onKies, slinger }: {
  verdieping: Verdieping; verberg: boolean; nu: number; onNaar: (i: number) => void; onKies: (g: string) => void; slinger: React.RefObject<number>;
}) {
  const dev = useDevice();
  const t = verdieping.trades, eind = START - Math.max(1, t.length) * STAP - 1.5;
  const blok = Math.floor(Math.max(0, nu) / 3) * 3;                       // per drie stappen bijbouwen
  const tot = blok + (dev.low ? 9 : 13);
  const l = useMemo(() => ruimte(blok < 2 ? -2 : blok - 1, tot, eind), [blok, tot, eind]);
  const lucht = useMemo(nachtlucht, []), bord = useMemo(naambord, []);
  useEffect(() => () => { lucht.dispose(); bord.dispose(); document.body.style.cursor = ""; }, [lucht, bord]);
  const lijn = [...t].reverse();
  const dagen = lijn.length ? `${fmtDateLong(lijn[0].trade_date)} tot ${fmtDateLong(lijn[lijn.length - 1].trade_date)}` : "";
  // groot scherm achter de ontvangst: het verloop van dit account
  const scherm = useMemo(() => maakTextuur(1280, 560, (c) => {
    const KOP = '"Hanken Grotesk Variable", sans-serif', TXT = '"Hanken Grotesk Variable", sans-serif';
    const g = c.createLinearGradient(0, 0, 1280, 560); g.addColorStop(0, "#0c2f5e"); g.addColorStop(1, "#061426"); c.fillStyle = g; c.fillRect(0, 0, 1280, 560);
    c.fillStyle = "#fff"; c.font = `450 60px ${KOP}`; c.fillText(kortAccount(verdieping.naam), 56, 96);
    c.fillStyle = "#a9c8de"; c.font = `500 28px ${TXT}`; c.fillText(dagen || "Nog geen trades in deze periode", 56, 140);
    c.textAlign = "right"; c.fillStyle = verdieping.pnl > 0 ? "#34d17c" : verdieping.pnl < 0 ? "#f87171" : "#a3b5c9"; c.font = `300 96px ${KOP}`; c.fillText(verberg ? "••••" : fmtSigned(verdieping.pnl, false, true), 1224, 112); c.textAlign = "left";
    let s = 0; const r = [0, ...lijn.map((x) => (s += x.pnl_cents))]; const hi = Math.max(...r, 1), lo = Math.min(...r, 0), X = (i: number) => 56 + (1168 * i) / Math.max(1, r.length - 1), Y = (v: number) => 500 - ((v - lo) / (hi - lo)) * 300;
    c.strokeStyle = "rgba(170,220,255,.3)"; c.lineWidth = 2; c.beginPath(); c.moveTo(56, Y(0)); c.lineTo(1224, Y(0)); c.stroke();
    c.beginPath(); r.forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)))); c.strokeStyle = "#00e5ff"; c.lineWidth = 7; c.lineJoin = "round"; c.shadowColor = "#00e5ff"; c.shadowBlur = 22; c.stroke(); c.shadowBlur = 0;
    c.lineTo(1224, Y(0)); c.lineTo(56, Y(0)); const f = c.createLinearGradient(0, 180, 0, 520); f.addColorStop(0, "rgba(0,229,255,.35)"); f.addColorStop(1, "rgba(59,130,246,0)"); c.fillStyle = f; c.fill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [verdieping.naam, verdieping.pnl, t.length, verberg]);
  useEffect(() => () => scherm.dispose(), [scherm]);
  const zCam = nu < 0 ? 0 : plek(nu).z;

  return (
    <>
      <fog attach="fog" args={["#0d2c52", 13, 40]} />
      <mesh scale={90} position={[0, 0, zCam]}><sphereGeometry args={[1, 24, 16]} /><meshBasicMaterial map={lucht} side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
      <hemisphereLight args={["#e3f3ff", "#2d5b95", 1.25]} />
      <directionalLight position={[-6, 5, zCam + 6]} intensity={0.9} color="#a9d8ff" />
      <pointLight position={[-2.6, 3, zCam + 1]} intensity={9} distance={9} color="#ffe6c0" /><pointLight position={[2.6, 3, zCam - 3]} intensity={9} distance={9} color="#ffe6c0" />
      <Environment resolution={dev.low ? 64 : 128} frames={1}>
        <color attach="background" args={["#16355f"]} />
        <Lightformer intensity={3} color="#dff4ff" position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[3, 14, 1]} />
        <Lightformer intensity={1.6} color="#4aa8ff" position={[-6, 1, 0]} rotation-y={Math.PI / 2} scale={[12, 5, 1]} />
      </Environment>
      <Camera nu={nu} aantal={t.length} slinger={slinger} />
      <Uitzicht />
      <Delen lijst={l} />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, zCam - 14]}>
        <planeGeometry args={[B, 64]} />
        {dev.low ? <meshStandardMaterial color="#3d6595" roughness={0.18} metalness={0.45} /> :
          <MeshReflectorMaterial resolution={512} mirror={0.45} mixBlur={6} mixStrength={2.2} blur={[260, 60]} roughness={0.55} depthScale={0.6} minDepthThreshold={0.4} maxDepthThreshold={1.3} color="#24476f" metalness={0.4} />}
      </mesh>
      <mesh position={[-B / 2, HOOG / 2, zCam - 12]} rotation-y={Math.PI / 2} raycast={() => null}><planeGeometry args={[56, HOOG]} /><meshStandardMaterial color="#9fd6ff" transparent opacity={0.09} roughness={0.03} metalness={0.7} depthWrite={false} /></mesh>
      {/* scherm hangt aan het plafond boven de ingang van de galerij */}
      <group position={[0, 3.32, -3.2]} scale={0.88}><mesh position={[0, 0, -0.04]}><boxGeometry args={[3.9, 1.78, 0.06]} /><meshStandardMaterial color="#cfe3f2" metalness={0.5} roughness={0.25} /></mesh><mesh><planeGeometry args={[3.78, 1.654]} /><meshBasicMaterial map={scherm} toneMapped={false} /></mesh></group>
      <mesh position={[0, 2.5, eind + 0.12]}><planeGeometry args={[5.2, 1.3]} /><meshBasicMaterial map={bord} transparent toneMapped={false} color={[1.4, 1.7, 1.9]} /></mesh>
      {/* voorbij het gebouwde stuk: egale diepte in plaats van een gat */}
      {2 - tot * STAP > eind ? <mesh position={[0, HOOG / 2, 2 - tot * STAP]}><planeGeometry args={[B + 1, HOOG + 0.4]} /><meshBasicMaterial color="#0d2c52" fog={false} /></mesh> : null}
      {t.map((x, i) => (i >= nu - 2 && i <= nu + 9 ? <Paneel key={x.id} t={x} i={i} nu={nu} verberg={verberg} onKies={onKies} onNaar={onNaar} /> : null))}
    </>
  );
}
