"use client";
import { useMemo, useState } from "react";
import { LOCALE } from "@/lib/config";
import { fmtSigned } from "@/lib/format";
import type { DayPoint } from "@/lib/stats";

export function Calendar({ dagen, verberg, opDag }: { dagen: DayPoint[]; verberg: boolean; opDag: (datum: string) => void }) {
  const [maand, setMaand] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const map = useMemo(() => new Map(dagen.map((d) => [d.date, d])), [dagen]);
  const max = useMemo(() => Math.max(1, ...dagen.map((d) => Math.abs(d.pnl))), [dagen]);

  const eerste = (maand.getDay() + 6) % 7;
  const aantal = new Date(maand.getFullYear(), maand.getMonth() + 1, 0).getDate();
  const cellen: (number | null)[] = [...Array(eerste).fill(null), ...Array.from({ length: aantal }, (_, i) => i + 1)];
  const titel = maand.toLocaleDateString(LOCALE, { month: "long", year: "numeric" });
  const dagnamen = ["ma", "di", "wo", "do", "vr", "za", "zo"];
  const nu = new Date();
  const vandaag = nu.getFullYear() + "-" + String(nu.getMonth() + 1).padStart(2, "0") + "-" + String(nu.getDate()).padStart(2, "0");

  return (
    <div className="kalender">
      <div className="kalender-kop">
        <button className="ronde" onClick={() => setMaand(new Date(maand.getFullYear(), maand.getMonth() - 1, 1))} aria-label="Vorige maand">‹</button>
        <strong>{titel}</strong>
        <button className="ronde" onClick={() => setMaand(new Date(maand.getFullYear(), maand.getMonth() + 1, 1))} aria-label="Volgende maand">›</button>
      </div>
      <div className="kalender-grid">
        {dagnamen.map((d) => <span key={d} className="kalender-dag">{d}</span>)}
        {cellen.map((n, i) => {
          if (n === null) return <span key={"l" + i} />;
          const datum = maand.getFullYear() + "-" + String(maand.getMonth() + 1).padStart(2, "0") + "-" + String(n).padStart(2, "0");
          const p = map.get(datum);
          const sterkte = p ? 0.18 + 0.6 * (Math.abs(p.pnl) / max) : 0;
          const stijl = p ? { background: (p.pnl >= 0 ? "rgba(232,192,102," : "rgba(201,80,62,") + sterkte.toFixed(2) + ")" } : undefined;
          return (
            <button key={datum} disabled={!p} style={stijl} onClick={() => opDag(datum)}
              className={"cel" + (datum === vandaag ? " vandaag" : "") + (p ? " heeft" : "")}
              aria-label={p ? `${datum}: ${fmtSigned(p.pnl, verberg)}` : datum}>
              <span className="cel-nr">{n}</span>
              {p ? <span className="cel-bedrag">{verberg ? "•" : fmtSigned(p.pnl, false, true).replace("$", "").replace("US", "")}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
