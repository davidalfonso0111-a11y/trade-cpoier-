"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

// Alles in het gebouw is opgebouwd uit vier vormen. Per vorm één tekenopdracht, zodat duizenden details toch vlot draaien.
export type Vorm = "blok" | "bol" | "buis" | "kegel";
export interface Deel { v: Vorm; p: [number, number, number]; s: [number, number, number]; k: string; r?: number; licht?: boolean; f?: number }

export class Lijst {
  delen: Deel[] = [];
  blok(x: number, y: number, z: number, b: number, h: number, d: number, k: string, r = 0) { this.delen.push({ v: "blok", p: [x, y, z], s: [b, h, d], k, r }); return this; }
  licht(x: number, y: number, z: number, b: number, h: number, d: number, k: string, f = 1.6, r = 0) { this.delen.push({ v: "blok", p: [x, y, z], s: [b, h, d], k, r, licht: true, f }); return this; }
  bol(x: number, y: number, z: number, s: number, k: string, hoog = s) { this.delen.push({ v: "bol", p: [x, y, z], s: [s, hoog, s], k }); return this; }
  lamp(x: number, y: number, z: number, s: number, k: string, f = 2) { this.delen.push({ v: "bol", p: [x, y, z], s: [s, s, s], k, licht: true, f }); return this; }
  buis(x: number, y: number, z: number, d: number, h: number, k: string) { this.delen.push({ v: "buis", p: [x, y, z], s: [d, h, d], k }); return this; }
  kegel(x: number, y: number, z: number, d: number, h: number, k: string) { this.delen.push({ v: "kegel", p: [x, y, z], s: [d, h, d], k }); return this; }

  plant(x: number, y: number, z: number, h: number, zaad = 0) {
    const g = ["#1f7a5c", "#2a9270", "#17644c"];
    this.buis(x, y + h * 0.14, z, h * 0.3, h * 0.28, "#dcebf5");
    for (let i = 0; i < 5; i++) { const a = i * 2.1 + zaad; this.bol(x + Math.cos(a) * h * 0.13, y + h * (0.46 + (i % 3) * 0.17), z + Math.sin(a) * h * 0.13, h * (0.36 - i * 0.02), g[(i + Math.floor(zaad)) % 3], h * 0.42); }
    return this;
  }
  boom(x: number, y: number, z: number, h: number, zaad = 0) {
    this.buis(x, y + h * 0.24, z, h * 0.07, h * 0.48, "#4c4038");
    for (let i = 0; i < 6; i++) { const a = i * 1.9 + zaad; this.bol(x + Math.cos(a) * h * 0.15, y + h * (0.55 + (i % 3) * 0.15), z + Math.sin(a) * h * 0.15, h * 0.42, ["#1c6f58", "#278a6c", "#145943"][i % 3]); }
    return this;
  }
  mens(x: number, y: number, z: number, kleur: string, h = 1) {
    this.buis(x, y + h * 0.24, z, h * 0.2, h * 0.48, "#1d2c47").buis(x, y + h * 0.62, z, h * 0.27, h * 0.38, kleur).bol(x, y + h * 0.91, z, h * 0.19, "#c98f6b"); return this;
  }
  // bureau met schermen; r = draaiing
  bureau(x: number, y: number, z: number, s: number, r: number, scherm: string, schermen = 2) {
    const c = Math.cos(r), n = Math.sin(r);
    const op = (dx: number, dz: number): [number, number] => [x + (dx * c + dz * n) * s, z + (-dx * n + dz * c) * s];
    const doe = (dx: number, dy: number, dz: number, b: number, h: number, d: number, k: string, li = 0) => { const [a, e] = op(dx, dz); if (li) this.licht(a, y + dy * s, e, b * s, h * s, d * s, k, li, r); else this.blok(a, y + dy * s, e, b * s, h * s, d * s, k, r); };
    doe(0, 0.74, 0, 1.7, 0.06, 0.78, "#b4835a"); doe(-0.78, 0.36, 0, 0.06, 0.72, 0.7, "#7d93ab"); doe(0.78, 0.36, 0, 0.06, 0.72, 0.7, "#7d93ab");
    for (let i = 0; i < schermen; i++) { const dx = (i - (schermen - 1) / 2) * 0.62; doe(dx, 1.12, -0.16, 0.58, 0.38, 0.03, "#0b1426"); doe(dx, 1.12, -0.14, 0.53, 0.33, 0.012, scherm, 1.5); doe(dx, 0.83, -0.18, 0.06, 0.2, 0.05, "#7d93ab"); }
    doe(0, 0.79, 0.16, 0.5, 0.025, 0.18, "#24344f");
    doe(0.05, 0.48, 0.74, 0.5, 0.09, 0.48, "#22406f"); doe(0.05, 0.86, 0.98, 0.48, 0.62, 0.07, "#22406f"); doe(0.05, 0.24, 0.74, 0.07, 0.44, 0.07, "#8aa0b6");
    return this;
  }
  bank(x: number, y: number, z: number, s: number, r: number, k: string) {
    const c = Math.cos(r), n = Math.sin(r);
    const doe = (dx: number, dy: number, dz: number, b: number, h: number, d: number, kl: string) => this.blok(x + (dx * c + dz * n) * s, y + dy * s, z + (-dx * n + dz * c) * s, b * s, h * s, d * s, kl, r);
    doe(0, 0.24, 0, 2.1, 0.3, 0.86, k); doe(0, 0.6, -0.36, 2.1, 0.56, 0.2, k); doe(-1.02, 0.42, 0, 0.18, 0.5, 0.86, k); doe(1.02, 0.42, 0, 0.18, 0.5, 0.86, k);
    doe(-0.46, 0.45, 0.06, 0.84, 0.13, 0.66, "#7fa9dd"); doe(0.46, 0.45, 0.06, 0.84, 0.13, 0.66, "#7fa9dd");
    return this;
  }
}

const VORMEN: Record<Vorm, () => THREE.BufferGeometry> = {
  blok: () => new THREE.BoxGeometry(1, 1, 1),
  bol: () => new THREE.IcosahedronGeometry(0.5, 2),
  buis: () => new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  kegel: () => new THREE.ConeGeometry(0.5, 1, 14),
};
let geo: Partial<Record<Vorm, THREE.BufferGeometry>> = {};
const geometrie = (v: Vorm) => (geo[v] ??= VORMEN[v]());

function Groep({ delen, v, licht }: { delen: Deel[]; v: Vorm; licht: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return;
    const o = new THREE.Object3D(), c = new THREE.Color();
    delen.forEach((d, i) => {
      o.position.set(...d.p); o.rotation.set(0, d.r ?? 0, 0); o.scale.set(...d.s); o.updateMatrix();
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(d.k).multiplyScalar(licht ? d.f ?? 1 : 1));
    });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [delen, licht]);
  return (
    <instancedMesh ref={ref} args={[geometrie(v), undefined, delen.length]} raycast={() => null} dispose={null}>
      {licht ? <meshBasicMaterial toneMapped={false} /> : <meshStandardMaterial roughness={v === "bol" ? 0.9 : 0.5} metalness={0.08} />}
    </instancedMesh>
  );
}

export function Delen({ lijst }: { lijst: Lijst }) {
  const groepen = useMemo(() => {
    const m = new Map<string, Deel[]>();
    for (const d of lijst.delen) { const k = d.v + (d.licht ? "|1" : "|0"); const a = m.get(k); if (a) a.push(d); else m.set(k, [d]); }
    return [...m.entries()];
  }, [lijst]);
  return <>{groepen.map(([k, d]) => <Groep key={k + d.length} delen={d} v={k.split("|")[0] as Vorm} licht={k.endsWith("1")} />)}</>;
}

export function zaad(n: number) { let s = n >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// ---- texturen, op canvas getekend ----
function maak(b: number, h: number, teken: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas"); el.width = b; el.height = h; teken(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const nachtlucht = () => maak(8, 512, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 512);
  [[0, "#030711"], [0.3, "#07152b"], [0.45, "#0e3158"], [0.5, "#2b6f9e"], [0.53, "#0c2544"], [1, "#040a16"]].forEach(([p, k]) => g.addColorStop(p as number, k as string));
  c.fillStyle = g; c.fillRect(0, 0, 8, 512);
});
export const ramen = () => maak(128, 256, (c) => {
  const r = zaad(77); c.fillStyle = "#0b1a30"; c.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 12; x++) { const k = r(); c.fillStyle = k < 0.14 ? "#ffdca6" : k < 0.32 ? "#8fd4ff" : k < 0.42 ? "#3f86c4" : "#10243f"; c.fillRect(4 + x * 10.2, 3 + y * 8, 7, 5); }
});
export const naambord = () => maak(1024, 256, (c) => {
  c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.font = '700 170px "Hanken Grotesk Variable", sans-serif'; c.shadowColor = "#00e5ff"; c.shadowBlur = 34; c.fillText("DALFON", 512, 134); c.shadowBlur = 0; c.fillText("DALFON", 512, 134);
});
export { maak as maakTextuur };
