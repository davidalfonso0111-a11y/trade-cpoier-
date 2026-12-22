"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const DOEL = ".glass, .btn, .nav-knop, .seg-knop, .chip, .toggle-box, .trade-rij, .account-rij, .kopie-rij, .rond, .cel, .jarvis-knop, .modal-sluit, .verdieping-label, .acc-rij";

// Eén luisteraar voor de hele pagina: elk glazen vlak weet waar het licht (je muis of vinger) staat.
export function VloeiendLicht() {
  useEffect(() => {
    let raf = 0, x = 0, y = 0, doel: Element | null = null, vorige: HTMLElement[] = [];
    const teken = () => {
      raf = 0;
      const nu: HTMLElement[] = [];
      for (let el = doel?.closest<HTMLElement>(DOEL) ?? null; el; el = el.parentElement?.closest<HTMLElement>(DOEL) ?? null) {
        const r = el.getBoundingClientRect();
        el.style.setProperty("--lx", x - r.left + "px"); el.style.setProperty("--ly", y - r.top + "px");
        // de kleur verschuift met de plek op het glas, zoals licht in een prisma
        el.style.setProperty("--tint", String(Math.round(185 + ((x - r.left) / Math.max(1, r.width)) * 75)));
        if (!el.hasAttribute("data-licht")) el.setAttribute("data-licht", "");
        nu.push(el);
      }
      vorige.forEach((e) => { if (!nu.includes(e)) e.removeAttribute("data-licht"); });
      vorige = nu;
    };
    const beweeg = (e: PointerEvent) => { x = e.clientX; y = e.clientY; doel = e.target as Element; if (!raf) raf = requestAnimationFrame(teken); };
    const weg = () => { doel = null; if (!raf) raf = requestAnimationFrame(teken); };
    const op = (e: PointerEvent) => { if (e.pointerType !== "mouse") weg(); };
    window.addEventListener("pointermove", beweeg, { passive: true });
    window.addEventListener("pointerdown", beweeg, { passive: true });
    window.addEventListener("pointerup", op); window.addEventListener("pointercancel", op);
    document.documentElement.addEventListener("pointerleave", weg);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", beweeg); window.removeEventListener("pointerdown", beweeg); window.removeEventListener("pointerup", op); window.removeEventListener("pointercancel", op); document.documentElement.removeEventListener("pointerleave", weg); };
  }, []);
  return null;
}

// Glasdruppel die onder het actieve tabblad ligt en naar het volgende glijdt.
export function Druppel({ actief }: { actief: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState<{ x: number; y: number; b: number; h: number } | null>(null);
  const [rek, setRek] = useState(0);
  useLayoutEffect(() => {
    const ouder = ref.current?.parentElement; if (!ouder) return;
    const meet = () => { const a = ouder.querySelector<HTMLElement>(":scope > .aan"); if (a) setV({ x: a.offsetLeft, y: a.offsetTop, b: a.offsetWidth, h: a.offsetHeight }); };
    meet(); setRek((n) => n + 1);
    const ro = new ResizeObserver(meet); ro.observe(ouder); return () => ro.disconnect();
  }, [actief]);
  return <span ref={ref} className="druppel" aria-hidden="true" style={v ? { transform: `translate(${v.x}px, ${v.y}px)`, width: v.b, height: v.h, opacity: 1 } : undefined}><i key={rek} /></span>;
}
