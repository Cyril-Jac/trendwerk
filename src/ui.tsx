// Bausteine der Oberfläche: Zeichen, Zahlen, Etiketten, Zustände, Blatt (ziehbarer Dialog), Segmente, Gewichte,
// Kursleiter (Stopp – Einstieg – Schluss – Ziel) und Zeitleiste eines Calls.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { datum, kurs, laenge, pct, richtung, URTEIL, ZUSTAND } from "./format.js";
import { hauptzahl } from "./lage.js";
import type { CallVoll } from "./typen.js";

// ------------------------------------------------------------------ Zeichen (24er Raster, Strich)
const PFADE: Record<string, string> = {
  zeitung: "M5 4h11a1 1 0 0 1 1 1v14a1 1 0 0 0 2 0V8h1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM8 8h6M8 12h6M8 16h4",
  calls: "M4 19V5m0 14h16M8 15l3-4 3 2 5-6",
  depot: "M4 7h16v12H4zM4 7l2-3h12l2 3M9 12h6",
  duell: "M12 4v16M8 20h8M4 8h16M4 8l-2.5 6a2.5 2.5 0 0 0 5 0zM20 8l-2.5 6a2.5 2.5 0 0 0 5 0z",
  zahnrad: "M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm7.4 3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  frage: "M4 5h16v11H9l-5 4zM9.5 9a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 1.7-2.1 3M12 15.5v.01",
  schliessen: "M6 6l12 12M18 6L6 18",
  info: "M12 8v.01M11 11h1v6h1M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z",
  warnung: "M12 3l10 18H2zM12 10v4M12 17v.01",
  senden: "M4 12l16-8-6 16-2-7z",
  order: "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  haken: "M5 12.5l4.5 4.5L19 7.5",
};
export function Zeichen({ n, titel }: { n: string; titel?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden={titel ? undefined : "true"} role={titel ? "img" : undefined}>
      {titel && <title>{titel}</title>}
      <path d={PFADE[n] || ""} />
    </svg>
  );
}

// ------------------------------------------------------------------ Zahlen und Etiketten
/** Veränderung mit Vorzeichen; Farbe nur, wenn die Richtung Gewinn oder Verlust bedeutet (neutral: entgangene Gewinne u. ä.). */
export function Veraenderung({ x, neutral }: { x: number | null | undefined; neutral?: boolean }) {
  const r = neutral ? "" : richtung(x);
  return <span class={r ? "zahl-" + r : undefined}>{pct(x)}</span>;
}

export function Art({ art }: { art: "kauf" | "warnung" }) {
  return <span class={`art ${art}`}>{art === "kauf" ? "Kauf" : "Warnung"}</span>;
}

export function Merkmale({ c }: { c: { ueberzeugung: string; faktenlage: string; einsatz: string } }) {
  const fakten = ({ belegt: "Fakten belegt", teilweise: "Fakten teilweise belegt", spekulation: "spekulativ" } as Record<string, string>)[c.faktenlage] || `Fakten ${c.faktenlage}`;
  return <p class="merkmale">Überzeugung {c.ueberzeugung} · {fakten} · Einsatz {c.einsatz}</p>;
}

export function Kennzahl({ wert, etikett, gross, zusatz }: { wert: ComponentChildren; etikett: string; gross?: boolean; zusatz?: ComponentChildren }) {
  return <div class="kennzahl"><span class="etikett">{etikett}</span><span class={`wert${gross ? " gross" : ""}`}>{wert}</span>{zusatz && <span class="zusatz">{zusatz}</span>}</div>;
}

const HALTUNGSKLASSE: Record<string, string> = { raus: " verlust", aendert: " achtung", bedingung_erfuellt: " akzent", bedingung_faellt: " achtung" };
export function Haltungsmarke({ h, text }: { h: string; text: string }) {
  return <span class={`marke${HALTUNGSKLASSE[h] || ""}`}>{text}</span>;
}

// ------------------------------------------------------------------ Zustände
export function Leer({ titel, children, aktion }: { titel: string; children?: ComponentChildren; aktion?: ComponentChildren }) {
  return <div class="leer"><h3>{titel}</h3>{children && <p>{children}</p>}{aktion && <div class="knopfreihe">{aktion}</div>}</div>;
}
export function Skelett({ h = 18, b = "100%" }: { h?: number; b?: string }) {
  return <div class="skelett" style={`height:${h}px;width:${b}`} aria-hidden="true" />;
}
/** Platzhalter in der Form der Startseite: Entscheid, Kennzahlen, Titel, Kernsätze, Kapitel. */
export function Laden() {
  return (
    <div role="status" aria-live="polite" class="laden">
      <span class="unsichtbar">Wird geladen</span>
      <Skelett h={12} b="30%" /><Skelett h={26} b="62%" /><Skelett h={56} />
      <div class="abstand-gross" /><Skelett h={34} b="88%" /><Skelett h={34} b="70%" />
      <Skelett b="94%" /><Skelett b="86%" /><Skelett b="90%" />
      <div class="abstand-gross" /><Skelett h={40} /><Skelett h={40} /><Skelett h={40} />
    </div>
  );
}

/** Aufklappbarer Abschnitt: Titel und eine kurze Vorschau, der Inhalt erst auf Antippen. */
export function Klapp({ titel, vorschau, children, offen, beimOeffnen, klasse }: { titel: string; vorschau?: ComponentChildren; children: ComponentChildren; offen?: boolean; beimOeffnen?: () => void; klasse?: string }) {
  return (
    <details class={`klapp${klasse ? " " + klasse : ""}`} open={offen} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) beimOeffnen?.(); }}>
      <summary><h2>{titel}</h2>{vorschau && <span class="meta">{vorschau}</span>}</summary>
      <div class="klapp-inhalt">{children}</div>
    </details>
  );
}
export function Hinweis({ achtung, children }: { achtung?: boolean; children: ComponentChildren }) {
  return <div class={`hinweis${achtung ? " achtung" : ""}`} role={achtung ? "note" : undefined}><Zeichen n={achtung ? "warnung" : "info"} /><div>{children}</div></div>;
}

// ------------------------------------------------------------------ Blatt (Dialog, nach unten ziehen schliesst)
export function Blatt({ titel, zu, children }: { titel: string; zu: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [dy, setDy] = useState(0);
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const fokusierbar = () => Array.from(el.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((x) => !x.hasAttribute("disabled"));
    // Fokus aufs Blatt selbst: kein Eingabefeld, sonst klappt auf dem iPhone sofort die Tastatur auf.
    el.focus({ preventScroll: true });
    const taste = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); zu(); }
      if (e.key === "Tab") {
        const f = fokusierbar();
        if (!f.length) return;
        if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === el)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", taste);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", taste); document.body.style.overflow = ""; vorher?.focus?.(); };
  }, []);
  const runter = (e: PointerEvent) => { start.current = e.clientY; (e.currentTarget as Element).setPointerCapture(e.pointerId); };
  const ziehen = (e: PointerEvent) => { if (start.current != null) setDy(Math.max(0, e.clientY - start.current)); };
  const los = () => { if (start.current == null) return; start.current = null; if (dy > 90) zu(); else setDy(0); };
  return (
    <div class="schleier" onClick={(e) => { if (e.target === e.currentTarget) zu(); }}>
      <div class={`blatt${start.current != null ? " zieht" : ""}`} role="dialog" aria-modal="true" aria-label={titel} ref={ref} tabIndex={-1}
        style={dy ? `transform:translateY(${dy}px)` : undefined}>
        <div class="blatt-griff" aria-hidden="true" onPointerDown={runter as unknown as (e: Event) => void}
          onPointerMove={ziehen as unknown as (e: Event) => void} onPointerUp={los} onPointerCancel={los} />
        <div class="blatt-kopf"><h2>{titel}</h2><button class="knopf-symbol" onClick={zu} aria-label="Schliessen"><Zeichen n="schliessen" /></button></div>
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Segmente (Reiter mit Unterstrich)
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
          <span>{t.name}</span>
          <span class="spur" aria-hidden="true"><span class={(t.gewicht || 0) > 1 ? "ueber" : ""} style={`width:${Math.max(0, ((t.gewicht || 0) / max) * 100)}%`} /></span>
          <span class="prozent">{t.gewicht == null ? "–" : `${(t.gewicht * 100).toLocaleString("de-CH", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %`}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Kursleiter
interface Leiter { stopp: number; ziel: number; ein: number; einName: string; jetzt: number; jetztName: string; w: string; plus: boolean }
export function leiterVon(c: CallVoll): Leiter | null {
  if (c.art === "warnung") return null;   // Stopp und Ziel gelten bei Warnungen nicht (das Werk führt sie nicht aus)
  const s = c.stand;
  const stopp = s?.stopp ?? c.ausstieg.stopp, ziel = s?.ziel ?? c.ausstieg.kursziel;
  const ein = s?.einstieg?.kurs ?? (c.ausfuehrung.typ === "limit" ? c.ausfuehrung.limit : null) ?? s?.hypothese?.kurs;
  const jetzt = s?.ausstieg?.kurs ?? s?.letzter?.kurs ?? s?.hypothese?.kurs;
  if (stopp == null || ziel == null || ein == null || jetzt == null) return null;
  return {
    stopp, ziel, ein, jetzt, w: c.waehrung || s?.waehrung || "",
    einName: s?.einstieg ? "Einstieg" : c.ausfuehrung.typ === "limit" ? "Limit" : "Veröffentlichung",
    jetztName: s?.ausstieg ? `Ausstieg ${datum(s.ausstieg.datum, false)}` : s?.letzter ? `Schluss ${datum(s.letzter.datum, false)}` : "bei Veröffentlichung",
    plus: jetzt >= ein,
  };
}

export function Kursleiter({ c, klein }: { c: CallVoll; klein?: boolean }) {
  const l = leiterVon(c);
  if (!l) return null;
  const lo = Math.min(l.stopp, l.ziel, l.ein, l.jetzt), hi = Math.max(l.stopp, l.ziel, l.ein, l.jetzt);
  const x = (v: number) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
  const p = (v: number) => `${x(v).toFixed(2)}%`;
  const a = Math.min(x(l.ein), x(l.jetzt)), b = Math.max(x(l.ein), x(l.jetzt));
  const zumStopp = (l.stopp - l.jetzt) / l.jetzt, zumZiel = (l.ziel - l.jetzt) / l.jetzt;
  const offen = !c.stand?.ausstieg;
  const text = `${l.jetztName} ${kurs(l.jetzt, l.w)}; ${l.einName} ${kurs(l.ein, l.w)}; Stopp ${kurs(l.stopp, l.w)}; Ziel ${kurs(l.ziel, l.w)}.`
    + (offen ? ` Bis zum Stopp ${pct(zumStopp)}, bis zum Ziel ${pct(zumZiel)}.` : "");
  const spur = (
    <div class="kl-spur" aria-hidden="true">
      {c.stand?.einstieg && <span class={`kl-strecke ${l.plus ? "plus" : "minus"}`} style={`left:${a.toFixed(2)}%;width:${(b - a).toFixed(2)}%`} />}
      <span class="kl-strich stopp" style={`left:${p(l.stopp)}`} />
      <span class="kl-strich einstieg" style={`left:${p(l.ein)}`} />
      <span class="kl-strich ziel" style={`left:${p(l.ziel)}`} />
      <span class="kl-punkt" style={`left:${p(l.jetzt)}`} />
    </div>
  );
  // In Listen nur die Spur: Lage auf einen Blick, die Zahlen stehen auf der Seite des Calls
  if (klein) return <div class="kursleiter klein" role="img" aria-label={text}>{spur}</div>;
  return (
    <div class="kursleiter" role="img" aria-label={text}>
      <div class="kl-oben" aria-hidden="true"><span class="kl-jetzt" style={`left:${Math.min(88, Math.max(12, x(l.jetzt))).toFixed(2)}%`}>{kurs(l.jetzt, l.w)}</span></div>
      {spur}
      <div class="kl-unten" aria-hidden="true">
        <span>Stopp <b>{kurs(l.stopp)}</b>{offen && <>{pct(zumStopp)}</>}</span>
        <span>{l.einName} <b>{kurs(l.ein)}</b>{l.jetztName}</span>
        <span>Ziel <b>{kurs(l.ziel)}</b>{offen && <>{pct(zumZiel)}</>}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Call als Zeile (Listen auf Heute, Calls und in der Ausgabe)
/** Eine Zeile je Call: Art, Name, die eine Zahl mit ihrer Bedeutung und die Kursleiter als Spur. */
export function CallZeile({ c, neu, ohneLeiter }: { c: CallVoll; neu?: boolean; ohneLeiter?: boolean }) {
  const h = hauptzahl(c);
  return (
    <a class="call-zeile" href={`#/call/${c.id}`}>
      <div class="call-kopf">
        <div class="cz-links">
          <div class="cz-name"><Art art={c.art} /> <b class={laenge(c.name)} title={c.name}>{c.name}</b></div>
          <div class="meta">{c.symbol} · {c.stand ? ZUSTAND[c.stand.zustand] : "neu"} · seit {datum(c.veroeffentlicht_at, false)}{neu && <span class="neu-text"> · neue Antwort</span>}</div>
        </div>
        <div class="cz-zahl">
          {h.text && <span class={`cz-wert${h.ton ? " zahl-" + h.ton : ""}`}>{h.text}</span>}
          <span class="meta">{h.etikett}</span>
          {h.urteil && <span class={`cz-urteil ${h.urteil}`}>{h.urteil === "richtig" ? "liegt richtig" : "liegt falsch"}</span>}
        </div>
      </div>
      {!ohneLeiter && <Kursleiter c={c} klein />}
    </a>
  );
}

// ------------------------------------------------------------------ Zeitleiste eines Calls (senkrecht, nach Datum)
const PUNKT: Record<string, string> = { eingetreten: "eingetreten", nicht_eingetreten: "verfehlt", teilweise: "teilweise", faellig: "faellig" };
export function fahrplanStand(c: CallVoll) {
  return c.stand?.fahrplan?.length ? c.stand.fahrplan : c.fahrplan.map((f, i) => ({ punkt: i, ereignis: f.ereignis, erwartet_bis: f.erwartet_bis, urteil: "offen", begruendung: null as string | null }));
}

export function Zeitleiste({ c, ausgabeName }: { c: CallVoll; ausgabeName: string }) {
  const s = c.stand;
  type P = { d: string; klasse: string; titel: ComponentChildren; marke?: string; text?: string | null };
  const p: P[] = [{ d: c.veroeffentlicht_at.slice(0, 10), klasse: "erreicht", titel: <>Veröffentlicht in {ausgabeName}</> }];
  if (s?.einstieg) p.push({ d: s.einstieg.datum, klasse: "erreicht", titel: <>Ausgeführt zu <b>{kurs(s.einstieg.kurs, c.waehrung)}</b>{s.einstieg.art === "grenze" ? " (zur Grenze)" : " (zur Eröffnung)"}</> });
  else if (c.ausfuehrung.typ !== "markt" && c.ausfuehrung.gueltig_bis && s?.zustand === "order_offen")
    p.push({ d: c.ausfuehrung.gueltig_bis, klasse: "", titel: <>Order gültig bis hier</>, marke: "offen" });
  for (const f of fahrplanStand(c)) {
    p.push({ d: f.erwartet_bis, klasse: PUNKT[f.urteil] || "", titel: <b>{f.ereignis}</b>, marke: URTEIL[f.urteil] || f.urteil,
      text: [c.fahrplan[f.punkt]?.pruefung ? `Erkennbar an: ${c.fahrplan[f.punkt].pruefung}` : "", f.begruendung || ""].filter(Boolean).join(". ") || null });
  }
  if (c.outperformance_ab) p.push({ d: c.outperformance_ab, klasse: "", titel: <>Ab hier besser als die Welt erwartet</> });
  if (s?.ausstieg) p.push({ d: s.ausstieg.datum, klasse: "erreicht", titel: <>Ausstieg zu <b>{kurs(s.ausstieg.kurs, c.waehrung)}</b></> });
  else p.push({ d: s?.horizont_bis || c.horizont_bis, klasse: "", titel: <>Horizont</> });
  p.sort((a, b) => a.d.localeCompare(b.d));
  return (
    <ol class="zeitleiste">
      {p.map((x, i) => (
        <li key={i}>
          <span class="zl-datum">{datum(x.d)}</span>
          <span class={`zl-punkt ${x.klasse}`} aria-hidden="true" />
          <div class="zl-text">
            <div class="zeile"><span>{x.titel}</span>{x.marke && <span class="marke">{x.marke}</span>}</div>
            {x.text && <div class="meta">{x.text}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Nächster offener Prüfpunkt oder die Gültigkeit einer offenen Order, für Listen. */
export function NaechsterPunkt({ c }: { c: CallVoll }) {
  const s = c.stand;
  if (s?.zustand === "order_offen" && c.ausfuehrung.typ === "limit")
    return <p class="naechster">Limit <b>{kurs(c.ausfuehrung.limit, c.waehrung)}</b> gültig bis {datum(c.ausfuehrung.gueltig_bis)}</p>;
  if (s?.ausstieg) return null;
  const f = fahrplanStand(c).find((x) => x.urteil === "offen" || x.urteil === "faellig");
  return f ? <p class="naechster">Nächster Prüfpunkt {datum(f.erwartet_bis)}: <b>{f.ereignis}</b></p> : null;
}
