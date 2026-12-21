"use client";
import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type Soort = "goud" | "glas" | "stil" | "gevaar";

// Knop die echt voelt: indrukken met diepte, gouden golfje op de plek van je vinger, korte trilling op de telefoon.
export function Btn({ soort = "glas", klein, children, className = "", onPointerDown, ...rest }:
  { soort?: Soort; klein?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useRef<HTMLButtonElement>(null);
  const druk = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--px", e.clientX - r.left + "px");
      el.style.setProperty("--py", e.clientY - r.top + "px");
      el.classList.remove("golf");
      void el.offsetWidth;
      el.classList.add("golf");
    }
    try { if (!rest.disabled) navigator.vibrate?.(8); } catch { /* niet elke browser trilt */ }
    onPointerDown?.(e);
  };
  return (
    <button ref={ref} type="button" className={`btn btn-${soort}${klein ? " btn-klein" : ""} ${className}`} onPointerDown={druk} {...rest}>
      <span className="btn-inhoud">{children}</span>
    </button>
  );
}
