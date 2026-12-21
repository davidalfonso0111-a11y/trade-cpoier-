"use client";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { useDevice } from "./device";

// Filmische gloed: alleen wat echt licht geeft, straalt. Op zwakke toestellen uit.
export function Gloed({ sterkte = 1.1 }: { sterkte?: number }) {
  const dev = useDevice();
  if (dev.low) return null;
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={sterkte} luminanceThreshold={0.62} luminanceSmoothing={0.25} radius={0.72} />
      <Vignette offset={0.28} darkness={0.72} />
    </EffectComposer>
  );
}
