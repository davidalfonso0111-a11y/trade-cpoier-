"use client";
import { useRef, type HTMLAttributes, type ReactNode } from "react";

// Glazen kaart die meekantelt met muis of vinger, met een lichtreflectie die je volgt.
export function Tilt({ children, className = "", max = 7, ...rest }: { children: ReactNode; className?: string; max?: number } & HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const beweeg = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--ry", ((x - 0.5) * max * 2).toFixed(2) + "deg");
    el.style.setProperty("--rx", ((0.5 - y) * max * 2).toFixed(2) + "deg");
    el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
    el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
  };
  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return (
    <div ref={ref} className={"glass tilt " + className} onPointerMove={beweeg} onPointerLeave={reset} onPointerCancel={reset} {...rest}>
      <div className="tilt-glare" aria-hidden="true" />
      {children}
    </div>
  );
}
