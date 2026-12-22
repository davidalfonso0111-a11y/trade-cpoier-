"use client";
import { useGLTF } from "@react-three/drei";
import { useLoader, useThree, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

// Modellen waarvan het licht vooraf met Blender Cycles is uitgerekend (map /public/gebouw).
// *_kaart: licht in een lichtkaart. *_punt: licht per hoekpunt. *_lamp: geeft zelf licht.
const PAD = "/gebouw/";
export const SCHAAL = 8;                       // helderste waarde die in de lichtkaarten past
const TOT = SCHAAL * Math.PI;
interface Mat { kl: [number, number, number]; ruw: number; met: number; tex: string; licht: number }
const TEGEL: Record<string, string> = { "marmer_donker.jpg": "marmer_donker", "marmer_licht.jpg": "marmer_licht", "hardwood2_diffuse.jpg": "hardwood2_diffuse", "beton.jpg": "beton", "ash_color.png": "ash_color", "aspen_color.png": "aspen_color" };

export function useTex(naam: string | null, kleur = true): THREE.Texture {
  const t = useLoader(THREE.TextureLoader, PAD + (naam ?? "eind") + ".webp");
  const { gl } = useThree();
  return useMemo(() => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = kleur ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; }, [t, kleur, gl]);
}
const NAMEN = [...new Set(Object.values(TEGEL))];
export function useBibliotheek() {
  const json = useLoader(THREE.FileLoader, PAD + "materialen.json") as string;
  const tex = useLoader(THREE.TextureLoader, NAMEN.map((n) => PAD + n + ".webp"));
  const nerf = useTex("hardwood2_bump", false);
  const { gl } = useThree();
  return useMemo(() => {
    const m: Record<string, THREE.Texture> = {};
    tex.forEach((t, i) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; m[NAMEN[i]] = t; });
    return { def: JSON.parse(json) as Record<string, Mat>, tex: m, nerf };
  }, [json, tex, nerf, gl]);
}
type Bieb = ReturnType<typeof useBibliotheek>;

export function useOmgeving(bestand: string) {
  const hdr = useLoader(HDRLoader, PAD + bestand);
  const { gl, scene } = useThree();
  useEffect(() => {
    const p = new THREE.PMREMGenerator(gl); hdr.mapping = THREE.EquirectangularReflectionMapping;
    const rt = p.fromEquirectangular(hdr); const oud = scene.environment; scene.environment = rt.texture; p.dispose();
    return () => { scene.environment = oud; rt.dispose(); };
  }, [hdr, gl, scene]);
}

// Verlicht water: rimpels en lichtspel worden per beeldpunt berekend uit de plek in de wereld, de stad spiegelt erin.
const watertijd = { value: 0 };
function water(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: "#020c14", emissive: "#ffffff", emissiveIntensity: 1, roughness: 0.09, metalness: 0, envMapIntensity: 3.2 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tijd = watertijd;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 wPlek;").replace("#include <fog_vertex>", "#include <fog_vertex>\nwPlek = (modelMatrix * vec4(transformed, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 wPlek; uniform float tijd;
      vec2 helling(vec2 p){ vec2 h=vec2(0.); float a=1.; for(int i=0;i<6;i++){ float f=float(i); vec2 r=vec2(cos(f*2.4+.6),sin(f*2.4+.6)); float w=2.6+f*2.1; h+=r*cos(dot(p,r)*w+tijd*(.7+f*.22)+f*1.7+.8*sin(p.x*r.y*1.3-p.y*r.x*1.7+tijd*.3))*a; a*=.74; } return h; }
      float spel(vec2 p){ vec2 q=p; float c=0.; for(int i=0;i<4;i++){ float t=tijd*.35*(1.-.3*float(i)); q=p*1.7+vec2(cos(t-q.x)+sin(t+q.y),sin(t-q.y)+cos(t+q.x)); c+=1./length(vec2(p.x/(sin(q.x+t)+1.35),p.y/(cos(q.y+t)+1.35))*.0+vec2(sin(q.x),cos(q.y))*2.2+.35); } return pow(clamp(c*.27,0.,1.6),3.2); }`)
      .replace("#include <normal_fragment_maps>", "vec2 hl = helling(wPlek.xz * 1.6); normal = normalize((viewMatrix * vec4(normalize(vec3(-hl.x * .05, 1., -hl.y * .05)), 0.)).xyz);")
      .replace("#include <emissivemap_fragment>", "float cl = spel(wPlek.xz * .9); totalEmissiveRadiance = mix(vec3(.002, .022, .042), vec3(.03, .26, .36), clamp(cl, 0., 1.)) * (.55 + .45 * smoothstep(-1., 1., helling(wPlek.xz * .5).x));");
  };
  m.customProgramCacheKey = () => "water";
  return m;
}
export function Waterloop() { useFrame((_, dt) => { watertijd.value += Math.min(dt, 0.1); }); return null; }

// De omgeving levert alleen spiegeling; het diffuse licht komt uit de vooraf berekende waarden.
function alleenGebakken(m: THREE.MeshStandardMaterial, perPunt: boolean) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= getIBLIrradiance\([^;]*;/, "") + (perPunt ? `\n irradiance += vColor.rgb * ${TOT.toFixed(4)};` : ""));
    if (perPunt) s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", "");
  };
  m.customProgramCacheKey = () => "gebakken" + perPunt;
}

function maakMateriaal(o: THREE.Material, soort: string, lk: THREE.Texture | null, b: Bieb, spiegelVloer: boolean): THREE.Material {
  const oud = o as THREE.MeshStandardMaterial, d = b.def[o.name], kl = d ? new THREE.Color(...d.kl) : oud.color?.clone() ?? new THREE.Color("#fff");
  if (o.name === "blauwwater") return water();
  if (soort === "lamp" || d?.licht && !d.tex) return new THREE.MeshBasicMaterial({ color: kl.multiplyScalar(Math.min(d?.licht ?? 4, 9)), side: THREE.DoubleSide });
  const blad = o.name.startsWith("blad_") || o.name === "leaves";
  const glas = /glass/i.test(o.name);
  const m = new THREE.MeshStandardMaterial({
    name: o.name, color: kl, roughness: d ? d.ruw : Math.max(0.45, oud.roughness ?? 0.6), metalness: d ? d.met : 0,
    map: d?.tex ? b.tex[TEGEL[d.tex]] ?? null : d ? null : oud.map, side: blad || soort === "punt" ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (blad) { m.alphaTest = 0.45; m.roughness = 0.7; m.envMapIntensity = 0.35; }
  if (glas) { m.transparent = true; m.opacity = 0.28; m.roughness = 0.05; m.map = null; m.depthWrite = false; m.envMapIntensity = 1.6; }
  if (o.name === "noten" || o.name === "eiken") { m.bumpMap = b.nerf; m.bumpScale = 1.4; }
  if (o.name === "vloer") m.envMapIntensity = spiegelVloer ? 0 : 0.55;
  if (soort === "kaart") { m.lightMap = lk; m.lightMapIntensity = TOT; if (lk) lk.channel = 1; } else m.vertexColors = true;
  alleenGebakken(m, soort !== "kaart");
  return m;
}

export function Model({ naam, z = 0, spiegelVloer = false, zonder }: { naam: string; z?: number; spiegelVloer?: boolean; zonder?: string }) {
  const { scene } = useGLTF(PAD + naam + ".glb", false, true);
  const lk = useTex(naam);
  const bieb = useBibliotheek();
  const kopie = useMemo(() => {
    const k = scene.clone(true), nieuw = new Map<string, THREE.Material>();
    k.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      let n: THREE.Object3D | null = m, soort = "punt"; while (n) { const x = n.name.match(/_(kaart|punt|lamp)/); if (x) { soort = x[1]; break; } n = n.parent; }
      const sleutel = soort + (m.material as THREE.Material).name;
      if (zonder && (m.material as THREE.Material).name === zonder) { m.visible = false; return; }
      if (!nieuw.has(sleutel)) nieuw.set(sleutel, maakMateriaal(m.material as THREE.Material, soort, lk, bieb, spiegelVloer));
      m.material = nieuw.get(sleutel)!; m.raycast = () => {};
    });
    return k;
  }, [scene, lk, bieb, spiegelVloer, zonder]);
  return <primitive object={kopie} position={[0, 0, z]} dispose={null} />;
}

// Echte spiegeling in gepolijst steen: de ruimte wordt gespiegeld getekend en met Fresnel over de vloer gelegd.
export function Spiegel({ b, d, z, y = 0.003, sterkte = 1, waas = 1, vorm }: { b: number; d: number; z: number; y?: number; sterkte?: number; waas?: number; vorm?: THREE.BufferGeometry }) {
  const { gl, scene, camera, size } = useThree();
  const mesh = useRef<THREE.Mesh>(null);
  const r = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: rt.texture }, m: { value: new THREE.Matrix4() }, sterkte: { value: sterkte }, waas: { value: waas } },
      vertexShader: "uniform mat4 m; varying vec4 q; varying vec3 w; void main(){ vec4 p = modelMatrix*vec4(position,1.); w=p.xyz; q=m*p; gl_Position=projectionMatrix*viewMatrix*p; }",
      fragmentShader: `uniform sampler2D t; uniform float sterkte, waas; varying vec4 q; varying vec3 w;
        void main(){ vec2 u=q.xy/q.w; vec3 v=normalize(cameraPosition-w); float c=clamp(v.y,0.,1.); float f=.045+.62*pow(1.-c,4.2);
          vec3 k=vec3(0.); float s=0.; for(int i=-3;i<=3;i++){ for(int j=-1;j<=1;j++){ float g=exp(-float(i*i)*.16-float(j*j)*.5); k+=textureLod(t,u+vec2(float(j)*.0016,float(i)*.0052)*waas,1.6).rgb*g; s+=g; } }
          gl_FragColor=vec4(min(k/s,vec3(6.))*f*sterkte,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    return { rt, mat, cam: new THREE.PerspectiveCamera() };
  }, [sterkte, waas]);
  useEffect(() => { const s = Math.min(1, 900 / Math.max(size.width, size.height)); r.rt.setSize(Math.round(size.width * s), Math.round(size.height * s)); }, [size, r]);
  useEffect(() => () => { r.rt.dispose(); r.mat.dispose(); }, [r]);
  useFrame(() => {
    const m = mesh.current; if (!m) return;
    const c = r.cam, bron = camera as THREE.PerspectiveCamera; bron.updateMatrixWorld();
    // spiegel de camera in het vlak y
    const S = new THREE.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * y, 0);
    c.matrixAutoUpdate = false; c.projectionMatrix.copy(bron.projectionMatrix); c.matrixWorld.copy(S).multiply(bron.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
    c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.matrixWorldAutoUpdate = false;
    const vlak = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - 0.002);
    // gespiegelde projectie: beeld staat op zijn kop, dus v omdraaien in de matrix
    r.mat.uniforms.m.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const oud = gl.getRenderTarget(), clip = gl.clippingPlanes, auto = gl.autoClear, tm = gl.toneMapping; m.visible = false;
    gl.toneMapping = THREE.NoToneMapping; gl.clippingPlanes = [vlak]; gl.autoClear = true; gl.setRenderTarget(r.rt); gl.clear(); gl.render(scene, c); gl.setRenderTarget(oud); gl.clippingPlanes = clip; gl.autoClear = auto; gl.toneMapping = tm; m.visible = true;
  }, -1);
  useEffect(() => { gl.setClearColor("#000", 0); }, [gl]);
  return <mesh ref={mesh} geometry={vorm} position={[0, y, z]} rotation-x={-Math.PI / 2} renderOrder={1} raycast={() => null}>{vorm ? null : <planeGeometry args={[b, d]} />}<primitive object={r.mat} attach="material" /></mesh>;
}

// Nachtstad rondom, oneindig ver weg
export function Stadsgezicht({ naam, helder = 1, draai = 0, zak = 0 }: { naam: string; helder?: number; draai?: number; zak?: number }) {
  const { gl, camera } = useThree();
  const t = useLoader(THREE.TextureLoader, PAD + naam + ".webp"), g = useRef<THREE.Mesh>(null);
  useMemo(() => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; }, [t, gl]);
  useFrame(() => g.current?.position.set(camera.position.x, camera.position.y - zak, camera.position.z));
  return (
    <mesh ref={g} rotation-y={draai} scale={[-1, 1, 1]} renderOrder={-5} raycast={() => null}>
      <sphereGeometry args={[400, 96, 32, 0, Math.PI * 2, Math.PI / 4, Math.PI / 2]} />
      <meshBasicMaterial map={t} side={THREE.DoubleSide} color={[helder, helder, helder]} depthWrite={false} fog={false} />
    </mesh>
  );
}
export function voorladen() {
  for (const n of ["ontvangst", "galerij", "eind"]) { useGLTF.preload(PAD + n + ".glb", false, true); useLoader.preload(THREE.TextureLoader, PAD + n + ".webp"); }
  useLoader.preload(HDRLoader, PAD + "kamer.hdr");
}
