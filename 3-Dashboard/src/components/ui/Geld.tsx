"use client";
import { useEffect, useRef, useState } from "react";
import { fmtSigned } from "@/lib/format";
import { CountUp } from "./CountUp";

// Eén levend bedrag: rolt naar zijn nieuwe waarde en licht groen of rood op als het verandert.
export function Geld({ cent, verberg = false, rond = false, neutraal = false, className = "" }: {
  cent: number; verberg?: boolean; rond?: boolean; neutraal?: boolean; className?: string;
}) {
  const vorige = useRef(cent);
  const [puls, setPuls] = useState<{ r: "op" | "neer"; n: number } | null>(null);
  useEffect(() => {
    if (cent === vorige.current) return;
    const r = cent > vorige.current ? "op" as const : "neer" as const;
    vorige.current = cent;
    setPuls((p) => ({ r, n: (p?.n ?? 0) + 1 }));
  }, [cent]);
  const kleur = neutraal ? "" : cent > 0 ? "plus" : cent < 0 ? "min" : "nul";
  // twee namen om en om, zodat de gloed bij elke wijziging opnieuw start zonder het getal te resetten
  const stijl = puls && !verberg ? { animationName: (puls.r === "op" ? "geldOp" : "geldNeer") + (puls.n % 2 ? "" : "2") } : undefined;
  return (
    <span className={`geld ${kleur} ${puls && !verberg ? puls.r : ""} ${className}`} style={stijl}>
      {verberg ? "••••" : <CountUp waarde={cent} formaat={(v) => fmtSigned(rond ? Math.round(v / 100) * 100 : Math.round(v), false, rond)} />}
    </span>
  );
}
