"use client";

import { useEffect, useRef } from "react";

/**
 * Bewegingslaag voor de hele site. Verandert nooit de indeling (alleen transform en opacity), dus er verspringt niets.
 *  - vlakken en grafieken onder de vouw komen pas tot leven als je ernaartoe scrolt
 *  - kaarten kantelen in 3D mee met je muis
 *  - fijn ijsstof drijft achter het glas
 */
const VLAK = ".sectie .glass";
const UIT = "cubic-bezier(0.16, 1, 0.3, 1)";

function tekenGrafiek(vlak: Element, wacht: number) {
  vlak.querySelectorAll<SVGElement>(".an-staaf").forEach((s, i) => {
    s.animate([{ transform: "scaleY(0)" }, { transform: "scaleY(1)" }], { duration: 850, delay: wacht + Math.min(i, 24) * 38, easing: "cubic-bezier(0.2, 1.25, 0.35, 1)", fill: "backwards" });
  });
  vlak.querySelectorAll<SVGElement>(".an-lijn").forEach((s) => {
    s.animate([{ clipPath: "inset(-40px 100% -40px -20px)" }, { clipPath: "inset(-40px -20px -40px -20px)" }], { duration: 1500, delay: wacht, easing: UIT, fill: "backwards" });
  });
  vlak.querySelectorAll<SVGElement>(".an-ring").forEach((s) => {
    s.animate([{ transform: "rotate(-70deg) scale(0.55)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 1100, delay: wacht, easing: UIT, fill: "backwards" });
  });
}

export function Beweging() {
  const doek = useRef<HTMLCanvasElement>(null);

  // vlakken en grafieken die in beeld komen
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gezien = new WeakSet<Element>();
    const io = new IntersectionObserver(
      (lijst) => {
        let n = 0;
        for (const e of lijst) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          const wacht = n++ * 90;
          (e.target as HTMLElement).animate(
            [{ opacity: 0, transform: "perspective(1100px) translateY(46px) rotateX(-9deg) scale(0.965)" }, { opacity: 1, transform: "perspective(1100px) translateY(0) rotateX(0) scale(1)" }],
            { duration: 900, delay: wacht, easing: UIT, fill: "backwards" },
          );
          tekenGrafiek(e.target, wacht + 160);
        }
      },
      { threshold: 0.04 },
    );
    const neem = (wortel: ParentNode) => {
      wortel.querySelectorAll(VLAK).forEach((el) => {
        if (gezien.has(el) || el.parentElement?.closest(VLAK)) return;
        gezien.add(el);
        // wat al in beeld staat, komt op via de stijl zelf; alleen de grafiek erin nog tekenen
        if (el.getBoundingClientRect().top < window.innerHeight) tekenGrafiek(el, 260);
        else io.observe(el);
      });
    };
    neem(document);
    const mo = new MutationObserver((lijst) => {
      if (lijst.some((m) => [...m.addedNodes].some((k) => k.nodeType === 1 && !(k as Element).closest("svg")))) neem(document);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);

  // kaarten kantelen mee met de muis: kleine vlakken meer, grote maar een beetje
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let vlak: HTMLElement | null = null, raf = 0, x = 0, y = 0;
    const los = () => { if (vlak) { vlak.classList.remove("kantel"); vlak = null; } };
    const zet = () => {
      raf = 0;
      if (!vlak) return;
      const r = vlak.getBoundingClientRect(), sterk = Math.min(5, 1500 / Math.max(r.width, r.height));
      vlak.style.setProperty("--ry", `${(((x - r.left) / r.width - 0.5) * 2 * sterk).toFixed(2)}deg`);
      vlak.style.setProperty("--rx", `${((0.5 - (y - r.top) / r.height) * 2 * sterk).toFixed(2)}deg`);
      vlak.style.setProperty("--px", ((x / window.innerWidth - 0.5) * 2).toFixed(3));
    };
    const beweeg = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(VLAK) ?? null;
      const bezig = el && (el.contains(document.activeElement) || el.querySelector("canvas:not(.hartslag), [role='dialog'], [role='menu'], .fixed") || el.closest(".geen-kantel, [role='dialog']"));
      const nieuw = el && !bezig && !e.buttons ? el : null;
      if (nieuw !== vlak) { los(); vlak = nieuw; vlak?.classList.add("kantel"); }
      x = e.clientX; y = e.clientY;
      document.documentElement.style.setProperty("--mx", (x / window.innerWidth - 0.5).toFixed(3));
      document.documentElement.style.setProperty("--my", (y / window.innerHeight - 0.5).toFixed(3));
      if (!raf) raf = requestAnimationFrame(zet);
    };
    window.addEventListener("pointermove", beweeg, { passive: true });
    document.documentElement.addEventListener("pointerleave", los);
    return () => { cancelAnimationFrame(raf); los(); window.removeEventListener("pointermove", beweeg); document.documentElement.removeEventListener("pointerleave", los); };
  }, []);

  // ijsstof: langzaam stijgende lichtpuntjes, dertig beelden per seconde en stil als het tabblad weg is
  useEffect(() => {
    const el = doek.current, c = el?.getContext("2d");
    if (!el || !c || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, b = 0, h = 0, laatst = 0;
    const maat = () => { b = el.width = window.innerWidth; h = el.height = window.innerHeight; };
    maat();
    window.addEventListener("resize", maat);
    const stof = Array.from({ length: b < 700 ? 22 : 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.9, v: 0.006 + Math.random() * 0.014, f: Math.random() * 7 }));
    const teken = (t: number) => {
      raf = requestAnimationFrame(teken);
      if (t - laatst < 33 || document.hidden) return;
      const dt = Math.min(0.1, (t - laatst) / 1000);
      laatst = t;
      c.clearRect(0, 0, b, h);
      for (const s of stof) {
        s.y -= s.v * dt;
        if (s.y < -0.02) { s.y = 1.02; s.x = Math.random(); }
        const px = (s.x + Math.sin(t / 4200 + s.f) * 0.012) * b;
        c.globalAlpha = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(t / 1300 + s.f * 3));
        c.fillStyle = s.f > 4 ? "#7fe9ff" : "#cfe6ff";
        c.beginPath(); c.arc(px, s.y * h, s.r, 0, 7); c.fill();
      }
    };
    raf = requestAnimationFrame(teken);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", maat); };
  }, []);

  return <canvas ref={doek} className="ijsstof" aria-hidden="true" />;
}
