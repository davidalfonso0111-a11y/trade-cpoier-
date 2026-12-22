// echte boomvormen berekenen en als kale geometrie wegschrijven voor Blender
import { readFileSync, writeFileSync } from "fs";
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }), createElement: () => ({ getContext: () => null }) };
const { Tree } = await import("@dgreenheck/ez-tree");
const maak = (naam, preset, pas) => {
  const t = new Tree(); t.loadPreset(preset); pas?.(t.options); t.generate();
  const doe = (m) => ({ p: Array.from(m.geometry.attributes.position.array), n: Array.from(m.geometry.attributes.normal.array), u: Array.from(m.geometry.attributes.uv.array), i: Array.from(m.geometry.index.array) });
  const o = { tak: doe(t.branchesMesh), blad: doe(t.leavesMesh) };
  writeFileSync(`tex/${naam}.json`, JSON.stringify(o)); console.log(naam, o.tak.i.length / 3, o.blad.i.length / 3, Math.max(...o.tak.p.filter((_, k) => k % 3 === 1)));
};
maak("boom", "Aspen Medium"); maak("binnenboom", "Ash Small"); maak("struik", "Bush 1"); maak("eik", "Oak Medium");
