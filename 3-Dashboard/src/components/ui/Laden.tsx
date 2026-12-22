"use client";
import type { CSSProperties } from "react";

export function Ijs({ h = 18, b = "100%", r }: { h?: number; b?: number | string; r?: number }) {
  return <div className="ijs" style={{ height: h, width: b, ...(r ? { borderRadius: r } : {}) } as CSSProperties} />;
}
// Vorm van het overzicht terwijl de cijfers binnenkomen, zodat er nooit een leeg scherm staat.
export function LaadSectie() {
  return (
    <div className="sectie" role="status" aria-label="Je gegevens worden geladen">
      <div className="glass held">
        <div className="held-links"><Ijs h={18} b="34%" /><Ijs h={74} b="78%" r={18} /><Ijs h={16} b="52%" /><Ijs h={58} b="100%" r={16} /></div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "center", gap: 7, padding: 34 }}>
          {[34, 46, 46, 46, 46, 46, 58].map((b, i) => <Ijs key={i} h={42} b={b + "%"} r={8} />)}
        </div>
      </div>
      <div className="glass cijfers">{Array.from({ length: 5 }).map((_, i) => <div key={i}><Ijs h={13} b="60%" /><div style={{ height: 9 }} /><Ijs h={27} b="80%" /></div>)}</div>
      <div className="glass paneel"><Ijs h={20} b="22%" /><div style={{ height: 16 }} /><Ijs h={230} r={18} /></div>
    </div>
  );
}
export function LaadRijen({ n = 4 }: { n?: number }) {
  return <div role="status" aria-label="Laden" style={{ display: "flex", flexDirection: "column", gap: 10 }}>{Array.from({ length: n }).map((_, i) => <Ijs key={i} h={58} r={16} />)}</div>;
}
