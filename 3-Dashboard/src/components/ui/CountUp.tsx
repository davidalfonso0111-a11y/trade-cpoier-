"use client";
import { useEffect, useRef, useState } from "react";

// Getal dat zacht naar zijn nieuwe waarde rolt in plaats van te verspringen.
export function CountUp({ waarde, formaat, duur = 900 }: { waarde: number; formaat: (v: number) => string; duur?: number }) {
  const [toon, setToon] = useState(waarde);
  const van = useRef(waarde);
  const raf = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const begin = van.current;
    if (begin === waarde || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { van.current = waarde; setToon(waarde); return; }
    const stap = (nu: number) => {
      const p = Math.min(1, (nu - start) / duur);
      const e = 1 - Math.pow(1 - p, 4);
      const v = begin + (waarde - begin) * e;
      van.current = v;
      setToon(v);
      if (p < 1) raf.current = requestAnimationFrame(stap);
    };
    raf.current = requestAnimationFrame(stap);
    return () => cancelAnimationFrame(raf.current);
  }, [waarde, duur]);
  return <>{formaat(toon)}</>;
}
