"use client";
import { Edges, Grid } from "@react-three/drei";
import { Gloed } from "./Gloed";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SceneShell } from "./SceneShell";
import { useDevice } from "./device";
import { pointer, smoothPointer } from "./pointer";
import type { Outcome } from "@/lib/types";

export interface StageTrade {
  id: string;
  pnl: number;          // cent
  outcome: Outcome;
}

const KLEUR: Record<Outcome, string> = { TP: "#e8c066", BE: "#8ea6c0", SL: "#c9503e" };
const RUIMTE = 0.66;

interface BlokProps {
  t: StageTrade; i: number; n: number; max: number; nieuw: boolean;
  gekozen: boolean; onHover: (id: string | null) => void; onSelect: (id: string) => void;
}

function Blok({ t, i, n, max, nieuw, gekozen, onHover, onSelect }: BlokProps) {
  const dev = useDevice();
  const groep = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const state = useRef({ y: nieuw ? 7 : 0, v: 0, groei: dev.reduced ? 1 : 0, wacht: nieuw ? 0 : i * 0.045, ringT: -1, geland: !nieuw, tijd: 0 });
  const hoogte = t.outcome === "BE" ? 0.2 : 0.35 + (Math.abs(t.pnl) / max) * 2.1;
  const teken = t.outcome === "SL" ? -1 : 1;
  const x = (i - (n - 1) / 2) * RUIMTE;
  const kleur = KLEUR[t.outcome];

  useFrame((_, dt) => {
    const s = state.current;
    s.tijd += dt;
    const g = groep.current;
    if (!g) return;
    if (dev.reduced) { s.groei = 1; s.y = 0; }
    else {
      if (s.tijd > s.wacht) s.groei += (1 - s.groei) * Math.min(1, dt * (nieuw ? 6 : 5));
      if (!s.geland) {
        s.v -= 26 * dt;
        s.y += s.v * dt;
        if (s.y <= 0) {
          s.y = 0; s.v = -s.v * 0.36;
          if (Math.abs(s.v) < 1.1) { s.v = 0; s.geland = true; s.ringT = 0; }
        }
      }
    }
    if (s.ringT >= 0) {
      s.ringT += dt;
      const p = s.ringT / 0.9;
      if (ring.current) {
        ring.current.visible = p < 1;
        ring.current.scale.setScalar(0.5 + p * 2.4);
        (ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.8;
      }
      if (p >= 1) s.ringT = -1;
    }
    const zweef = dev.reduced ? 0 : Math.sin(s.tijd * 1.3 + i) * 0.03;
    const sc = gekozen ? 1.08 : 1;
    g.position.set(x, s.y + zweef, 0);
    g.scale.set(sc, Math.max(0.001, s.groei), sc);
  });

  return (
    <group position={[x, 0, 0]}>
      <group ref={groep}>
        <group
          onPointerOver={(e) => { e.stopPropagation(); onHover(t.id); document.body.style.cursor = "pointer"; }}
          onPointerOut={() => { onHover(null); document.body.style.cursor = ""; }}
          onClick={(e) => { e.stopPropagation(); onSelect(t.id); }}
        >
          <mesh position={[0, (teken * hoogte) / 2, 0]}>
            <boxGeometry args={[0.44, hoogte, 0.44]} />
            <meshBasicMaterial color={new THREE.Color(kleur).multiplyScalar(gekozen ? 0.75 : 0.42)} transparent opacity={gekozen ? 0.7 : 0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            <Edges color={kleur}><lineBasicMaterial color={new THREE.Color(kleur).multiplyScalar(gekozen ? 3.4 : 2.2)} toneMapped={false} /></Edges>
          </mesh>
          <mesh position={[0, teken * hoogte, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.44, 0.44]} />
            <meshBasicMaterial color={new THREE.Color(kleur).multiplyScalar(2.6)} transparent opacity={0.85} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} visible={false}>
        <ringGeometry args={[0.24, 0.3, 40]} />
        <meshBasicMaterial color={kleur} transparent opacity={0.8} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Podium({ trades, max, nieuweIds, hover, onHover, onSelect, gekozen }: {
  trades: StageTrade[]; max: number; nieuweIds: Set<string>; hover: string | null; gekozen: string | null;
  onHover: (id: string | null) => void; onSelect: (id: string) => void;
}) {
  const dev = useDevice();
  const groep = useRef<THREE.Group>(null);
  const tijd = useRef(0);
  const breedte = Math.max(3, trades.length * RUIMTE + 0.8);
  useFrame((_, dt) => {
    tijd.current += dt;
    smoothPointer(dt);
    if (groep.current) {
      groep.current.rotation.y = -0.18 + pointer.x * 0.2 + (dev.reduced ? 0 : Math.sin(tijd.current * 0.25) * 0.04);
      groep.current.rotation.x = 0.04 + pointer.y * 0.06;
    }
  });
  return (
    <group ref={groep} position={[0, -0.9, 0]}>
      <Grid position={[0, -0.01, 0]} args={[30, 30]} cellSize={0.4} cellThickness={0.5} cellColor="#2e210b" sectionSize={2} sectionThickness={1} sectionColor="#8f6820" fadeDistance={14} fadeStrength={2} infiniteGrid />
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[breedte, 0.012, 0.012]} />
        <meshBasicMaterial color={[2.6, 2.0, 0.9]} toneMapped={false} />
      </mesh>
      {trades.map((t, i) => (
        <Blok key={t.id} t={t} i={i} n={trades.length} max={max} nieuw={nieuweIds.has(t.id)}
          gekozen={hover === t.id || gekozen === t.id} onHover={onHover} onSelect={onSelect} />
      ))}
    </group>
  );
}

// Camera die naar het gekozen blokje vliegt en daarna terugkeert.
function Vlucht({ doelX, basisZ }: { doelX: number | null; basisZ: number }) {
  const { camera } = useThree();
  const pos = useRef(new THREE.Vector3(0, 2.2, basisZ));
  const kijk = useRef(new THREE.Vector3(0, -0.4, 0));
  const doelPos = useMemo(() => new THREE.Vector3(), []);
  const doelKijk = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (doelX === null) { doelPos.set(0, 2.2, basisZ); doelKijk.set(0, -0.4, 0); }
    else { doelPos.set(doelX * 0.92, 0.55, 2.3); doelKijk.set(doelX * 0.98, -0.1, 0); }
    const k = Math.min(1, dt * 3.2);
    pos.current.lerp(doelPos, k);
    kijk.current.lerp(doelKijk, k);
    camera.position.copy(pos.current);
    camera.lookAt(kijk.current);
  });
  return null;
}

interface Props {
  focus?: string | null;
  trades: StageTrade[];
  hover: string | null;
  gekozen: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}

export function TradeStage({ trades, hover, gekozen, onHover, onSelect, focus = null }: Props) {
  const gezien = useRef<Set<string> | null>(null);
  const nieuwe = useRef<Set<string>>(new Set());
  const max = useMemo(() => Math.max(1, ...trades.map((t) => Math.abs(t.pnl))), [trades]);

  // de eerste lading bouwt op met een golf; alles wat daarna binnenkomt valt van boven
  const nu = new Set(trades.map((t) => t.id));
  if (gezien.current === null) gezien.current = new Set(nu);
  else for (const id of nu) if (!gezien.current.has(id)) { nieuwe.current.add(id); gezien.current.add(id); }

  useEffect(() => () => { document.body.style.cursor = ""; }, []);

  const breedte = Math.max(3, trades.length * RUIMTE + 0.8);
  const z = Math.max(6.2, breedte * 0.78);
  return (
    <SceneShell className="scene scene-stage" camera={{ position: [0, 2.2, z], fov: 36 }} ariaLabel="De laatste trades als blokjes">
      <fog attach="fog" args={["#0b0a09", 8, 26]} />
      <ambientLight intensity={0.6} />
      <directionalLight position={[-3, 6, 5]} intensity={1.8} color="#ffe8b8" />
      <pointLight position={[3, 2.5, 3]} intensity={10} color="#ffcf70" distance={9} />
      <Vlucht basisZ={z} doelX={focus ? (() => { const i = trades.findIndex((t) => t.id === focus); return i < 0 ? null : (i - (trades.length - 1) / 2) * RUIMTE; })() : null} />
      <Gloed sterkte={0.9} />
      <Podium trades={trades} max={max} nieuweIds={nieuwe.current} hover={hover} gekozen={gekozen} onHover={onHover} onSelect={onSelect} />
    </SceneShell>
  );
}
