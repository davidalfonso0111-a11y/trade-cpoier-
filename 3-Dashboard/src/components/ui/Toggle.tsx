"use client";

// Slide-schakelaar in een vak met de tekst erbij (geen gewone vinkjes).
export function Toggle({ label, hint, aan, onChange }: { label: string; hint?: string; aan: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={aan} className={"toggle-box" + (aan ? " aan" : "")}
      onClick={() => { onChange(!aan); try { navigator.vibrate?.(6); } catch { /* */ } }}>
      <span className="toggle-tekst">
        <span className="toggle-label">{label}</span>
        {hint ? <span className="toggle-hint">{hint}</span> : null}
      </span>
      <span className="schakelaar" aria-hidden="true"><span className="knop" /></span>
    </button>
  );
}
