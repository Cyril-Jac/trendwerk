// Bausteine der Oberfläche: Zeichen, Abzeichen, Zahlen, Zustände, Blatt (Dialog), Segmente, Gewichte, Lebenslauf eines Calls.
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { datum, pct, richtung, URTEIL } from "./format.js";
import type { CallVoll } from "./typen.js";

// ------------------------------------------------------------------ Zeichen (24er Raster, Strich)
const PFADE: Record<string, string> = {
  zeitung: "M5 4h11a1 1 0 0 1 1 1v14a1 1 0 0 0 2 0V8h1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM8 8h6M8 12h6M8 16h4",
  calls: "M4 19V5m0 14h16M8 15l3-4 3 2 5-6",
  depot: "M4 7h16v12H4zM4 7l2-3h12l2 3M9 12h6",
  zeugnis: "M6 3h9l4 4v14H6zM14 3v5h5M9 13l2 2 4-4",
  zahnrad: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  frage: "M4 5h16v11H9l-5 4zM9.5 9a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 1.7-2.1 3M12 15.5v.01",
  schliessen: "M6 6l12 12M18 6L6 18",
  zurueck: "M15 5l-7 7 7 7",
  info: "M12 8v.01M11 11h1v6h1M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z",
  warnung: "M12 3l10 18H2zM12 10v4M12 17v.01",
  senden: "M4 12l16-8-6 16-2-7z",
  order: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  aktualisieren: "M20 11a8 8 0 0 0-14.9-4M4 4v4h4M4 13a8 8 0 0 0 14.9 4M20 20v-4h-4",
  suche: "M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM20 20l-4-4",
};
export function Zeichen({ n, titel }: { n: string; titel?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden={titel ? undefined : "true"} role={titel ? "img" : undefined}>
      {titel && <title>{titel}</title>}
      <path d={PFADE[n] || ""} />
    </svg>
  );
}

// ------------------------------------------------------------------ Zahlen und Abzeichen
export function Veraenderung({ x, gross }: { x: number | null | undefined; gross?: boolean }) {
  const r = richtung(x);
  return <span class={`${r ? "zahl-" + r : ""}${gross ? " gross" : ""}`}>{pct(x)}</span>;
}

export function Art({ art }: { art: "kauf" | "warnung" }) {
  return <span class={`art ${art}`}>{art === "kauf" ? "Kauf" : "Warnung"}</span>;
}

export function Ueberzeugung({ w }: { w: string }) {
  const n = w === "hoch" ? 3 : w === "mittel" ? 2 : 1;
  return (
    <span class="stufen" title="Überzeugung des Autors">
      <span aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} class={i <= n ? "an" : ""} />)}</span>
      Überzeugung {w}
    </span>
  );
}

export function Faktenlage({ w }: { w: string }) {
  const kreis = w === "belegt" ? <circle cx="6" cy="6" r="5" fill="currentColor" />
    : w === "teilweise" ? <><circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" /><path d="M6 1.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" /></>
    : <circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" stroke-dasharray="2 2" />;
  return <span class="lage-zeichen" title="Faktenlage"><svg viewBox="0 0 12 12" aria-hidden="true">{kreis}</svg>Fakten {w}</span>;
}

export function Kennzahl({ wert, etikett, gross }: { wert: ComponentChildren; etikett: string; gross?: boolean }) {
  return <div class="kennzahl"><span class={`wert${gross ? " gross" : ""}`}>{wert}</span><span class="etikett">{etikett}</span></div>;
}

// ------------------------------------------------------------------ Zustände
export function Leer({ titel, children, aktion }: { titel: string; children?: ComponentChildren; aktion?: ComponentChildren }) {
  return <div class="leer"><h3>{titel}</h3>{children && <p>{children}</p>}{aktion && <div class="knopfreihe" style="justify-content:center">{aktion}</div>}</div>;
}
export function Skelett({ h = 18, b = "100%" }: { h?: number; b?: string }) {
  return <div class="skelett" style={`height:${h}px;width:${b};margin:8px 0`} aria-hidden="true" />;
}
export function Laden() {
  return <div role="status" aria-live="polite"><span class="unsichtbar">Wird geladen</span><Skelett h={44} b="40%" /><Skelett h={28} /><Skelett /><Skelett /><Skelett b="70%" /></div>;
}
export function Hinweis({ achtung, children }: { achtung?: boolean; children: ComponentChildren }) {
  return <div class={`hinweis${achtung ? " achtung" : ""}`} role={achtung ? "note" : undefined}><Zeichen n={achtung ? "warnung" : "info"} /><div>{children}</div></div>;
}

// ------------------------------------------------------------------ Blatt (Dialog)
export function Blatt({ titel, zu, children }: { titel: string; zu: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const fokusierbar = () => Array.from(el.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((x) => !x.hasAttribute("disabled"));
    (fokusierbar()[1] || fokusierbar()[0] || el).focus();
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); zu(); }
      if (e.key === "Tab") {
        const f = fokusierbar();
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", taste);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", taste); document.body.style.overflow = ""; vorher?.focus?.(); };
  }, []);
  return (
    <div class="schleier" onClick={(e) => { if (e.target === e.currentTarget) zu(); }}>
      <div class="blatt" role="dialog" aria-modal="true" aria-label={titel} ref={ref} tabIndex={-1}>
        <div class="blatt-griff" aria-hidden="true" />
        <div class="blatt-kopf"><h2>{titel}</h2><button class="knopf-symbol" onClick={zu} aria-label="Schliessen"><Zeichen n="schliessen" /></button></div>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Segmente
export function Segmente<T extends string>({ wert, optionen, setzen, etikett }: { wert: T; optionen: [T, string][]; setzen: (w: T) => void; etikett: string }) {
  return (
    <div class="segmente" role="group" aria-label={etikett}>
      {optionen.map(([w, t]) => <button key={w} type="button" aria-pressed={w === wert ? "true" : "false"} onClick={() => setzen(w)}>{t}</button>)}
    </div>
  );
}

// ------------------------------------------------------------------ Gewichte (Balken, eine Farbe; über 100 % schraffiert)
export function Gewichte({ teile, beschriftung }: { teile: { name: string; gewicht: number | null; chf?: number }[]; beschriftung: string }) {
  const max = Math.max(1, ...teile.map((t) => t.gewicht || 0));
  return (
    <div class="gewichte" role="list" aria-label={beschriftung}>
      {teile.map((t) => (
        <div class="gewicht" role="listitem" key={t.name}>
          <span class="name" title={t.name}>{t.name}</span>
          <span class="spur" aria-hidden="true"><span class={(t.gewicht || 0) > 1 ? "ueber" : ""} style={`width:${Math.max(0, ((t.gewicht || 0) / max) * 100)}%`} /></span>
          <span class="prozent">{t.gewicht == null ? "–" : `${(t.gewicht * 100).toLocaleString("de-CH", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Lebenslauf eines Calls
export function Lebenslauf({ c }: { c: CallVoll }) {
  const s = c.stand;
  const stationen: { text: string; klasse: string; titel: string }[] = [];
  stationen.push({ text: `Veröffentlicht ${datum(c.veroeffentlicht_at, false)}`, klasse: "erreicht", titel: "Veröffentlicht" });
  const e = s?.einstieg;
  stationen.push(e ? { text: `Ausgeführt ${datum(e.datum, false)}`, klasse: "erreicht", titel: "Ausgeführt" }
    : { text: s?.zustand === "nicht_ausgefuehrt" ? "Nicht ausgeführt" : s?.zustand === "zurueckgezogen" ? "Zurückgezogen" : "Ausführung offen",
        klasse: s?.zustand === "nicht_ausgefuehrt" || s?.zustand === "zurueckgezogen" ? "verfehlt" : "", titel: "Ausführung" });
  const fp = s?.fahrplan?.length ? s.fahrplan : c.fahrplan.map((f, i) => ({ punkt: i, ereignis: f.ereignis, erwartet_bis: f.erwartet_bis, urteil: "offen" }));
  for (const f of fp.slice(0, 3)) {
    const k = f.urteil === "eingetreten" ? "eingetreten" : f.urteil === "nicht_eingetreten" ? "verfehlt" : f.urteil === "teilweise" ? "teilweise" : f.urteil === "faellig" ? "faellig" : "";
    stationen.push({ text: `${f.ereignis.length > 28 ? f.ereignis.slice(0, 26) + "…" : f.ereignis}`, klasse: k, titel: `${f.ereignis}, bis ${datum(f.erwartet_bis)}: ${URTEIL[f.urteil] || f.urteil}` });
  }
  const a = s?.ausstieg;
  stationen.push(a ? { text: `Ausstieg ${datum(a.datum, false)}`, klasse: "erreicht", titel: "Ausstieg" } : { text: `Horizont ${datum(s?.horizont_bis || c.horizont_bis, false)}`, klasse: "", titel: "Horizont" });
  const erreicht = stationen.reduce((n, st, i) => (st.klasse && st.klasse !== "faellig" ? i : n), 0);
  return (
    <div class="lebenslauf">
      <span class="fortschritt" style={`width:calc(${(erreicht / (stationen.length - 1)) * 100}% - 12px)`} aria-hidden="true" />
      <ol aria-label="Lebenslauf des Calls">
        {stationen.map((st, i) => (
          <li key={i} title={st.titel}><span class={`station ${st.klasse}`} aria-hidden="true" /><span class="station-text">{st.text}</span><span class="unsichtbar">{st.titel}</span></li>
        ))}
      </ol>
    </div>
  );
}
