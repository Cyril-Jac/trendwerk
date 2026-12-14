// Diagramme ohne Bibliothek, von Hand in SVG gezeichnet:
// – Diagramm: Renditen seit einem Startpunkt (bis drei Reihen), Zeitraum 1M/3M/alles (neu auf den Fensterbeginn bezogen),
//   Vorsprung als Fläche zwischen zwei Reihen (grün darüber, rot darunter, per clipPath), Ereignis-Marken auf der Zeitachse,
//   Fadenkreuz per Maus, Finger (horizontal wischen) oder Pfeiltasten, Tabelle als Alternative.
// – Kurschart: Tageskerzen (Eröffnung, Hoch, Tief, Schluss) mit Stopp, Einstieg/Limit und Ziel als Linien und denselben Marken;
//   bei zu vielen Tagen für die Breite stattdessen Schlusslinie mit Band Hoch–Tief.
import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { datum, kurs, pct } from "./format.js";
import type { Kurszeile } from "./typen.js";

export interface Reihe { name: string; punkte: { d: string; v: number }[] }
export interface Marke { d: string; text: string; art?: "ein" | "aus" | "haltung" }
export interface Stufe { wert: number; name: string; art: "stopp" | "ziel" | "ein" | "limit" | "aus" }
type Zeitraum = "1M" | "3M" | "1J" | "kauf" | "alle";
const L = 50, O = 14, U = 34;

// ------------------------------------------------------------------ gemeinsame Teile
export function useBreite(abh: unknown): [RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [B, setB] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setB(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [abh]);
  return [ref, B];
}

/** Erster Tag im gewählten Zeitraum (Kalendertage zurück vom letzten Tag). */
function ab(tage: string[], z: Zeitraum, kauf?: string | null): string {
  if (z === "alle" || !tage.length) return tage[0] || "";
  if (z === "kauf" && kauf) {   // zwei Wochen vor dem ersten Kauf, damit der Kauftag nicht am Rand klebt
    const k = new Date(kauf + "T12:00:00Z");
    k.setUTCDate(k.getUTCDate() - 14);
    return k.toISOString().slice(0, 10);
  }
  const d = new Date(tage[tage.length - 1] + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - (z === "1M" ? 31 : z === "3M" ? 92 : 365));
  return d.toISOString().slice(0, 10);
}
function spanne(tage: string[]): number { return tage.length > 1 ? (Date.parse(tage[tage.length - 1]) - Date.parse(tage[0])) / 864e5 : 0; }

const ZR_TEXT: Record<Zeitraum, string> = { "1M": "1M", "3M": "3M", "1J": "1J", kauf: "Seit Kauf", alle: "Alles" };
function ZeitraumWahl({ tage, wert, setzen, kauf }: { tage: string[]; wert: Zeitraum; setzen: (z: Zeitraum) => void; kauf?: string | null }) {
  const s = spanne(tage);
  const seitKauf = kauf && tage.length ? spanne([kauf, tage[tage.length - 1]]) : 0;
  const opt = ([["1M", 40], ["3M", 100], ["1J", 400]] as [Zeitraum, number][]).filter(([, min]) => s > min);
  // «Seit Kauf» nur, wenn der Kauf im Archiv liegt und sich vom ganzen Archiv und von 1M/3M unterscheidet
  const mitKauf = !!kauf && kauf > tage[0] && seitKauf > 45 && s - seitKauf > 60;
  const alle: Zeitraum[] = [...opt.map(([z]) => z), ...(mitKauf ? ["kauf" as Zeitraum] : []), "alle"];
  if (alle.length < 2) return null;
  return (
    <span class="zeitraum" role="group" aria-label="Zeitraum">
      {alle.map((z) => <button key={z} type="button" aria-pressed={z === wert ? "true" : "false"} onClick={() => setzen(z)}>{ZR_TEXT[z]}</button>)}
    </span>
  );
}

export function schoeneSchritte(lo: number, hi: number, n = 4): number[] {
  const roh = (hi - lo) / n;
  const mag = Math.pow(10, Math.floor(Math.log10(roh)));
  const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= roh) || roh;
  const aus: number[] = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) aus.push(Math.round(v / s) * s);
  return aus;
}
export function entzerren(ys: number[], abstand: number): number[] {
  const idx = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < idx.length; k++) if (idx[k].y - idx[k - 1].y < abstand) idx[k].y = idx[k - 1].y + abstand;
  const aus = new Array(ys.length);
  for (const z of idx) aus[z.i] = z.y;
  return aus;
}

/** Fadenkreuz-Steuerung: Maus, Finger (horizontal; senkrechtes Wischen scrollt weiter) und Pfeiltasten. */
function useZeiger(n: number, x0: number, breite: number, B: number) {
  const [z, setZ] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const bewegen = (e: PointerEvent) => {
    const r = ref.current?.getBoundingClientRect(); if (!r) return;
    const px = ((e.clientX - r.left) / r.width) * B;
    setZ(Math.max(0, Math.min(n - 1, Math.round(((px - x0) / breite) * (n - 1)))));
  };
  const taste = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); setZ((v) => Math.max(0, (v ?? n - 1) - 1)); }
    if (e.key === "ArrowRight") { e.preventDefault(); setZ((v) => Math.min(n - 1, (v ?? 0) + 1)); }
  };
  const props = {
    ref, tabIndex: 0, onPointerMove: bewegen as unknown as (e: Event) => void, onPointerDown: bewegen as unknown as (e: Event) => void,
    onPointerLeave: () => setZ(null), onKeyDown: taste as unknown as (e: Event) => void, onFocus: () => setZ(n - 1), onBlur: () => setZ(null),
  };
  return { z, props };
}

/** Marken unten an der Zeitachse: Dreieck je Ereignis, feine Linie durchs Bild. */
function Marken({ marken, x, tage, O: oben, H }: { marken: Marke[]; x: (d: string) => number; tage: string[]; O: number; H: number }) {
  return <g class="marken" aria-hidden="true">{marken.map((m, i) => {
    const d = m.d.slice(0, 10) < tage[0] ? null : tage.find((t) => t >= m.d.slice(0, 10)); if (!d) return null;
    const px = x(d), y = H - U + 6;
    return <g key={i} class={`marke-${m.art || "haltung"}`}><line x1={px} x2={px} y1={oben} y2={H - U} /><path d={`M${px - 5},${y + 8}L${px},${y}L${px + 5},${y + 8}Z`} /></g>;
  })}</g>;
}
function markenAm(marken: Marke[] | undefined, tage: string[], i: number): Marke[] {
  if (!marken) return [];
  return marken.filter((m) => m.d.slice(0, 10) >= tage[0] && tage.find((t) => t >= m.d.slice(0, 10)) === tage[i]);
}

function Kopf({ titel, tabelle, setTabelle, kinder }: { titel: string; tabelle: boolean; setTabelle: (b: boolean) => void; kinder?: ComponentChildren }) {
  return (
    <div class="zeile diagramm-kopf">
      <figcaption class="meta">{titel}</figcaption>
      <span class="diagramm-steuer">{kinder}
        <button type="button" class="knopf leise klein" onClick={() => setTabelle(!tabelle)} aria-pressed={tabelle ? "true" : "false"}>{tabelle ? "Diagramm" : "Tabelle"}</button></span>
    </div>
  );
}

function Tip({ x, B, children }: { x: number; B: number; children: ComponentChildren }) {
  return <div class="tip" style={`left:${Math.min(B - 176, Math.max(0, x + (x > B / 2 ? -176 : 14)))}px;top:8px`} aria-live="polite">{children}</div>;
}

// ------------------------------------------------------------------ Renditen
export function Diagramm({ titel, reihen, beschreibung, flaeche, flaecheText, marken }: { titel: string; reihen: Reihe[]; beschreibung?: string; flaeche?: [number, number]; flaecheText?: string; marken?: Marke[] }) {
  const [tabelle, setTabelle] = useState(false);
  const [zr, setZr] = useState<Zeitraum>("alle");
  const [huelle, B] = useBreite(tabelle);
  const id = useId();
  const alleTage = useMemo(() => [...new Set(reihen.flatMap((x) => x.punkte.map((p) => p.d)))].sort(), [reihen]);
  const start = ab(alleTage, zr);
  // Im Fenster neu auf den ersten Tag beziehen: (1 + v) / (1 + v₀) − 1
  const r = reihen.map((s) => {
    const p = s.punkte.filter((q) => q.d >= start);
    const v0 = p[0]?.v ?? 0;
    return { name: s.name, punkte: p.map((q) => ({ d: q.d, v: (1 + q.v) / (1 + v0) - 1 })) };
  }).filter((x) => x.punkte.length > 1).slice(0, 3);
  const tage = alleTage.filter((d) => d >= start);
  const schmal = B < 480;
  const R = schmal ? 12 : 116;
  const H = Math.round(Math.min(300, Math.max(220, B * 0.58)));
  const { z, props } = useZeiger(tage.length, L, B - L - R, B);
  if (!r.length || tage.length < 2) return <p class="meta">Für ein Diagramm fehlen noch Kurse (mindestens zwei Handelstage).</p>;
  const werte = r.flatMap((x) => x.punkte.map((p) => p.v));
  let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
  const rand = (hi - lo) * 0.08 || 0.01;
  lo -= rand; hi += rand;
  const x = (d: string) => L + (tage.indexOf(d) / (tage.length - 1)) * (B - L - R);
  const y = (v: number) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
  const linie = (p: { d: string; v: number }[]) => p.map((q, i) => `${i ? "L" : "M"}${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
  const endY = entzerren(r.map((s) => y(s.punkte[s.punkte.length - 1].v)), 15);
  const wertAm = (s: Reihe, d: string) => { let w: number | null = null; for (const p of s.punkte) { if (p.d <= d) w = p.v; } return w; };
  const zd = z != null ? tage[z] : null;
  const [fi, fj] = flaeche || [-1, -1];
  const a = r.find((s) => s.name === reihen[fi]?.name), b = r.find((s) => s.name === reihen[fj]?.name);
  const bPunkte = b ? b.punkte.map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join(" L") : "";
  const x0 = b ? x(b.punkte[0].d) : 0, x1 = b ? x(b.punkte[b.punkte.length - 1].d) : 0;
  const letzte = r[0].punkte[r[0].punkte.length - 1];

  return (
    <figure class="diagramm">
      <Kopf titel={titel} tabelle={tabelle} setTabelle={setTabelle} kinder={<ZeitraumWahl tage={alleTage} wert={zr} setzen={setZr} />} />
      <ul class="legende">
        {r.map((s, i) => <li key={s.name}><svg viewBox="0 0 22 8" aria-hidden="true"><line class={`linie s${i + 1}`} x1="1" y1="4" x2="21" y2="4" /></svg>{s.name} <strong>{pct(s.punkte[s.punkte.length - 1].v)}</strong></li>)}
        {a && b && <li><span class="legende-flaeche" aria-hidden="true" />{flaecheText || `Vorsprung gegen ${b.name.split(" ")[0]}`}</li>}
      </ul>
      {tabelle ? (
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <caption>{beschreibung || titel}</caption>
          <thead><tr><th>Datum</th>{r.map((s) => <th class="n" key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>{tage.slice().reverse().slice(0, 90).map((d) => <tr key={d}><td>{datum(d)}</td>{r.map((s) => <td class="n" key={s.name}>{pct(wertAm(s, d))}</td>)}</tr>)}</tbody>
        </table></div>
      ) : (
        <div class="diagramm-flaeche" ref={huelle}>
          <svg {...props} viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`${titel}. ${beschreibung || ""} Mit den Pfeiltasten durch die Tage gehen.`}>
            {a && b && <defs>
              <clipPath id={`${id}o`}><path d={`M${x0},${O}L${bPunkte}L${x1},${O}Z`} /></clipPath>
              <clipPath id={`${id}u`}><path d={`M${x0},${H - U}L${bPunkte}L${x1},${H - U}Z`} /></clipPath>
            </defs>}
            <g class="gitter">
              {schoeneSchritte(lo, hi).map((v) => <g key={v}><line x1={L} x2={B - R} y1={y(v)} y2={y(v)} class={v === 0 ? "null" : ""} /><text x={L - 8} y={y(v) + 4} text-anchor="end">{pct(v)}</text></g>)}
            </g>
            <g class="achse">
              <text x={L} y={H - 4}>{datum(tage[0])}</text>
              <text x={B - R} y={H - 4} text-anchor="end">{datum(tage[tage.length - 1])}</text>
            </g>
            {a && b && <g class="vorsprung">
              <path class="plus" clip-path={`url(#${id}o)`} d={`${linie(a.punkte)}L${b.punkte.slice().reverse().map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("L")}Z`} />
              <path class="minus" clip-path={`url(#${id}u)`} d={`${linie(a.punkte)}L${b.punkte.slice().reverse().map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("L")}Z`} />
            </g>}
            {marken && <Marken marken={marken} x={x} tage={tage} O={O} H={H} />}
            {r.map((s, i) => <path key={s.name} class={`linie s${i + 1}`} d={linie(s.punkte)} pathLength={i === 0 ? 1 : undefined} />).reverse()}
            <circle class="endpunkt" cx={x(letzte.d)} cy={y(letzte.v)} r="4" />
            {!schmal && r.map((s, i) => (
              <text key={s.name} class="etikett" x={B - R + 10} y={endY[i] + 4}>{s.name.length > 13 ? s.name.slice(0, 12) + "…" : s.name} {pct(s.punkte[s.punkte.length - 1].v)}</text>
            ))}
            {zd && <line class="fadenkreuz" x1={x(zd)} x2={x(zd)} y1={O} y2={H - U} />}
            {zd && r.map((s, i) => { const w = wertAm(s, zd); return w == null ? null : <circle key={s.name} class="punkt" cx={x(zd)} cy={y(w)} r="4.5" fill={`var(--serie-${i + 1})`} />; })}
          </svg>
          {zd && <Tip x={x(zd)} B={B}>
            <div class="meta">{datum(zd)}</div>
            {r.map((s) => <div key={s.name}><strong>{pct(wertAm(s, zd))}</strong> {s.name}</div>)}
            {a && b && (() => { const u = wertAm(a, zd), v = wertAm(b, zd); return u != null && v != null ? <div class="meta">Vorsprung {pct(u - v)}</div> : null; })()}
            {markenAm(marken, tage, z!).map((m, i) => <div key={i} class="tip-marke">{m.text}</div>)}
          </Tip>}
        </div>
      )}
    </figure>
  );
}

// ------------------------------------------------------------------ Kerzen
export function Kurschart({ titel, zeilen, stufen, marken, waehrung, kauf }: { titel: string; zeilen: Kurszeile[]; stufen: Stufe[]; marken?: Marke[]; waehrung?: string | null; kauf?: string | null }) {
  const [tabelle, setTabelle] = useState(false);
  const alleTage = zeilen.map((k) => k.datum);
  // Mit Kaufdatum startet der Chart «seit Kauf», wenn das Archiv deutlich weiter zurückreicht
  const [zr, setZr] = useState<Zeitraum>(() => (kauf && alleTage.length && kauf > alleTage[0] && spanne([alleTage[0], kauf]) > 60 ? "kauf" : "alle"));
  const [huelle, B] = useBreite(tabelle);
  const start = ab(alleTage, zr, kauf);
  const k = zeilen.filter((q) => q.datum >= start);
  const tage = k.map((q) => q.datum);
  const schmal = B < 480;
  const R = schmal ? 12 : 96;
  const H = Math.round(Math.min(320, Math.max(240, B * 0.62)));
  const breite = B - L - R;
  const { z, props } = useZeiger(k.length, L + breite / Math.max(1, k.length) / 2, breite - breite / Math.max(1, k.length), B);
  if (k.length < 2) return <p class="meta">Für einen Kurschart fehlen noch Kurse (mindestens zwei Handelstage).</p>;
  const vals = [...k.flatMap((q) => [q.hoch ?? q.schluss, q.tief ?? q.schluss]), ...stufen.map((s) => s.wert)];
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const rand = (hi - lo) * 0.06 || hi * 0.01;
  lo -= rand; hi += rand;
  const schritt = breite / k.length;
  const xi = (i: number) => L + (i + 0.5) * schritt;
  const x = (d: string) => xi(Math.max(0, tage.indexOf(d)));
  const y = (v: number) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
  const kb = Math.max(1.5, Math.min(9, schritt * 0.62));
  const dicht = schritt < 5;   // zu viele Tage für lesbare Kerzen: Schlusslinie mit Band Hoch–Tief
  const sy = entzerren(stufen.map((s) => y(s.wert)), 15);
  const q = z != null ? k[z] : null;
  const vorher = (i: number) => (i ? k[i - 1].schluss : k[i].eroeffnung ?? k[i].schluss);
  return (
    <figure class="diagramm">
      <Kopf titel={titel} tabelle={tabelle} setTabelle={setTabelle} kinder={<ZeitraumWahl tage={alleTage} wert={zr} setzen={setZr} kauf={kauf} />} />
      <ul class="legende">
        {stufen.map((s) => <li key={s.art}><svg viewBox="0 0 22 8" aria-hidden="true"><line class={`stufe-${s.art}`} x1="1" y1="4" x2="21" y2="4" /></svg>{s.name} <strong>{kurs(s.wert)}</strong></li>)}
      </ul>
      {tabelle ? (
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <caption>{titel}: Tageskurse in {waehrung || "Originalwährung"}</caption>
          <thead><tr><th>Datum</th><th class="n">Eröffnung</th><th class="n">Hoch</th><th class="n">Tief</th><th class="n">Schluss</th></tr></thead>
          <tbody>{k.slice().reverse().slice(0, 90).map((r) => <tr key={r.datum}><td>{datum(r.datum)}</td><td class="n">{kurs(r.eroeffnung)}</td><td class="n">{kurs(r.hoch)}</td><td class="n">{kurs(r.tief)}</td><td class="n">{kurs(r.schluss)}</td></tr>)}</tbody>
        </table></div>
      ) : (
        <div class="diagramm-flaeche" ref={huelle}>
          <svg {...props} viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`${titel}: Tageskerzen in ${waehrung || "Originalwährung"} mit ${stufen.map((s) => `${s.name} ${kurs(s.wert)}`).join(", ")}. Mit den Pfeiltasten durch die Tage gehen.`}>
            <g class="gitter">
              {schoeneSchritte(lo, hi, 5).map((v) => <g key={v}><line x1={L} x2={B - R} y1={y(v)} y2={y(v)} /><text x={L - 8} y={y(v) + 4} text-anchor="end">{kurs(v)}</text></g>)}
            </g>
            <g class="achse">
              <text x={L} y={H - 4}>{datum(tage[0])}</text>
              <text x={B - R} y={H - 4} text-anchor="end">{datum(tage[tage.length - 1])}</text>
            </g>
            {marken && <Marken marken={marken} x={x} tage={tage} O={O} H={H} />}
            {dicht ? <g class="spanne">
              <path d={`M${k.map((r, i) => `${xi(i).toFixed(1)},${y(r.hoch ?? r.schluss).toFixed(1)}`).join("L")}L${k.map((r, i) => `${xi(i).toFixed(1)},${y(r.tief ?? r.schluss).toFixed(1)}`).reverse().join("L")}Z`} />
              <path class="schluss" d={k.map((r, i) => `${i ? "L" : "M"}${xi(i).toFixed(1)},${y(r.schluss).toFixed(1)}`).join("")} pathLength={1} />
            </g> : <g class="kerzen">{k.map((r, i) => {
              const auf = r.eroeffnung ?? vorher(i), zu = r.schluss, hoch = r.hoch ?? Math.max(auf, zu), tief = r.tief ?? Math.min(auf, zu);
              const steigt = zu >= auf, cx = xi(i);
              return <g key={r.datum} class={steigt ? "hoch" : "tief"}>
                <line x1={cx} x2={cx} y1={y(hoch)} y2={y(tief)} />
                <rect x={cx - kb / 2} width={kb} y={y(Math.max(auf, zu))} height={Math.max(1, Math.abs(y(auf) - y(zu)))} />
              </g>;
            })}</g>}
            {stufen.map((s, i) => <g key={s.art} class={`stufe-${s.art}`}>
              <line x1={L} x2={B - R} y1={y(s.wert)} y2={y(s.wert)} />
              {!schmal && <text x={B - R + 8} y={sy[i] + 4}>{s.name} {kurs(s.wert)}</text>}
            </g>)}
            {q && <line class="fadenkreuz" x1={xi(z!)} x2={xi(z!)} y1={O} y2={H - U} />}
          </svg>
          {q && <Tip x={xi(z!)} B={B}>
            <div class="meta">{datum(q.datum)}</div>
            <div><strong>{kurs(q.schluss, waehrung)}</strong> Schluss</div>
            <div class="meta">Hoch {kurs(q.hoch)} · Tief {kurs(q.tief)}</div>
            {markenAm(marken, tage, z!).map((m, i) => <div key={i} class="tip-marke">{m.text}</div>)}
          </Tip>}
        </div>
      )}
    </figure>
  );
}
