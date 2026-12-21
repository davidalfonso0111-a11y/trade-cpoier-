// Gedeelde muis- en vingerpositie (-1..1) voor de parallax in alle 3D-scènes.
export const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
let gestart = false;

export function startPointer() {
  if (gestart || typeof window === "undefined") return;
  gestart = true;
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    },
    { passive: true },
  );
}

export function smoothPointer(dt: number) {
  const k = Math.min(1, dt * 4);
  pointer.x += (pointer.tx - pointer.x) * k;
  pointer.y += (pointer.ty - pointer.y) * k;
}
