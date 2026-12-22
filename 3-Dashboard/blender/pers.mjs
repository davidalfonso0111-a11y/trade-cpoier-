// modellen klein maken voor het web
import { NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, prune, quantize, reorder, textureCompress, weld, simplify } from "@gltf-transform/functions"; import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer"; import sharp from "sharp"; import { statSync } from "fs";
await MeshoptEncoder.ready; const UIT = "/home/claude/trade-cpoier-/3-Dashboard/public/gebouw/";
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
for (const n of process.argv.slice(2)) {
  const d = await io.read(`uit/${n}.glb`);
  for (const m of d.getRoot().listMaterials()) { m.setOcclusionTexture(null).setMetallicRoughnessTexture(null).setNormalTexture(null).setEmissiveTexture(null); for (const e of m.listExtensions()) m.setExtension(e.extensionName, null); }
  for (const k of d.getRoot().listNodes()) { const me = k.getMesh(); if (me) for (const p of me.listPrimitives()) { p.setAttribute("TANGENT", null); if (!k.getName().includes("kaart")) p.setAttribute("TEXCOORD_1", null); } }
  await d.transform(prune({ keepAttributes: true }), dedup({ propertyTypes: ["Accessor", "Texture"] }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizeColor: 16, quantizeTexcoord: 16, quantizePosition: 16, quantizeNormal: 10 }), textureCompress({ encoder: sharp, targetFormat: "webp", resize: [512, 512], quality: 84 }));
  const { EXTMeshoptCompression } = await import("@gltf-transform/extensions"); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(UIT + n + ".glb", d); console.log(n, (statSync(UIT + n + ".glb").size / 1e6).toFixed(2), "MB");
}
