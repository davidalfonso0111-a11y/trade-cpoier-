"use client";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useDevice } from "../three/device";
import { pointer, smoothPointer } from "../three/pointer";
import { Model, Spiegel, Waterloop, Stadsgezicht, useOmgeving } from "./echt";
import type { Verdieping } from "./types";

export const H = 1.7, W = 7, D = 5;      // één verdieping; 1 eenheid = 2 meter in het Blender-model
const PLAAG = 6;                         // zoveel verdiepingen heeft de toren minstens; de rest is nog vrij

export function indeling(n: number) { const totaal = Math.max(PLAAG, n + 2); return { totaal, eerste: totaal - n }; }
const kleurVan = (v: Verdieping): [number, number, number] => (v.pnl > 0 ? [0.35, 3.2, 1.1] : v.pnl < 0 ? [3.6, 0.5, 0.45] : [0.7, 2.2, 3.4]);

// auto's op de ring rond het plein
function Verkeer({ n }: { n: number }) {
  const { scene } = useGLTF("/gebouw/auto.glb", false, true);
  const ref = useRef<THREE.Group>(null), t = useRef(0), dev = useDevice();
  const wagens = useMemo(() => Array.from({ length: n }).map((_, i) => {
    const k = scene.clone(true), lak = new THREE.Color(["#0b0e14", "#e4e9ef", "#17386f", "#2b2f36"][i % 4]);
    k.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; m.raycast = () => {};
      const naam = (m.material as THREE.Material).name;
      m.material = /headlight/i.test(naam) ? new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7) }) : /brakelight|taillight/i.test(naam) ? new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.25, 0.2) })
        : new THREE.MeshStandardMaterial(/paint|color|body/i.test(naam) ? { color: lak, metalness: 0.55, roughness: 0.22, envMapIntensity: 1.5 } : /glass|window/i.test(naam) ? { color: "#05080c", metalness: 0.9, roughness: 0.05, envMapIntensity: 1.6 } : { color: "#0c0d10", metalness: 0.3, roughness: 0.6 });
    });
    return k;
  }), [scene, n]);
  useFrame((_, dt) => {
    t.current += dev.reduced ? 0 : Math.min(dt, 0.1);
    ref.current?.children.forEach((g, i) => {
      const om = i % 2 ? 1 : -1, R = om > 0 ? 16.75 : 14.95, a = i * 2.399 + om * t.current * (0.085 + (i % 4) * 0.012);
      g.position.set(Math.cos(a) * R, -0.03, Math.sin(a) * R); g.rotation.y = -a + (om > 0 ? Math.PI : 0);
    });
  });
  return <group ref={ref}>{wagens.map((w, i) => <group key={i}><primitive object={w} scale={0.5} position={[0, 0.08, 0]} dispose={null} /></group>)}</group>;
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
      <mesh position={[0, (hoogte * H) / 2 + 0.3, 0]} raycast={() => null}><boxGeometry args={[1.15, hoogte * H + 0.6, 1.3]} /><meshStandardMaterial color="#0a1c30" transparent opacity={0.22} roughness={0.03} metalness={0.9} envMapIntensity={1.4} depthWrite={false} /></mesh>
      {[-0.56, 0.56].flatMap((a) => [-0.64, 0.64].map((b) => <mesh key={a + "" + b} position={[a, (hoogte * H) / 2 + 0.3, b]}><boxGeometry args={[0.035, hoogte * H + 0.6, 0.035]} /><meshStandardMaterial color="#14171c" metalness={0.8} roughness={0.35} /></mesh>))}
      <group ref={cab} position={[0, H / 2, 0]}>
        <mesh position={[0, 0, -0.5]}><boxGeometry args={[0.92, 1.3, 0.03]} /><meshBasicMaterial color={[0.62, 0.4, 0.22]} /></mesh>
        {[-0.62, 0.64].map((y) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[0.96, 0.05, 1.05]} /><meshStandardMaterial color="#14171c" metalness={0.8} roughness={0.3} /></mesh>)}
        <mesh position={[0, 0.6, 0]}><boxGeometry args={[0.8, 0.015, 0.9]} /><meshBasicMaterial color={[5, 4, 2.9]} /></mesh>
        <pointLight position={[0, 0.3, 0.2]} intensity={1.6} distance={2.4} color="#ffdcb0" />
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

export function Buiten({ verdiepingen, sel, onPick, compact = false, hoek, over, setOver, bordjes, onKlaar }: {
  verdiepingen: Verdieping[]; sel: number; onPick: (i: number) => void; compact?: boolean; hoek: React.RefObject<number>;
  over: number; setOver: (i: number) => void; bordjes: React.RefObject<HTMLDivElement | null>; onKlaar?: () => void;
}) {
  const dev = useDevice();
  const { totaal, eerste } = indeling(verdiepingen.length);
  useOmgeving("toren.hdr");
  useEffect(() => { const x = setTimeout(() => onKlaar?.(), 120); return () => { clearTimeout(x); document.body.style.cursor = ""; }; }, [onKlaar]);
  const ring = useMemo(() => { const g = new THREE.RingGeometry(4.35, 13.75, 72, 1); return g; }, []);
  useEffect(() => () => ring.dispose(), [ring]);
  return (
    <>
      <Camera sel={sel} totaal={totaal} compact={compact} hoek={hoek} />
      <Bordjes vak={bordjes} eerste={eerste} />
      <Stadsgezicht naam={dev.low || compact ? "stad_laag_klein" : "stad_laag"} helder={0.72} />
      <Waterloop />
      <group scale={0.5}>
        <Model naam="t_plein" />
        <Model naam="t_lobby" />
        {Array.from({ length: totaal - 1 }).map((_, k) => { const i = k + 1; return <group key={i} position={[0, i * H * 2, 0]}><Model naam={(i >= eerste ? "t_woon" : "t_vrij") + (i % 2)} /></group>; })}
        <group position={[0, totaal * H * 2, 0]}><Model naam="t_dak" /></group>
      </group>
      {dev.low ? null : <Spiegel b={1} d={1} z={0} y={0.004} sterkte={0.42} waas={1.7} vorm={ring} />}
      <Verkeer n={dev.low ? 5 : 10} />
      <Lift hoogte={totaal} doel={sel} />
      {Array.from({ length: totaal }).map((_, i) => {
        const k = i - eerste, acc = k >= 0 ? verdiepingen[k] : null, aan = over === i, kl = acc ? kleurVan(acc) : null;
        return (
          <group key={i} position={[0, i * H, 0]}>
            <mesh position={[0, H / 2 - 0.08, 0]} renderOrder={2}
              onPointerOver={acc ? (e) => { e.stopPropagation(); setOver(i); document.body.style.cursor = "pointer"; } : undefined}
              onPointerOut={acc ? () => { setOver(-1); document.body.style.cursor = ""; } : undefined}
              onClick={acc ? (e) => { if (e.delta > 6) return; e.stopPropagation(); document.body.style.cursor = ""; onPick(k); } : undefined}>
              <boxGeometry args={[W, H - 0.16, D]} />
              <meshStandardMaterial color={aan ? "#2f86d6" : "#0a1c30"} transparent opacity={aan ? 0.26 : 0.17} roughness={0.02} metalness={0.92} envMapIntensity={1.5} depthWrite={false} emissive="#1d7fe0" emissiveIntensity={aan ? 0.28 : 0} />
            </mesh>
            {kl ? [[0, D / 2 + 0.18, W + 0.36, 0.012], [0, -D / 2 - 0.18, W + 0.36, 0.012], [W / 2 + 0.18, 0, 0.012, D + 0.36], [-W / 2 - 0.18, 0, 0.012, D + 0.36]].map(([x, z, b, d], q) => (
              <mesh key={q} position={[x, -0.08, z]} raycast={() => null}><boxGeometry args={[b, 0.022, d]} /><meshBasicMaterial color={kl} /></mesh>)) : null}
          </group>
        );
      })}
    </>
  );
}
