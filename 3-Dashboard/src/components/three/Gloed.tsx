"use client";
import { Bloom, EffectComposer, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useDevice } from "./device";

// Zachte gloed rond echte lichtbronnen, met filmische kleuren. Op telefoons uit: daar doet de renderer zelf de kleuren.
export function Gloed({ sterkte = 0.35 }: { sterkte?: number }) {
  const dev = useDevice();
  if (dev.low) return null;
  return (
    <EffectComposer multisampling={4}>
      <Bloom mipmapBlur intensity={sterkte} luminanceThreshold={1.6} luminanceSmoothing={0.4} radius={0.62} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
}
