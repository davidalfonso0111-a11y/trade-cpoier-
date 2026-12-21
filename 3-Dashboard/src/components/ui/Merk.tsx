export function Merk({ klein }: { klein?: boolean }) {
  const s = klein ? 34 : 42;
  return (
    <div className="merk" aria-label="DALFON Trading">
      <svg viewBox="0 0 64 64" width={s} height={s} aria-hidden="true">
        <defs><linearGradient id={klein ? "dm1" : "dm2"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1d4ed8" /><stop offset=".6" stopColor="#3b82f6" /><stop offset="1" stopColor="#22d3ee" /></linearGradient></defs>
        <rect width="64" height="64" rx="17" fill={`url(#${klein ? "dm1" : "dm2"})`} />
        <path d="M22 16h10a16 16 0 0 1 0 32H22z" fill="none" stroke="#fff" strokeWidth="5.5" strokeLinejoin="round" />
      </svg>
      <div aria-hidden="true"><b>DALFON</b><span>Trading</span></div>
    </div>
  );
}
