"use client";
import { Lightformer, Environment } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useDevice } from "../three/device";
import { pointer, smoothPointer } from "../three/pointer";
import { Delen, Lijst, naambord, nachtlucht, ramen, zaad } from "./bouwstenen";
import type { Verdieping } from "./types";

export const H = 1.7, W = 7, D = 5;      // hoogte, breedte en diepte van een verdieping
const PLAAG = 6;                         // zoveel verdiepingen heeft de toren minstens; de rest is nog vrij

export function indeling(n: number) { const totaal = Math.max(PLAAG, n + 2); return { totaal, eerste: totaal - n }; }
const kleurVan = (v: Verdieping) => (v.pnl > 0 ? "#34d17c" : v.pnl < 0 ? "#f87171" : "#67d8ff");

function torenDelen(vd: Verdieping[], compact: boolean): Lijst {
  const l = new Lijst(), r = zaad(41), { totaal, eerste } = indeling(vd.length);
  for (let i = 0; i < totaal; i++) {
    const y = i * H, acc = i >= eerste ? vd[i - eerste] : null, zij = i % 2 ? 1 : -1;
    // vloerplaat met lichtlijn
    l.blok(0, y, 0, W + 0.5, 0.13, D + 0.5, acc || i === 0 ? "#c9d9e6" : "#7f9cba");
    const lk = acc ? kleurVan(acc) : "#4d8fd6", lf = acc ? 2.2 : 0.7;
    l.licht(0, y - 0.075, D / 2 + 0.25, W + 0.5, 0.035, 0.03, lk, lf).licht(0, y - 0.075, -D / 2 - 0.25, W + 0.5, 0.035, 0.03, lk, lf);
    l.licht(W / 2 + 0.25, y - 0.075, 0, 0.03, 0.035, D + 0.5, lk, lf).licht(-W / 2 - 0.25, y - 0.075, 0, 0.03, 0.035, D + 0.5, lk, lf);
    // kern met liftdeuren en wandlicht
    l.blok(0, y + H / 2, -0.95, 3.1, H - 0.14, 1.5, acc ? "#b98a5e" : "#182b49");
    for (let k = 0; k < 7; k++) l.blok(-1.4 + k * 0.467, y + H / 2, -0.18, 0.05, H - 0.2, 0.05, acc ? "#8a5f3c" : "#24395c");
    // stijlen in de gevel
    for (let k = 0; k <= 6; k++) { const x = -W / 2 + (W / 6) * k; for (const z of [D / 2, -D / 2]) l.blok(x, y + H / 2, z, k % 6 ? 0.035 : 0.11, H - 0.12, 0.07, "#8fb2cf"); }
    for (let k = 1; k < 4; k++) { const z = -D / 2 + (D / 4) * k; for (const x of [W / 2, -W / 2]) l.blok(x, y + H / 2, z, 0.07, H - 0.12, 0.035, "#8fb2cf"); }
    l.blok(0, y + H * 0.8, D / 2, W, 0.03, 0.06, "#8fb2cf");

    if (i === 0) {                                  // lobby
      l.blok(0, 0.4, 0.75, 2.6, 0.62, 0.5, "#e8f3fb").licht(0, 0.28, 1.02, 2.5, 0.06, 0.02, "#00e5ff", 2.4);
      l.licht(0, H - 0.1, 1, 5.6, 0.03, 0.16, "#fff1d6", 1.7).licht(0, H - 0.1, 1.9, 5.6, 0.03, 0.16, "#fff1d6", 1.7);
      l.bank(-2.4, 0.07, 1.3, 0.6, 0.5, "#2c5fae").bank(2.4, 0.07, 1.3, 0.6, -0.5, "#2c5fae").plant(-1.4, 0.07, 2.1, 0.9, 1).plant(1.4, 0.07, 2.1, 0.9, 2);
      l.mens(0, 0.07, 0.35, "#f1f6fb", 0.95).mens(-0.7, 0.07, 1.7, "#3b82f6", 0.95);
      l.blok(0, H - 0.05, D / 2 + 1, 3.4, 0.1, 2, "#d7e7f4").licht(0, H - 0.12, D / 2 + 1.95, 3.4, 0.05, 0.05, "#00e5ff", 2.4).buis(-1.5, H / 2, D / 2 + 1.8, 0.1, H, "#c3d6e6").buis(1.5, H / 2, D / 2 + 1.8, 0.1, H, "#c3d6e6");
      continue;
    }
    if (acc) l.blok(0, y + 0.075, 0, W - 0.12, 0.02, D - 0.12, "#a87a50");
    else l.blok(0, y + 0.075, 0, W - 0.12, 0.02, D - 0.12, "#1f3355");
    if (acc) {                                      // accountverdieping: volop in gebruik
      l.licht(-1.9, y + H - 0.1, 1.1, 2.5, 0.025, 0.12, "#fff0d2", 1.9).licht(1.9, y + H - 0.1, 1.1, 2.5, 0.025, 0.12, "#fff0d2", 1.9).licht(-2.7, y + H - 0.1, -1, 0.12, 0.025, 2.2, "#fff0d2", 1.6).licht(2.7, y + H - 0.1, -1, 0.12, 0.025, 2.2, "#fff0d2", 1.6);
      l.bureau(zij * 2.35, y + 0.07, 0.95, 0.72, Math.PI, "#35c8ff", 3).bureau(zij * 0.8, y + 0.07, 0.95, 0.72, Math.PI, kleurVan(acc), 2);
      l.bank(-zij * 2.1, y + 0.07, 0.65, 0.68, 0, "#2f66b8").blok(-zij * 2.1, y + 0.2, 1.5, 0.8, 0.05, 0.42, "#dcebf6").blok(-zij * 2.1, y + 0.12, 1.5, 0.5, 0.12, 0.25, "#7d93ab").blok(-zij * 2.1, y + 0.075, 1.35, 1.9, 0.012, 1.4, "#214b86");
      l.plant(-3.1, y + 0.07, 2, 0.86, i).plant(3.1, y + 0.07, 2, 0.86, i + 1).plant(-3, y + 0.07, -2, 0.9, i + 2).plant(3, y + 0.07, -2, 0.9, i + 3);
      l.bureau(-2.6, y + 0.07, -1.5, 0.66, 0, "#35c8ff", 2).bureau(2.6, y + 0.07, -1.5, 0.66, 0, "#35c8ff", 2);
      for (let k = 0; k < 3; k++) l.buis(-zij * (1.6 + k * 0.5), y + H - 0.32, 1.45, 0.012, 0.42, "#9fb6ca").lamp(-zij * (1.6 + k * 0.5), y + H - 0.55, 1.45, 0.15, "#ffe2b0", 2.2);
      l.licht(zij * 1.55, y + 1.03, -0.12, 2, 0.02, 0.02, "#00e5ff", 1.8);
      l.mens(zij * 1.55, y + 0.07, 1.6, ["#e8f3fb", "#3b82f6", "#7dd3fc"][i % 3], 0.92);
    } else {                                        // vrije verdieping: casco, zacht verlicht
      l.licht(0, y + H - 0.1, 0.7, 4.4, 0.02, 0.06, "#7fb6ea", 0.75);
      l.blok(-2 + r(), y + 0.25, 1, 0.6, 0.36, 0.5, "#38527a").blok(1.6 + r(), y + 0.2, 1.2, 0.9, 0.26, 0.5, "#314a70").plant(3, y + 0.07, 1.9, 0.7, i);
      for (let k = 0; k < 4; k++) if (r() > 0.4) l.blok(-2.6 + k * 1.75, y + H * 0.72, D / 2 - 0.08, 1.55, H * 0.42, 0.02, "#28456e");
    }
    // balkon met groen
    if (i > 0) {
      const bx = zij * 1.75, bz = D / 2 + 0.78;
      l.blok(bx, y, bz, 3.2, 0.1, 1.1, "#d2e2ef").licht(bx, y - 0.06, bz + 0.54, 3.2, 0.025, 0.02, lk, lf);
      l.blok(bx, y + 0.56, bz + 0.52, 3.2, 0.035, 0.05, "#e4f1fa").blok(bx - 1.58, y + 0.3, bz + 0.52, 0.04, 0.5, 0.04, "#a9c4da").blok(bx + 1.58, y + 0.3, bz + 0.52, 0.04, 0.5, 0.04, "#a9c4da");
      l.blok(bx, y + 0.17, bz + 0.36, 2.9, 0.2, 0.2, "#dbe8f2");
      for (let k = 0; k < 9; k++) l.bol(bx - 1.32 + k * 0.33, y + 0.34 + (k % 3) * 0.05, bz + 0.36, 0.32, ["#1f7a5c", "#2a9270", "#3aa57f"][k % 3]);
      if (i % 3 === 0) l.blok(bx - 0.7, y + 0.22, bz - 0.08, 0.42, 0.06, 0.42, "#5b8fd0").blok(bx - 0.7, y + 0.42, bz - 0.27, 0.42, 0.38, 0.05, "#5b8fd0").mens(bx + 0.6, y + 0.05, bz - 0.05, "#dbeafe", 0.92);
    }
  }
  // daktuin
  const top = totaal * H;
  l.blok(0, top, 0, W + 0.7, 0.18, D + 0.7, "#d5e5f1").licht(0, top - 0.1, D / 2 + 0.35, W + 0.7, 0.05, 0.03, "#00e5ff", 2.4).licht(W / 2 + 0.35, top - 0.1, 0, 0.03, 0.05, D + 0.7, "#00e5ff", 2.4);
  l.blok(1.5, top + 0.12, 1.1, 3, 0.1, 1.5, "#eaf4fb").licht(1.5, top + 0.18, 1.1, 2.75, 0.02, 1.25, "#16b9e6", 1.1);
  l.blok(-0.2, top + 0.62, -1.4, 3.6, 1.1, 1.5, "#7393b6").blok(-0.2, top + 1.2, -1.4, 3.9, 0.08, 1.8, "#dcebf6").licht(-0.2, top + 0.62, -0.63, 3.2, 0.8, 0.02, "#ffe0ac", 0.75);
  for (let k = 0; k < 6; k++) l.blok(-1.7 + k * 0.6, top + 0.62, -0.61, 0.05, 0.9, 0.03, "#48658a");
  l.boom(-2.7, top + 0.08, 1.3, 1.5, 1).boom(-3, top + 0.08, -1.2, 1.3, 2).boom(3, top + 0.08, -1.3, 1.6, 3).plant(-1.6, top + 0.08, 1.9, 0.7, 3).plant(-0.4, top + 0.08, 2, 0.6, 4);
  l.bank(-1.6, top + 0.08, 0.7, 0.6, 0, "#3d7bd0").mens(-0.6, top + 0.08, 1, "#e8f3fb", 0.9).mens(-0.25, top + 0.08, 1.15, "#3b82f6", 0.86);
  l.buis(2.3, top + 1.6, -1.6, 0.06, 3.1, "#c9dcea").lamp(2.3, top + 3.2, -1.6, 0.15, "#ff5a5a", 3);

  // plein
  for (let k = 0; k < 13; k++) { const a = (k / 13) * Math.PI * 2 + 0.25, R = 8.4 + (k % 3) * 1.1; if (Math.sin(a) > 0.86) continue; l.boom(Math.cos(a) * R, 0, Math.sin(a) * R, 1.9 + (k % 4) * 0.3, k).blok(Math.cos(a) * R, 0.06, Math.sin(a) * R, 0.9, 0.12, 0.9, "#9db8cd"); }
  for (const x of [-5.6, 5.6]) { l.blok(x, 0.08, 4.2, 2.6, 0.16, 5, "#9db8cd").licht(x, 0.165, 4.2, 2.3, 0.02, 4.7, "#0a7fae", 0.8).licht(x - Math.sign(x) * 1.33, 0.1, 4.2, 0.03, 0.05, 5, "#00e5ff", 2.2); }
  for (let k = 0; k < 6; k++) for (const x of [-2.6, 2.6]) { const z = 4.4 + k * 1.7; l.buis(x, 0.55, z, 0.05, 1.1, "#7f97ae").lamp(x, 1.16, z, 0.16, "#fff0cf", 2.2); }
  for (let k = 0; k < 9; k++) l.licht(0, 0.012, 4.6 + k * 1.15, 3.6, 0.012, 0.04, "#2c6cb5", 0.8);
  [[-1.2, 6.6, "#3b82f6"], [-0.8, 6.8, "#f1f5f9"], [1.4, 8.6, "#fda4af"], [0.6, 11, "#7dd3fc"], [-1.7, 9.7, "#e2e8f0"]].forEach(([x, z, k]) => l.mens(x as number, 0, z as number, k as string, 0.95));
  if (!compact) for (let k = 0; k < 22; k++) { const a = r() * 6.28, R = 11 + r() * 2.4; l.bol(Math.cos(a) * R, 0.16, Math.sin(a) * R, 0.5 + r() * 0.5, "#17604a"); }
  return l;
}

function Stad({ aantal }: { aantal: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tex = useMemo(ramen, []);
  useEffect(() => {
    const r = zaad(9), o = new THREE.Object3D(), c = new THREE.Color(), m = ref.current!;
    for (let i = 0; i < aantal; i++) {
      const a = r() * Math.PI * 2, R = 41 + r() * 36, h = 5 + r() * r() * 30 + (R > 58 ? 7 : 0);
      o.position.set(Math.cos(a) * R, h / 2 - 0.1, Math.sin(a) * R); o.rotation.y = Math.round(r() * 3) * 0.42; o.scale.set(4 + r() * 5, h, 4 + r() * 5); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setHSL(0.57 + r() * 0.06, 0.45, 0.45 + r() * 0.35));
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere();
    return () => tex.dispose();
  }, [aantal, tex]);
  return <instancedMesh ref={ref} args={[undefined, undefined, aantal]} raycast={() => null}><boxGeometry /><meshBasicMaterial map={tex} /></instancedMesh>;
}

// auto's met koplampen en achterlichten rond het plein
function Verkeer({ n }: { n: number }) {
  const ref = useRef<THREE.Group>(null), t = useRef(0), dev = useDevice();
  useFrame((_, dt) => {
    t.current += dev.reduced ? 0 : Math.min(dt, 0.1);
    ref.current?.children.forEach((g, i) => {
      const om = i % 2 ? 1 : -1, R = om > 0 ? 16.4 : 14.9, a = i * 2.399 + om * t.current * (0.1 + (i % 4) * 0.014);
      g.position.set(Math.cos(a) * R, 0.2, Math.sin(a) * R); g.rotation.y = -a + (om > 0 ? 0 : Math.PI);
    });
  });
  return (
    <group ref={ref}>{Array.from({ length: n }).map((_, i) => (
      <group key={i}>
        <mesh><boxGeometry args={[0.62, 0.26, 1.35]} /><meshStandardMaterial color={["#dce9f5", "#2c5fae", "#0f1d35", "#8fb2cf"][i % 4]} metalness={0.5} roughness={0.3} /></mesh>
        <mesh position={[0, 0.22, -0.05]}><boxGeometry args={[0.52, 0.2, 0.7]} /><meshStandardMaterial color="#0b1c33" metalness={0.6} roughness={0.15} /></mesh>
        <mesh position={[0, 0, 0.69]}><boxGeometry args={[0.52, 0.07, 0.02]} /><meshBasicMaterial color={[2.6, 2.4, 1.9]} toneMapped={false} /></mesh>
        <mesh position={[0, 0, -0.69]}><boxGeometry args={[0.52, 0.06, 0.02]} /><meshBasicMaterial color={[2.6, 0.25, 0.25]} toneMapped={false} /></mesh>
      </group>
    ))}</group>
  );
}

function Lift({ hoogte, doel }: { hoogte: number; doel: number }) {
  const cab = useRef<THREE.Group>(null), st = useRef({ d: 2, w: 0 }), dev = useDevice();
  const x = -W / 2 - 0.85;
  useFrame((_, dt) => {
    const s = st.current, g = cab.current; if (!g) return;
    if (doel >= 0) s.d = doel; else if (Math.abs(g.position.y - (s.d * H + H / 2)) < 0.03) { s.w += dt; if (s.w > 1.6) { s.w = 0; s.d = Math.floor(Math.random() * hoogte); } }
    g.position.y += Math.max(-dt * 2.6, Math.min(dt * 2.6, (s.d * H + H / 2 - g.position.y) * (dev.reduced ? 0 : 1)));
  });
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, (hoogte * H) / 2 + 0.3, 0]} raycast={() => null}><boxGeometry args={[1.15, hoogte * H + 0.6, 1.3]} /><meshStandardMaterial color="#9bd4ff" transparent opacity={0.16} roughness={0.05} metalness={0.3} depthWrite={false} /></mesh>
      {[-0.56, 0.56].flatMap((a) => [-0.64, 0.64].map((b) => <mesh key={a + "" + b} position={[a, (hoogte * H) / 2 + 0.3, b]}><boxGeometry args={[0.06, hoogte * H + 0.6, 0.06]} /><meshStandardMaterial color="#b9d3e6" /></mesh>))}
      <group ref={cab} position={[0, H / 2, 0]}>
        <mesh><boxGeometry args={[0.92, 1.25, 1.05]} /><meshBasicMaterial color={[0.75, 1.15, 1.5]} transparent opacity={0.55} toneMapped={false} /></mesh>
        <mesh position={[0, 0.62, 0]}><boxGeometry args={[0.98, 0.06, 1.1]} /><meshBasicMaterial color={[2.6, 2.4, 2]} toneMapped={false} /></mesh>
        <mesh position={[0, -0.12, 0]}><cylinderGeometry args={[0.13, 0.13, 0.85, 10]} /><meshStandardMaterial color="#1d3c70" /></mesh>
      </group>
    </group>
  );
}

function Camera({ sel, totaal, compact, hoek }: { sel: number; totaal: number; compact: boolean; hoek: React.RefObject<number> }) {
  const { camera, size } = useThree();
  const dev = useDevice();
  const v = useMemo(() => ({ dp: new THREE.Vector3(), dk: new THREE.Vector3(), pos: new THREE.Vector3(15, 3, 21), kijk: new THREE.Vector3(0, 3, 0), t: 0, eerst: true }), []);
  useFrame((_, ruwDt) => {
    const dt = Math.min(ruwDt, 0.1); v.t += dt; smoothPointer(dt);
    const top = totaal * H, smal = size.width / size.height < 0.95;
    if (sel < 0) {
      const a = 0.42 + hoek.current + (dev.reduced ? 0 : Math.sin(v.t * 0.16) * 0.12) + pointer.x * 0.1;
      const R = (top * 1.32 + 7.5) * (smal ? 1.32 : compact ? 1.34 : 1);
      const mid = top * 0.52;
      v.dp.set(Math.sin(a) * R, mid + 2.1 + pointer.y * 0.7, Math.cos(a) * R);
      // de toren staat iets links, zodat de namen rechts passen
      const s = smal ? 1.5 : compact ? 1.2 : 1.6; v.dk.set(Math.cos(a) * s, mid + 0.2, -Math.sin(a) * s);
    } else { v.dp.set(0.2, sel * H + 0.95, D / 2 + 1.9); v.dk.set(0, sel * H + 0.8, 0); }
    const k = dev.reduced || v.eerst && compact ? 1 : 1 - Math.exp(-dt * (sel < 0 ? 1.9 : 2.6)); v.eerst = false;
    v.pos.lerp(v.dp, k); v.kijk.lerp(v.dk, k);
    camera.position.copy(v.pos); camera.lookAt(v.kijk);
  });
  return null;
}

// houdt de naambordjes (gewone HTML over het beeld) op hun verdieping
function Bordjes({ vak, eerste }: { vak: React.RefObject<HTMLDivElement | null>; eerste: number }) {
  const { camera, size } = useThree(), v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const el = vak.current; if (!el) return;
    camera.updateMatrixWorld();
    Array.from(el.children).forEach((c, k) => {
      const y = (eerste + k) * H + H / 2;
      // kies de voorste hoek die het meest rechts op het scherm staat
      let best = -Infinity, by = 0;
      for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) { v.set(x, y, z).project(camera); if (v.x > best) { best = v.x; by = v.y; } }
      const b = (c as HTMLElement).offsetWidth, px = Math.min(size.width - b - 8, ((best + 1) / 2) * size.width + 12);
      (c as HTMLElement).style.transform = `translate(${px.toFixed(1)}px, ${(((1 - by) / 2) * size.height - 20).toFixed(1)}px)`;
      (c as HTMLElement).style.opacity = "1";
    });
  });
  return null;
}

export function Buiten({ verdiepingen, sel, onPick, compact = false, hoek, over, setOver, bordjes }: {
  verdiepingen: Verdieping[]; sel: number; onPick: (i: number) => void; compact?: boolean; hoek: React.RefObject<number>;
  over: number; setOver: (i: number) => void; bordjes: React.RefObject<HTMLDivElement | null>;
}) {
  const dev = useDevice();
  const { totaal, eerste } = indeling(verdiepingen.length);
  // alleen opnieuw bouwen als een account van winst naar verlies wisselt, niet bij elke cent
  const sleutel = verdiepingen.map((v) => v.naam + Math.sign(v.pnl)).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const toren = useMemo(() => torenDelen(verdiepingen, compact), [sleutel, compact]);
  const lucht = useMemo(nachtlucht, []), bord = useMemo(naambord, []);
  useEffect(() => () => { lucht.dispose(); bord.dispose(); document.body.style.cursor = ""; }, [lucht, bord]);
  const top = totaal * H;
  return (
    <>
      <fog attach="fog" args={["#0a2340", 34, 104]} />
      <mesh scale={140}><sphereGeometry args={[1, 24, 16]} /><meshBasicMaterial map={lucht} side={THREE.BackSide} fog={false} depthWrite={false} /></mesh>
      <hemisphereLight args={["#bfe3ff", "#12305c", 1.5]} />
      <directionalLight position={[9, 14, 12]} intensity={1.7} color="#cfe9ff" />
      <Environment resolution={dev.low ? 64 : 128} frames={1}>
        <color attach="background" args={["#0a1c36"]} />
        <Lightformer form="rect" intensity={3} color="#9fd8ff" position={[0, 5, 9]} scale={[14, 3, 1]} />
        <Lightformer form="rect" intensity={2.4} color="#3b82f6" position={[-9, 2, 0]} rotation-y={Math.PI / 2} scale={[12, 6, 1]} />
        <Lightformer form="rect" intensity={2} color="#c9f3ff" position={[9, 4, 2]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
      </Environment>
      <Camera sel={sel} totaal={totaal} compact={compact} hoek={hoek} />
      <Bordjes vak={bordjes} eerste={eerste} />
      <Stad aantal={dev.low ? 90 : 160} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.03, 0]}><circleGeometry args={[110, 48]} /><meshStandardMaterial color="#0d2644" roughness={0.42} metalness={0.45} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.015, 0]}><circleGeometry args={[13.8, 64]} /><meshStandardMaterial color="#5f7f9f" roughness={0.3} metalness={0.3} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]}><ringGeometry args={[14, 17.3, 72]} /><meshStandardMaterial color="#16263c" roughness={0.6} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}><ringGeometry args={[15.62, 15.68, 72]} /><meshBasicMaterial color="#9fc3e2" /></mesh>
      <Verkeer n={dev.low ? 7 : 14} />
      <Delen lijst={toren} />
      <Lift hoogte={totaal} doel={sel} />
      <mesh position={[-0.2, top + 1.75, -0.72]}><planeGeometry args={[4, 1]} /><meshBasicMaterial map={bord} color={[1.5, 1.8, 2]} transparent toneMapped={false} side={THREE.DoubleSide} /></mesh>
      {Array.from({ length: totaal }).map((_, i) => {
        const k = i - eerste, acc = k >= 0 ? verdiepingen[k] : null, aan = over === i;
        return (
          <group key={i} position={[0, i * H, 0]}>
            <mesh position={[0, H / 2 + 0.02, 0]} renderOrder={2}
              onPointerOver={acc ? (e) => { e.stopPropagation(); setOver(i); document.body.style.cursor = "pointer"; } : undefined}
              onPointerOut={acc ? () => { setOver(-1); document.body.style.cursor = ""; } : undefined}
              onClick={acc ? (e) => { if (e.delta > 6) return; e.stopPropagation(); document.body.style.cursor = ""; onPick(k); } : undefined}>
              <boxGeometry args={[W, H - 0.12, D]} />
              <meshStandardMaterial color={aan ? "#bfeaff" : acc ? "#8fcaf5" : "#3f78b8"} transparent opacity={aan ? 0.26 : acc ? 0.09 : 0.3} roughness={0.04} metalness={0.55} envMapIntensity={1.5} depthWrite={false} emissive="#1d8fff" emissiveIntensity={aan ? 0.35 : 0} />
            </mesh>
            {acc && !dev.low && k < 6 ? <pointLight position={[0, H * 0.72, 1.7]} intensity={11} distance={5.4} color="#ffca86" /> : null}
          </group>
        );
      })}
    </>
  );
}
