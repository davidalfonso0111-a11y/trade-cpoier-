"use client";
import { Edges, Grid, Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Gloed } from "./Gloed";
import { SceneShell } from "./SceneShell";
import { useDevice } from "./device";
import { pointer, smoothPointer } from "./pointer";
import type { Outcome } from "@/lib/types";

export interface TorenKamer { id: string; pnl: number; outcome: Outcome }
export interface TorenVerdieping { name: string; pnl: number; tekst: string; count: number; kamers: TorenKamer[] }

const H = 1.15, W = 4.2, D = 3;
const KLEUR: Record<Outcome, string> = { TP: "#e8c066", BE: "#8ea6c0", SL: "#c9503e" };
const glans = (c: string, m: number) => new THREE.Color(c).multiplyScalar(m);

function Kamer({ k, i, n, max, open, hover, onHover, onSelect }: {
  k: TorenKamer; i: number; n: number; max: number; open: boolean; hover: boolean;
  onHover: (id: string | null) => void; onSelect: (id: string) => void;
}) {
  const dev = useDevice();
  const g = useRef<THREE.Group>(null);
  const s = useRef(0.2);
  const stap = (W - 0.9) / Math.max(n - 1, 1);
  const x = n === 1 ? 0 : -((n - 1) * stap) / 2 + i * stap;
  const hoogte = k.outcome === "BE" ? 0.14 : 0.18 + (Math.abs(k.pnl) / max) * 0.62;
  const kleur = KLEUR[k.outcome];
  useFrame((_, dt) => {
    const doel = open ? (hover ? 1.12 : 1) : 0.42;
    s.current += (doel - s.current) * (dev.reduced ? 1 : Math.min(1, dt * (open ? 5 : 3)));
    if (g.current) g.current.scale.set(s.current, Math.max(0.01, s.current), s.current);
  });
  return (
    <group position={[x, 0.05, 0]}>
      <group ref={g}
        onPointerOver={(e) => { if (!open) return; e.stopPropagation(); onHover(k.id); document.body.style.cursor = "pointer"; }}
        onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
        onClick={(e) => { if (!open) return; e.stopPropagation(); onSelect(k.id); }}>
        <mesh position={[0, hoogte / 2, 0]}>
          <boxGeometry args={[0.46, hoogte, 0.7]} />
          <meshBasicMaterial color={glans(kleur, hover ? 0.8 : 0.45)} transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          <Edges color={kleur}><lineBasicMaterial color={glans(kleur, 2.6)} toneMapped={false} /></Edges>
        </mesh>
        <mesh position={[0, hoogte + 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.46, 0.7]} />
          <meshBasicMaterial color={glans(kleur, 2.4)} transparent opacity={0.8} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function Verdieping({ f, i, sel, hoverKamer, onHoverKamer, onPick, onKamer, max }: {
  f: TorenVerdieping; i: number; sel: number; hoverKamer: string | null; max: number;
  onHoverKamer: (id: string | null) => void; onPick: (i: number) => void; onKamer: (id: string) => void;
}) {
  const dev = useDevice();
  const groep = useRef<THREE.Group>(null);
  const muur = useRef<THREE.MeshBasicMaterial>(null);
  const plaat = useRef<THREE.MeshBasicMaterial>(null);
  const st = useRef({ lift: 0, fade: 1, glow: 0, intro: dev.reduced ? 1 : 0, t: -i * 0.12 });
  const [over, setOver] = useState(false);
  const winst = f.pnl >= 0;
  const kleur = winst ? "#e8c066" : "#c9503e";
  const open = sel === i;
  const kamers = f.kamers;

  useFrame((_, dt) => {
    const s = st.current;
    const k = dev.reduced ? 1 : Math.min(1, dt * 3);
    s.t += dt;
    if (s.t > 0) s.intro += (1 - s.intro) * Math.min(1, dt * 3.2);
    const doelLift = sel >= 0 && i > sel ? 3.6 : 0;
    const doelFade = sel < 0 ? 1 : i === sel ? 1 : i > sel ? 0 : 0.4;
    s.lift += (doelLift - s.lift) * k;
    s.fade += (doelFade - s.fade) * k;
    s.glow += ((over && sel < 0 ? 1 : 0) - s.glow) * Math.min(1, dt * 8);
    const g = groep.current;
    if (g) {
      g.visible = s.fade > 0.02;
      g.position.y = i * H + s.lift - (1 - s.intro) * 5;
      g.scale.setScalar(0.6 + 0.4 * s.intro);
    }
    if (muur.current) muur.current.opacity = (0.06 + s.glow * 0.14) * s.fade * s.intro;
    if (plaat.current) plaat.current.opacity = (0.28 + s.glow * 0.3) * s.fade * s.intro;
  });

  return (
    <group ref={groep}>
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[W + 0.24, 0.07, D + 0.24]} />
        <meshBasicMaterial ref={plaat} color={glans(kleur, 0.9)} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        <Edges color={kleur}><lineBasicMaterial color={glans(kleur, 2.8)} toneMapped={false} /></Edges>
      </mesh>
      <mesh position={[0, H * 0.45, 0]}
        onPointerOver={(e) => { e.stopPropagation(); if (sel < 0) { setOver(true); document.body.style.cursor = "pointer"; } }}
        onPointerOut={() => { setOver(false); document.body.style.cursor = ""; }}
        onClick={(e) => { e.stopPropagation(); if (sel !== i) { document.body.style.cursor = ""; onPick(i); } }}>
        <boxGeometry args={[W, H * 0.86, D]} />
        <meshBasicMaterial ref={muur} color={glans(kleur, 0.7)} transparent opacity={0.06} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        <Edges color={kleur} threshold={20}><lineBasicMaterial color={glans(kleur, 1.3)} toneMapped={false} transparent opacity={0.7} /></Edges>
      </mesh>
      {kamers.map((k, j) => (
        <Kamer key={k.id + j} k={k} i={j} n={kamers.length} max={max} open={open} hover={hoverKamer === k.id}
          onHover={onHoverKamer} onSelect={onKamer} />
      ))}
      <Html position={[W / 2 + 0.25, 0.35, D / 2]} style={{ pointerEvents: "none", opacity: sel < 0 || open ? 1 : 0, transition: "opacity .4s" }}>
        <div className="toren-label"><span>{f.name}</span><strong className={f.pnl > 0 ? "plus" : f.pnl < 0 ? "min" : ""}>{f.tekst}</strong></div>
      </Html>
    </group>
  );
}

function Camera({ sel, totaal }: { sel: number; totaal: number }) {
  const { camera } = useThree();
  const dev = useDevice();
  const pos = useRef(new THREE.Vector3(8, 4, 10));
  const kijk = useRef(new THREE.Vector3(0, 1, 0));
  const dp = useMemo(() => new THREE.Vector3(), []);
  const dk = useMemo(() => new THREE.Vector3(), []);
  const t = useRef(0);
  useFrame((_, dt) => {
    t.current += dt;
    smoothPointer(dt);
    const mid = ((totaal - 1) * H) / 2;
    const afstand = 8.2 + totaal * 0.55;
    if (sel < 0) {
      const draai = (dev.reduced ? 0 : Math.sin(t.current * 0.18) * 0.35) + pointer.x * 0.5 + 0.7;
      dp.set(Math.sin(draai) * afstand, mid + 2.2 + pointer.y * 0.6, Math.cos(draai) * afstand);
      dk.set(0, mid, 0);
    } else {
      const y = sel * H;
      dp.set(0.9 + pointer.x * 0.7, y + 1.15 + pointer.y * 0.3, 5.3);
      dk.set(0, y + 0.18, 0);
    }
    const k = dev.reduced ? 1 : Math.min(1, dt * 2.4);
    pos.current.lerp(dp, k);
    kijk.current.lerp(dk, k);
    camera.position.copy(pos.current);
    camera.lookAt(kijk.current);
  });
  return null;
}

function Baken({ hoogte }: { hoogte: number }) {
  const m = useRef<THREE.Mesh>(null);
  const dev = useDevice();
  useFrame(({ clock }) => {
    if (m.current) m.current.scale.setScalar(dev.reduced ? 1 : 1 + Math.sin(clock.elapsedTime * 2.2) * 0.25);
  });
  return (
    <group position={[0, hoogte + 0.5, 0]}>
      <mesh ref={m}><octahedronGeometry args={[0.16, 0]} /><meshBasicMaterial color={[3, 2.3, 0.9]} toneMapped={false} /></mesh>
      <mesh position={[0, -(hoogte + 0.5) / 2, 0]}>
        <cylinderGeometry args={[0.012, 0.012, hoogte + 0.5, 6]} />
        <meshBasicMaterial color={[1.6, 1.2, 0.5]} transparent opacity={0.6} toneMapped={false} />
      </mesh>
    </group>
  );
}

interface Props {
  verdiepingen: TorenVerdieping[];
  onSelect: (id: string) => void;
}

export function Toren({ verdiepingen, onSelect }: Props) {
  const [sel, setSel] = useState(-1);
  const [hoverKamer, setHoverKamer] = useState<string | null>(null);
  const totaal = verdiepingen.length;
  const max = useMemo(() => Math.max(1, ...verdiepingen.flatMap((f) => f.kamers.map((k) => Math.abs(k.pnl)))), [verdiepingen]);
  const gekozen = sel >= 0 && sel < totaal ? verdiepingen[sel] : null;

  return (
    <div className="toren-wrap">
      <SceneShell className="scene" camera={{ position: [8, 4, 10], fov: 34 }} ariaLabel="Je accounts als verdiepingen van een toren">
        <fog attach="fog" args={["#0b0a09", 12, 38]} />
        <ambientLight intensity={0.5} />
        <pointLight position={[4, 6, 4]} intensity={14} color="#ffcf70" distance={16} />
        <Camera sel={sel} totaal={totaal} />
        <Gloed sterkte={0.95} />
        <Grid position={[0, -0.06, 0]} args={[40, 40]} cellSize={0.5} cellThickness={0.5} cellColor="#2e210b" sectionSize={2.5} sectionThickness={1} sectionColor="#8f6820" fadeDistance={22} fadeStrength={2} infiniteGrid />
        {verdiepingen.map((f, i) => (
          <Verdieping key={f.name} f={f} i={i} sel={sel} max={max} hoverKamer={hoverKamer}
            onHoverKamer={setHoverKamer} onPick={setSel} onKamer={onSelect} />
        ))}
        {sel < 0 && <Baken hoogte={totaal * H} />}
      </SceneShell>
      <div className="toren-kop">
        {gekozen ? (
          <><button className="btn" onClick={() => setSel(-1)}>← Terug naar de toren</button>
            <span className="zacht">{gekozen.name} · {gekozen.count} {gekozen.count === 1 ? "trade" : "trades"}</span></>
        ) : (
          <span className="zacht">Tik op een verdieping om naar binnen te vliegen</span>
        )}
      </div>
    </div>
  );
}
