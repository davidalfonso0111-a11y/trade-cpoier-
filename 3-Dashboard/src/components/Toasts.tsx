"use client";

export interface Toast { id: number; tekst: string; soort: "TP" | "BE" | "SL" | "info"; }

export function Toasts({ lijst, sluit }: { lijst: Toast[]; sluit: (id: number) => void }) {
  return (
    <div className="toasts" aria-live="polite">
      {lijst.map((t) => (
        <button key={t.id} className={"toast toast-" + t.soort} onClick={() => sluit(t.id)}>
          <span className="toast-stip" />
          <span>{t.tekst}</span>
        </button>
      ))}
    </div>
  );
}
