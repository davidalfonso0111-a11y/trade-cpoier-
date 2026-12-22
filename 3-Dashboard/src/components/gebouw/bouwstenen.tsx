import * as THREE from "three";

// beeld op canvas tekenen en als scherpe textuur gebruiken
export function maakTextuur(b: number, h: number, teken: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas"); el.width = b; el.height = h; teken(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
