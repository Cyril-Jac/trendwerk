// Streuung ohne Bibliothek: jede Idee als Punkt (Datum × Vorsprung gegen die Welt), Autor gegen dich, mit beiden Mittelwerten.
// (Die Depot-Karte als Treemap ist seit 3.4 durch die Aufteilung als Band auf der Depotseite ersetzt.)
import { useState } from "preact/hooks";
import { datum, pct } from "./format.js";
import { entzerren, schoeneSchritte, useBreite } from "./diagramm.js";

// ------------------------------------------------------------------ Streuung
export interface Punkt { d: string; v: number; name: string; wer: "autor" | "du" }
export function Streuung({ punkte, mittel }: { punkte: Punkt[]; mittel: { autor: number | null; du: number | null } }) {
  const [huelle, B] = useBreite(null);
  const [aktiv, setAktiv] = useState<number | null>(null);
  if (punkte.length < 2) return null;
  const L = 60, R = B < 480 ? 12 : 92, O = 12, U = 30, H = Math.round(Math.min(300, Math.max(220, B * 0.5)));
  const t = punkte.map((p) => Date.parse(p.d.slice(0, 10)));
  const a0 = Math.min(...t), a1 = Math.max(...t, a0 + 864e5), pad = (a1 - a0) * 0.05;
  const t0 = a0 - pad, t1 = a1 + pad;   // Rand, damit Punkte am Anfang und Ende nicht abgeschnitten werden
  const ys = [0, ...punkte.map((p) => p.v), ...[mittel.autor, mittel.du].filter((v): v is number => v != null)];
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const rand = (hi - lo) * 0.1 || 0.02; lo -= rand; hi += rand;
  const x = (d: string) => L + ((Date.parse(d.slice(0, 10)) - t0) / (t1 - t0)) * (B - L - R);
  const y = (v: number) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
  const naechster = (e: PointerEvent) => {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * B, py = ((e.clientY - r.top) / r.height) * H;
    let best = 0, bd = Infinity;
    punkte.forEach((p, i) => { const dd = (x(p.d) - px) ** 2 + (y(p.v) - py) ** 2; if (dd < bd) { bd = dd; best = i; } });
    setAktiv(best);
  };
  const taste = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); setAktiv((a) => ((a ?? -1) + 1) % punkte.length); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); setAktiv((a) => ((a ?? punkte.length) - 1 + punkte.length) % punkte.length); }
  };
  const p = aktiv != null ? punkte[aktiv] : null;
  const ty = entzerren([mittel.autor ?? 0, mittel.du ?? 0].map(y), 15);
  const mlinie = (v: number | null, wer: "autor" | "du") => v == null ? null : <g class={`mittel ${wer}`}>
    <line x1={L} x2={B - R} y1={y(v)} y2={y(v)} />{B >= 480 && <text x={B - R + 8} y={ty[wer === "autor" ? 0 : 1] + 4}>Ø {wer === "autor" ? "Autor" : "Du"} {pct(v)}</text>}</g>;
  return (
    <figure class="diagramm streuung">
      <ul class="legende">
        <li><svg viewBox="0 0 12 12" aria-hidden="true"><circle class="pkt-autor" cx="6" cy="6" r="4.5" /></svg>Calls des Autors</li>
        <li><svg viewBox="0 0 12 12" aria-hidden="true"><rect class="pkt-du" x="2" y="2" width="8" height="8" /></svg>Deine Käufe</li>
        <li>gestrichelt: Mittelwerte</li>
      </ul>
      <div class="diagramm-flaeche" ref={huelle}>
        <svg viewBox={`0 0 ${B} ${H}`} role="img" tabIndex={0} aria-label={`Jede Idee einzeln: ${punkte.length} Punkte, Vorsprung gegen die Welt. Mittel Autor ${pct(mittel.autor)}, du ${pct(mittel.du)}. Mit den Pfeiltasten von Punkt zu Punkt.`}
          onPointerDown={naechster as unknown as (e: Event) => void} onPointerMove={naechster as unknown as (e: Event) => void} onPointerLeave={() => setAktiv(null)}
          onKeyDown={taste as unknown as (e: Event) => void} onBlur={() => setAktiv(null)}>
          <g class="gitter">{schoeneSchritte(lo, hi).map((v) => <g key={v}><line x1={L} x2={B - R} y1={y(v)} y2={y(v)} class={Math.abs(v) < 1e-9 ? "null" : ""} /><text x={L - 8} y={y(v) + 4} text-anchor="end">{pct(v)}</text></g>)}</g>
          <g class="achse"><text x={x(new Date(a0).toISOString())} y={H - 4}>{datum(new Date(a0).toISOString())}</text><text x={x(new Date(a1).toISOString())} y={H - 4} text-anchor="end">{datum(new Date(a1).toISOString())}</text></g>
          {mlinie(mittel.autor, "autor")}{mlinie(mittel.du, "du")}
          {punkte.map((q, i) => q.wer === "autor"
            ? <circle key={i} class={`pkt-autor${i === aktiv ? " an" : ""}`} cx={x(q.d)} cy={y(q.v)} r={i === aktiv ? 8 : 6} />
            : <rect key={i} class={`pkt-du${i === aktiv ? " an" : ""}`} x={x(q.d) - (i === aktiv ? 7 : 5.5)} y={y(q.v) - (i === aktiv ? 7 : 5.5)} width={i === aktiv ? 14 : 11} height={i === aktiv ? 14 : 11} />)}
        </svg>
        {p && <div class="tip" style={`left:${Math.min(B - 176, Math.max(0, x(p.d) + (x(p.d) > B / 2 ? -176 : 14)))}px;top:8px`} aria-live="polite">
          <div class="meta">{p.wer === "autor" ? "Call des Autors" : "Dein Kauf"} · {datum(p.d)}</div>
          <div><strong>{p.name}</strong></div><div>{pct(p.v)} gegen die Welt</div>
        </div>}
      </div>
    </figure>
  );
}
