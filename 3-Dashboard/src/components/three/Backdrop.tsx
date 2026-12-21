"use client";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { SceneShell } from "./SceneShell";
import { useDevice } from "./device";
import { pointer, smoothPointer } from "./pointer";

function bolletje(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,236,180,1)");
  gr.addColorStop(0.35, "rgba(233,190,100,.55)");
  gr.addColorStop(1, "rgba(233,190,100,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Stof() {
  const dev = useDevice();
  const groep = useRef<THREE.Group>(null);
  const n = dev.low ? 260 : 820;
  const { geo, tex } = useMemo(() => {
    const pos = new Float32Array(n * 3);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (r() - 0.5) * 34;
      pos[i * 3 + 1] = (r() - 0.5) * 20;
      pos[i * 3 + 2] = (r() - 0.5) * 24 - 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return { geo: g, tex: bolletje() };
  }, [n]);

  useFrame((_, dt) => {
    if (!groep.current) return;
    smoothPointer(dt);
    if (!dev.reduced) groep.current.rotation.y += dt * 0.018;
    groep.current.position.x += (pointer.x * -0.9 - groep.current.position.x) * Math.min(1, dt * 2);
    groep.current.position.y += (pointer.y * -0.6 - groep.current.position.y) * Math.min(1, dt * 2);
  });

  return (
    <group ref={groep}>
      <points geometry={geo}>
        <pointsMaterial map={tex} size={dev.low ? 0.2 : 0.17} sizeAttenuation transparent opacity={0.65}
          depthWrite={false} blending={THREE.AdditiveBlending} color="#e9c77a" />
      </points>
    </group>
  );
}

export function Backdrop() {
  return (
    <SceneShell fixed className="backdrop" camera={{ position: [0, 0, 9], fov: 55 }} ariaLabel="Decoratieve achtergrond">
      <Stof />
    </SceneShell>
  );
}
