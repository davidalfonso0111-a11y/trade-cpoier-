"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO, getSupabase } from "@/lib/supabase";
import { fmtDateLong, fmtDuration, fmtSigned, fmtTime } from "@/lib/format";
import type { TradeGroup, TradeImage } from "@/lib/types";
import { Btn } from "./ui/Btn";

async function verkleind(f: File): Promise<Blob> {
  const bmp = await createImageBitmap(f);
  const s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Foto omzetten mislukt"))), "image/jpeg", 0.86));
}

export function TradeDrawer({ groep, verberg, sluit, zetNotitie, verwijder, uid }: {
  groep: TradeGroup; verberg: boolean; sluit: () => void;
  zetNotitie: (id: string, n: string) => Promise<string | null>;
  verwijder: (id: string) => Promise<string | null>;
  uid: string | null;
}) {
  const t = groep.master;
  const [notitie, setNotitie] = useState(t.note ?? "");
  const [opgeslagen, setOpgeslagen] = useState(false);
  const [fout, setFout] = useState<string | null>(null);
  const [fotos, setFotos] = useState<{ img: TradeImage; url: string }[]>([]);
  const [groot, setGroot] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const invoer = useRef<HTMLInputElement>(null);

  const laadFotos = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.from("trade_images").select("*").eq("trade_id", t.id).order("position");
    const lijst = (data ?? []) as TradeImage[];
    if (!lijst.length) { setFotos([]); return; }
    const { data: urls } = await sb.storage.from("trade-images").createSignedUrls(lijst.map((i) => i.image_path), 3600);
    setFotos(lijst.map((img, i) => ({ img, url: urls?.[i]?.signedUrl ?? "" })).filter((f) => f.url));
  }, [t.id]);
  useEffect(() => { laadFotos(); }, [laadFotos]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") { if (groot) setGroot(null); else sluit(); } };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [sluit, groot]);

  async function bewaarNotitie() {
    const f = await zetNotitie(t.id, notitie.slice(0, 1000));
    setFout(f); setOpgeslagen(!f);
    if (!f) setTimeout(() => setOpgeslagen(false), 1800);
  }

  async function kiesFotos(lijst: FileList | null) {
    const sb = getSupabase();
    if (!lijst || !sb || !uid) return;
    setBezig(true); setFout(null);
    try {
      let pos = fotos.length;
      for (const f of Array.from(lijst).slice(0, 6)) {
        const blob = await verkleind(f);
        const pad = `${uid}/${t.id}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from("trade-images").upload(pad, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        const ins = await sb.from("trade_images").insert({ trade_id: t.id, image_path: pad, position: pos++ });
        if (ins.error) throw ins.error;
      }
      await laadFotos();
    } catch (e) {
      setFout(e instanceof Error ? e.message : "Uploaden mislukt");
    }
    setBezig(false);
  }

  async function weg() {
    if (!confirm("Deze trade verwijderen? Dit kan niet ongedaan worden.")) return;
    const f = await verwijder(t.id);
    if (f) setFout(f); else sluit();
  }

  const rij = (l: string, w: string) => (<div className="detail"><span>{l}</span><strong>{w}</strong></div>);

  return (
    <div className="modal-achter" onClick={sluit}>
      <aside className="glass drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Trade-details">
        <div className="modal-kop">
          <div>
            <h2>{t.instrument ?? "Handmatige trade"} {t.direction ? <span className={"richting " + t.direction}>{t.direction}</span> : null}</h2>
            <p className="zacht">{fmtDateLong(t.trade_date)}</p>
          </div>
          <button className="modal-sluit" onClick={sluit} aria-label="Sluiten">×</button>
        </div>

        <div className="drawer-held">
          <span className={"badge badge-" + groep.outcome}>{groep.outcome}</span>
          <strong className={"drawer-bedrag " + (groep.pnl > 0 ? "plus" : groep.pnl < 0 ? "min" : "nul")}>{fmtSigned(groep.pnl, verberg)}</strong>
        </div>

        <div className="details">
          {t.entry_time ? rij("Instap", fmtTime(t.entry_time)) : null}
          {t.exit_time ? rij("Uitstap", fmtTime(t.exit_time)) : null}
          {t.duration_seconds != null ? rij("Duur", fmtDuration(t.duration_seconds)) : null}
          {t.entry_price != null ? rij("Instapprijs", String(t.entry_price)) : null}
          {t.exit_price != null ? rij("Uitstapprijs", String(t.exit_price)) : null}
          {t.contracts != null ? rij("Contracten (hoofdaccount)", String(t.contracts)) : null}
        </div>

        {groep.rows.length > 1 || groep.rows[0].account ? (
          <section>
            <h3>Per account</h3>
            <div className="acc-lijst">
              {groep.rows.map((r) => (
                <div key={r.id} className="acc-rij">
                  <span>{r.account ?? "Handmatig"}{r.contracts ? ` · ${r.contracts}×` : ""}</span>
                  <strong className={r.pnl_cents > 0 ? "plus" : r.pnl_cents < 0 ? "min" : "nul"}>{fmtSigned(r.pnl_cents, verberg)}</strong>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section>
          <h3>Waarom deze trade?</h3>
          <textarea rows={4} maxLength={1000} value={notitie} onChange={(e) => setNotitie(e.target.value)} placeholder="Je setup, je reden, wat je leerde." />
          <div className="rij-knoppen">
            <span className="zacht">{opgeslagen ? "Opgeslagen" : `${notitie.length}/1000`}</span>
            <Btn klein onClick={bewaarNotitie}>Notitie opslaan</Btn>
          </div>
        </section>

        <section>
          <h3>Screenshots</h3>
          {DEMO ? <p className="zacht">In de demo kun je geen foto's uploaden. Met je eigen database werkt het direct.</p> : (
            <>
              <div className="fotos">
                {fotos.map((f) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <button key={f.img.id} className="foto" onClick={() => setGroot(f.url)}><img src={f.url} alt="Screenshot van de trade" loading="lazy" /></button>
                ))}
                <button className="foto toevoegen" onClick={() => invoer.current?.click()} disabled={bezig}>{bezig ? "Bezig..." : "+ Foto"}</button>
              </div>
              <input ref={invoer} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { kiesFotos(e.target.files); e.currentTarget.value = ""; }} />
            </>
          )}
        </section>

        {fout ? <p className="melding melding-fout" role="alert">{fout}</p> : null}
        {t.source === "manual" ? <div className="rij-knoppen"><Btn soort="gevaar" klein onClick={weg}>Trade verwijderen</Btn></div> : <p className="zacht klein-tekst">Automatisch gelogde trades staan vast. Alleen notitie en screenshots kun je aanpassen.</p>}
      </aside>
      {groot ? (
        <div className="lightbox" onClick={(e) => { e.stopPropagation(); setGroot(null); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={groot} alt="Screenshot groot" />
        </div>
      ) : null}
    </div>
  );
}
