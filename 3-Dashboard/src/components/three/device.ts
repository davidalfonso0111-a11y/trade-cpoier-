"use client";
import { useEffect, useState } from "react";

export interface DeviceInfo {
  ready: boolean;
  low: boolean;       // telefoon of zwakke pc: minder deeltjes, lagere resolutie
  reduced: boolean;   // gebruiker wil weinig beweging
  webgl: boolean;
}

const START: DeviceInfo = { ready: false, low: false, reduced: false, webgl: true };
let cache: DeviceInfo | null = null;

// Eén keer meten voor de hele pagina. (Elke meting die een WebGL-context opent, kost een van de beperkte contexten.)
function meet(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const wens = new URLSearchParams(location.search).get("kwaliteit");   // ?kwaliteit=hoog of laag
  const low = wens ? wens === "laag" : window.innerWidth < 820 || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let webgl = true;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { webgl = false; }
  return { ready: true, low, reduced, webgl };
}

export function useDevice(): DeviceInfo {
  const [info, setInfo] = useState<DeviceInfo>(cache ?? START);
  useEffect(() => {
    if (!cache) cache = meet();
    setInfo(cache);
  }, []);
  return info;
}
