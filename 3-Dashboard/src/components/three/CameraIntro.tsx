"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useDevice } from "./device";

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Filmische opening: de camera start hoog en ver weg, zweeft over het landschap en landt op het eindpunt.
export function CameraIntro({ van, naar, kijk = [0, 0, 0], duur = 3.6 }: { van: [number, number, number]; naar: [number, number, number]; kijk?: [number, number, number]; duur?: number }) {
  const { camera } = useThree();
  const dev = useDevice();
  const t = useRef(0);
  const a = useRef(new THREE.Vector3(...van));
  const b = useRef(new THREE.Vector3(...naar));
  const l = useRef(new THREE.Vector3(...kijk));
  const klaar = useRef(false);
  useFrame((_, dt) => {
    if (klaar.current) return;
    t.current += dev.reduced ? duur : dt;
    const p = Math.min(1, t.current / duur);
    const e = ease(p);
    camera.position.lerpVectors(a.current, b.current, e);
    camera.position.x += Math.sin(e * Math.PI) * -3.2;   // boog in plaats van rechte lijn
    camera.lookAt(l.current);
    if (p >= 1) klaar.current = true;
  });
  return null;
}
