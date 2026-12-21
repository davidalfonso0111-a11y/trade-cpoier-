"use client";
import { Grid } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SceneShell } from "./SceneShell";
import { useDevice } from "./device";
import { pointer, smoothPointer } from "./pointer";
import { CameraIntro } from "./CameraIntro";
import { Gloed } from "./Gloed";

const COLS = 96;
const ROWS = 34;
const W = 16;
const D = 7.6;
const H = 2.7;

function sample(series: number[], u: number): number {
  if (series.length === 0) return 0;
  if (series.length === 1) return series[0] * Math.min(1, u * 3);
  const f = u * (series.length - 1);
  const i = Math.min(series.length - 2, Math.floor(f));
  const t = f - i;
  const a = series[Math.max(0, i - 1)], b = series[i], c = series[i + 1], d = series[Math.min(series.length - 1, i + 2)];
  return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
}

// Hologram-shader: gouden raster, randgloed (fresnel) en een scanlijn die over het landschap schuift.
const vert = /* glsl */ `
  varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv; varying float vH;
  void main() {
    vUv = uv; vH = position.y;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const frag = /* glsl */ `
  uniform float uTime; uniform float uH; uniform vec3 uGoud; uniform vec3 uDiep; uniform vec3 uRood; uniform vec2 uRaster;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vUv; varying float vH;
  float lijn(float x) { float w = fwidth(x) * 1.2; float f = abs(fract(x - 0.5) - 0.5); return 1.0 - smoothstep(0.0, w, f); }
  void main() {
    vec3 v = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - abs(dot(normalize(vNormalW), v)), 2.2);
    float h = clamp(abs(vH) / uH, 0.0, 1.0);
    vec3 kleur = vH >= 0.0 ? mix(uDiep, uGoud, pow(h, 0.7)) : mix(uDiep * 0.6, uRood, pow(h, 0.7));
    float raster = max(lijn(vUv.x * uRaster.x), lijn(vUv.y * uRaster.y));
    float scan = exp(-pow((vUv.x - fract(uTime * 0.07)) * 26.0, 2.0));
    float rand = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
    vec3 c = kleur * (0.22 + 0.5 * h) + kleur * raster * (0.55 + 1.6 * h) + uGoud * fres * 0.55 + uGoud * scan * (0.25 + 0.9 * h);
    float a = (0.18 + raster * 0.6 + fres * 0.35 + scan * 0.5 + h * 0.25) * rand;
    gl_FragColor = vec4(c, a);
  }`;

function Terrein({ reeks }: { reeks: number[] }) {
  const dev = useDevice();
  const groep = useRef<THREE.Group>(null);
  const kop = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const cur = useRef(new Float32Array(COLS));
  const doel = useRef(new Float32Array(COLS));
  const t0 = useRef(0);

  const { geo, xs, zs, mat } = useMemo(() => {
    const g = new THREE.PlaneGeometry(W, D, COLS - 1, ROWS - 1);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    const xs = new Float32Array(pos.count), zs = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { xs[i] = pos.getX(i); zs[i] = pos.getZ(i); }
    const m = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uH: { value: H }, uRaster: { value: new THREE.Vector2(32, 9) },
        uGoud: { value: new THREE.Color("#ffd36e") }, uDiep: { value: new THREE.Color("#5a3a0c") }, uRood: { value: new THREE.Color("#ff6a4f") },
      },
    });
    return { geo: g, xs, zs, mat: m };
  }, []);

  // datapilaren: één per dagpunt, van de vloer tot het landschap
  const n = Math.max(2, Math.min(60, reeks.length));
  const pilaren = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    return g;
  }, [n]);
  const toppen = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    return g;
  }, [n]);

  useEffect(() => {
    const max = Math.max(1, ...reeks.map((v) => Math.abs(v)));
    for (let c = 0; c < COLS; c++) doel.current[c] = (sample(reeks, c / (COLS - 1)) / max) * H;
  }, [reeks]);

  const goud = useMemo(() => new THREE.Color("#ffd36e").multiplyScalar(1.6), []);
  const rood = useMemo(() => new THREE.Color("#ff6a4f").multiplyScalar(1.6), []);

  useFrame((_, dt) => {
    t0.current += dt;
    smoothPointer(dt);
    mat.uniforms.uTime.value = dev.reduced ? 0.3 : t0.current;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const k = dev.reduced ? 1 : Math.min(1, dt * 1.6);
    for (let c = 0; c < COLS; c++) cur.current[c] += (doel.current[c] - cur.current[c]) * k;
    const stil = dev.reduced ? 0 : 1;
    const hoogte = (x: number, z: number) => {
      const cx = Math.round(((x + W / 2) / W) * (COLS - 1));
      const r = z / (D / 2);
      return cur.current[Math.max(0, Math.min(COLS - 1, cx))] * Math.exp(-Math.pow(r * 1.9, 2))
        + Math.sin(x * 2.2 + z * 1.7 + t0.current * 0.9) * 0.04 * (1 - Math.abs(r)) * stil;
    };
    for (let i = 0; i < pos.count; i++) pos.setY(i, hoogte(xs[i], zs[i]));
    pos.needsUpdate = true;
    geo.computeVertexNormals();

    const pp = pilaren.getAttribute("position") as THREE.BufferAttribute;
    const pc = pilaren.getAttribute("color") as THREE.BufferAttribute;
    const tp = toppen.getAttribute("position") as THREE.BufferAttribute;
    const tc = toppen.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + (i / (n - 1)) * W;
      const y = hoogte(x, 0);
      const kl = y >= 0 ? goud : rood;
      pp.setXYZ(i * 2, x, 0, 0); pp.setXYZ(i * 2 + 1, x, y, 0);
      pc.setXYZ(i * 2, kl.r * 0.05, kl.g * 0.05, kl.b * 0.05); pc.setXYZ(i * 2 + 1, kl.r * 0.7, kl.g * 0.7, kl.b * 0.7);
      tp.setXYZ(i, x, y + 0.02, 0); tc.setXYZ(i, kl.r, kl.g, kl.b);
    }
    pp.needsUpdate = pc.needsUpdate = tp.needsUpdate = tc.needsUpdate = true;

    const laatste = hoogte(W / 2, 0);
    if (kop.current) kop.current.position.set(W / 2, laatste + 0.06, 0);
    if (ring.current) {
      const p = (t0.current % 2.2) / 2.2;
      ring.current.position.set(W / 2, laatste + 0.05, 0);
      ring.current.scale.setScalar(0.4 + p * 2.2);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9 * stil;
    }
    if (groep.current) {
      groep.current.rotation.y = -0.34 + pointer.x * 0.16 + (dev.reduced ? 0 : Math.sin(t0.current * 0.16) * 0.05);
      groep.current.rotation.x = pointer.y * 0.05;
    }
  });

  return (
    <group ref={groep} position={[0, -0.7, 0]}>
      <mesh geometry={geo} material={mat} />
      <lineSegments geometry={pilaren}>
        <lineBasicMaterial vertexColors transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </lineSegments>
      <points geometry={toppen}>
        <pointsMaterial vertexColors size={0.09} sizeAttenuation transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </points>
      <mesh ref={kop}>
        <sphereGeometry args={[0.075, 24, 24]} />
        <meshBasicMaterial color={[4, 3.2, 1.6]} toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.2, 0.235, 64]} />
        <meshBasicMaterial color={[3, 2.2, 0.9]} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
      </mesh>
      <Grid position={[0, -0.02, 0]} args={[40, 40]} cellSize={0.5} cellThickness={0.6} cellColor="#3b2a0e" sectionSize={2.5}
        sectionThickness={0.9} sectionColor="#7a5a1c" fadeDistance={18} fadeStrength={1.6} infiniteGrid />
    </group>
  );
}

export function Landscape({ reeks }: { reeks: number[] }) {
  return (
    <SceneShell className="scene scene-landscape" camera={{ position: [0, 4.2, 9.8], fov: 38 }} ariaLabel="Je winstcurve als 3D-hologram">
      <fog attach="fog" args={["#07060a", 10, 26]} />
      <CameraIntro van={[10, 15, 27]} naar={[0, 3.9, 9.6]} kijk={[0, 0.3, 0]} />
      <Terrein reeks={reeks} />
      <Gloed sterkte={1.25} />
    </SceneShell>
  );
}
