// Liniendiagramm für Renditen seit einem Startpunkt (eine Achse, Index in Prozent). Bis drei Reihen:
// Farbe + Strichart + Beschriftung am Ende + Legende, Fadenkreuz mit Werten aller Reihen, Tabelle als Alternative.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { datum, pct } from "./format.js";

export interface Reihe { name: string; punkte: { d: string; v: number }[] }
const L = 46, O = 14, U = 28;

export function Diagramm({ titel, reihen, beschreibung }: { titel: string; reihen: Reihe[]; beschreibung?: string }) {
  const [tabelle, setTabelle] = useState(false);
  const [zeiger, setZeiger] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const huelle = useRef<HTMLDivElement>(null);
  const [B, setB] = useState(640);
  useEffect(() => {
    const el = huelle.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setB(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tabelle]);
  const schmal = B < 480;
  const R = schmal ? 10 : 112;
  const H = Math.round(Math.min(300, Math.max(210, B * 0.58)));
  const r = reihen.filter((x) => x.punkte.length > 1).slice(0, 3);
  const tage = useMemo(() => [...new Set(r.flatMap((x) => x.punkte.map((p) => p.d)))].sort(), [reihen]);
  if (!r.length || tage.length < 2) return <p class="meta">Für ein Diagramm fehlen noch Kurse (mindestens zwei Handelstage).</p>;
  const werte = r.flatMap((x) => x.punkte.map((p) => p.v));
  let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
  const rand = (hi - lo) * 0.08 || 0.01;
  lo -= rand; hi += rand;
  const x = (d: string) => L + (tage.indexOf(d) / (tage.length - 1)) * (B - L - R);
  const y = (v: number) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
  const schritt = schoeneSchritte(lo, hi);
  const pfad = (p: { d: string; v: number }[]) => p.map((q, i) => `${i ? "L" : "M"}${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
  const endY = r.map((s) => y(s.punkte[s.punkte.length - 1].v));
  const etikettY = entzerren(endY, 14);
  const wertAm = (s: Reihe, d: string) => { let w: number | null = null; for (const p of s.punkte) { if (p.d <= d) w = p.v; } return w; };

  const bewegen = (e: PointerEvent) => {
    const svg = ref.current; if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * B;
    const i = Math.round(((px - L) / (B - L - R)) * (tage.length - 1));
    setZeiger(Math.max(0, Math.min(tage.length - 1, i)));
  };
  const taste = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); setZeiger((z) => Math.max(0, (z ?? tage.length - 1) - 1)); }
    if (e.key === "ArrowRight") { e.preventDefault(); setZeiger((z) => Math.min(tage.length - 1, (z ?? 0) + 1)); }
  };
  const zd = zeiger != null ? tage[zeiger] : null;

  return (
    <figure class="diagramm">
      <div class="zeile" style="margin-bottom:6px">
        <figcaption class="meta">{titel}</figcaption>
        <button type="button" class="knopf leise" style="min-height:32px;padding:0 12px;font-size:var(--t-meta)" onClick={() => setTabelle(!tabelle)} aria-pressed={tabelle ? "true" : "false"}>
          {tabelle ? "Diagramm" : "Tabelle"}
        </button>
      </div>
      {r.length > 1 && (
        <ul class="legende">
          {r.map((s, i) => <li key={s.name}><svg viewBox="0 0 22 8" aria-hidden="true"><line class={`linie s${i + 1}`} x1="1" y1="4" x2="21" y2="4" /></svg>{s.name} <strong style="color:var(--tinte);font-weight:500">{pct(s.punkte[s.punkte.length - 1].v)}</strong></li>)}
        </ul>
      )}
      {tabelle ? (
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <caption>{beschreibung || titel}</caption>
          <thead><tr><th>Datum</th>{r.map((s) => <th class="n" key={s.name}>{s.name}</th>)}</tr></thead>
          <tbody>{tage.slice().reverse().slice(0, 60).map((d) => <tr key={d}><td>{datum(d)}</td>{r.map((s) => <td class="n" key={s.name}>{pct(wertAm(s, d))}</td>)}</tr>)}</tbody>
        </table></div>
      ) : (
        <div style="position:relative" ref={huelle}>
          <svg ref={ref} viewBox={`0 0 ${B} ${H}`} role="img" aria-label={`${titel}. ${beschreibung || ""} Mit den Pfeiltasten durch die Tage gehen.`}
            tabIndex={0} onPointerMove={bewegen as unknown as (e: Event) => void} onPointerLeave={() => setZeiger(null)} onKeyDown={taste as unknown as (e: Event) => void}
            onFocus={() => setZeiger(tage.length - 1)} onBlur={() => setZeiger(null)}>
            <g class="gitter">
              {schritt.map((v) => <g key={v}><line x1={L} x2={B - R} y1={y(v)} y2={y(v)} class={v === 0 ? "null" : ""} /><text x={L - 8} y={y(v) + 4} text-anchor="end">{pct(v)}</text></g>)}
            </g>
            <g class="achse">
              <text x={L} y={H - 8}>{datum(tage[0])}</text>
              <text x={B - R} y={H - 8} text-anchor="end">{datum(tage[tage.length - 1])}</text>
            </g>
            {r.map((s, i) => <path key={s.name} class={`linie s${i + 1}`} d={pfad(s.punkte)} />)}
            {!schmal && r.map((s, i) => (
              <text key={s.name} class="etikett" x={B - R + 8} y={etikettY[i] + 4}>{s.name.length > 14 ? s.name.slice(0, 13) + "…" : s.name} {pct(s.punkte[s.punkte.length - 1].v)}</text>
            ))}
            {zd && <line class="fadenkreuz" x1={x(zd)} x2={x(zd)} y1={O} y2={H - U} />}
            {zd && r.map((s, i) => { const w = wertAm(s, zd); return w == null ? null : <circle key={s.name} class="punkt" cx={x(zd)} cy={y(w)} r="4.5" fill={`var(--serie-${i + 1})`} />; })}
          </svg>
          {zd && (
            <div class="tip" style={`left:${Math.min(B - 170, Math.max(0, x(zd) + (x(zd) > B / 2 ? -170 : 12)))}px;top:8px`} aria-live="polite">
              <div class="meta">{datum(zd)}</div>
              {r.map((s) => <div key={s.name}><strong>{pct(wertAm(s, zd))}</strong> {s.name}</div>)}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

function schoeneSchritte(lo: number, hi: number): number[] {
  const roh = (hi - lo) / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(roh)));
  const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= roh) || roh;
  const aus: number[] = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) aus.push(Math.round(v / s) * s);
  return aus;
}

function entzerren(ys: number[], abstand: number): number[] {
  const idx = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < idx.length; k++) if (idx[k].y - idx[k - 1].y < abstand) idx[k].y = idx[k - 1].y + abstand;
  const aus = new Array(ys.length);
  for (const z of idx) aus[z.i] = z.y;
  return aus;
}
