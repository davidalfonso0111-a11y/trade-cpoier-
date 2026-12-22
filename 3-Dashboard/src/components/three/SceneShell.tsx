"use client";
import { Canvas } from "@react-three/fiber";
import { AgXToneMapping } from "three";
import { Component, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useDevice } from "./device";
import { startPointer } from "./pointer";

class Grens extends Component<{ children: ReactNode; fallback: ReactNode }, { stuk: boolean }> {
  state = { stuk: false };
  static getDerivedStateFromError() { return { stuk: true }; }
  componentDidCatch() { /* de pagina blijft werken zonder 3D */ }
  render() { return this.state.stuk ? this.props.fallback : this.props.children; }
}

interface Props {
  children: ReactNode;
  camera?: { position: [number, number, number]; fov?: number };
  className?: string;
  fixed?: boolean;           // als achtergrond over het hele scherm
  ariaLabel?: string;
  onCreated?: () => void;
}

// Één plek voor alle 3D-regels: pauzeert buiten beeld en in een verborgen tabblad,
// begrenst de resolutie op telefoons en valt netjes terug als WebGL ontbreekt.
export function SceneShell({ children, camera, className, fixed, ariaLabel }: Props) {
  const dev = useDevice();
  const ref = useRef<HTMLDivElement>(null);
  const [zichtbaar, setZichtbaar] = useState(true);
  const [tabActief, setTabActief] = useState(true);

  useEffect(() => { startPointer(); }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el || fixed) return;
    const io = new IntersectionObserver(([e]) => setZichtbaar(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, [fixed]);
  useEffect(() => {
    const f = () => setTabActief(!document.hidden);
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, []);

  const leeg = <div className="scene-fallback" aria-hidden="true" />;
  return (
    <div ref={ref} className={className} role="img" aria-label={ariaLabel ?? "3D-weergave"}>
      {dev.ready && dev.webgl ? (
        <Grens fallback={leeg}>
          <Canvas
            dpr={dev.low ? [1, 1.6] : [1, 2]}
            frameloop={dev.reduced ? "demand" : zichtbaar && tabActief ? "always" : "never"}
            camera={{ position: camera?.position ?? [0, 0, 6], fov: camera?.fov ?? 45 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: AgXToneMapping, toneMappingExposure: 1.45 }}
            style={{ pointerEvents: fixed ? "none" : "auto", touchAction: "pan-y" }}
          >
            <Suspense fallback={null}>{children}</Suspense>
          </Canvas>
        </Grens>
      ) : dev.ready ? leeg : null}
    </div>
  );
}
