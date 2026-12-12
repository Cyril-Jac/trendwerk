// Trendwerk 3.3 «Antwort zuerst»: die eine Zahl je Call, der Urteilssatz, der Stand im Duell und was neu ist.
// Ohne Preact, damit die Einheitstests das übersetzte JavaScript direkt laden können.
//
// Zahlenlogik für alle Seiten: Farbe (grün/rot) nur für gemessene Ergebnisse, die im Duell zählen.
// Entgangenes und Gedachtes (Limit nicht erreicht, nicht ausgeführt) steht neutral und mit Worten daneben.
import { anteil, datum, GRUND, kurs, pct, richtung, ZUSTAND } from "./format.js";
import type { CallVoll, Gruppe } from "./typen.js";

export interface Hauptzahl {
  /** Die Zahl als Text; leer, wenn es (noch) keine gibt. */
  text: string;
  /** Farbe: nur bei gemessenen Ergebnissen von Käufen. */
  ton: "plus" | "minus" | "";
  /** Was die Zahl bedeutet, in Worten. */
  etikett: string;
  /** Warnungen: liegt sie richtig oder falsch? */
  urteil?: "richtig" | "falsch";
  /** Zweite, leisere Angabe (gegen die Welt, Entgangenes). */
  zusatz?: string;
}

/** Abstand vom Kurs zum Limit einer offenen Kauforder (positiv: der Kurs muss noch so weit fallen). */
export function abstandZumLimit(c: CallVoll): number | null {
  const s = c.stand, l = c.ausfuehrung.limit;
  const k = s?.letzter?.kurs ?? s?.hypothese?.kurs;
  if (c.ausfuehrung.typ !== "limit" || l == null || !k) return null;
  return (k - l) / k;
}

export function hauptzahl(c: CallVoll): Hauptzahl {
  const s = c.stand, e = s?.ergebnis, fertig = e?.art === "realisiert";
  if (e && c.art === "kauf") {
    const x = e.netto_chf ?? e.brutto_chf;
    return { text: pct(x), ton: richtung(x), etikett: fertig ? "Ergebnis nach Kosten" : "seit Einstieg, nach Kosten",
      zusatz: e.relativ_welt != null ? `${pct(e.relativ_welt)} gegen die Welt` : undefined };
  }
  if (e) {
    // Warnung: was der Titel tat (neutral), daneben in Worten, ob die Warnung richtig liegt
    const recht = (e.relativ_welt ?? 0) >= 0;
    return { text: pct(e.brutto_chf), ton: "", etikett: fertig ? "Titel bis zum Schluss" : "Titel seit der Warnung", urteil: recht ? "richtig" : "falsch",
      zusatz: `Warnung ${fertig ? "lag" : "liegt"} ${recht ? "richtig" : "falsch"}` };
  }
  const entgangen = s?.verpasst ? `entgangen ${pct(s.verpasst.instrument)}, zählt nicht` : undefined;
  if (s?.zustand === "order_offen") {
    const a = abstandZumLimit(c);
    if (a != null) return { text: anteil(Math.abs(a)), ton: "", etikett: a >= 0 ? "bis zum Limit" : "Limit über dem Kurs", zusatz: entgangen };
    return { text: "", ton: "", etikett: "Order offen", zusatz: entgangen };
  }
  if (s?.verpasst) return { text: pct(s.verpasst.instrument), ton: "", etikett: "hätte gebracht, zählt nicht" };
  return { text: "", ton: "", etikett: s ? ZUSTAND[s.zustand] || s.zustand : "noch nicht bewertet" };
}

const HALTUNG_SATZ: Record<string, string> = {
  bleibt: "Die Redaktion bleibt dabei", aendert: "Die Redaktion hat den Call angepasst", raus: "Die Redaktion steigt aus",
  bedingung_erfuellt: "Die Bedingung ist erfüllt", bedingung_faellt: "Die Bedingung ist weggefallen",
};

/** Ein Satz in Worten, wo der Call steht und was die Redaktion zuletzt sagte. Die Zahlen stehen gleich darunter,
 *  darum wiederholt der Satz sie nur, wo es keine Zahlenzeile gibt (offene Order, nicht ausgeführt). */
export function urteilSatz(c: CallVoll, haltungIn?: string | null): string {
  const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung, w = c.waehrung || s?.waehrung || "";
  const h = letzteHaltung(c);
  const haltung = h && HALTUNG_SATZ[h.haltung] && !(e?.art === "realisiert") ? ` ${HALTUNG_SATZ[h.haltung]}${haltungIn ? ` (${haltungIn})` : ""}.` : "";
  if (e && c.art === "kauf") {
    const x = e.netto_chf ?? e.brutto_chf ?? 0, r = e.relativ_welt;
    const welt = r == null ? "" : ` und ${r >= 0 ? "vor" : "hinter"} der Welt`;
    if (e.art === "realisiert" && s?.ausstieg)
      return `Abgeschlossen am ${datum(s.ausstieg.datum)}: ${GRUND[s.ausstieg.grund] || s.ausstieg.grund}, ${x >= 0 ? "mit Gewinn" : "mit Verlust"}${welt}.`;
    return `${x >= 0 ? "Im Plus" : "Im Minus"} seit dem Einstieg${welt}.${haltung}`;
  }
  if (e) {
    const recht = (e.relativ_welt ?? 0) >= 0, fertig = e.art === "realisiert";
    return `Der Titel lief ${fertig ? "bis zum Schluss" : "seit der Warnung"} ${recht ? "schwächer" : "stärker"} als die Welt: Die Warnung ${fertig ? "lag" : "liegt"} ${recht ? "richtig" : "falsch"}.${haltung}`;
  }
  const entgangen = s?.verpasst ? ` Ein Kauf zur ersten Eröffnung hätte ${pct(s.verpasst.instrument)} gebracht; das zählt nicht.` : "";
  if (s?.zustand === "order_offen" && a.typ === "limit") {
    const d = abstandZumLimit(c);
    const lage = d == null ? "" : d >= 0 ? ", der Kurs liegt noch darüber" : ", der Kurs liegt darunter";
    return `Die Order ist noch nicht ausgeführt: Limit ${kurs(a.limit, w)}${lage}. Sie gilt bis ${datum(a.gueltig_bis)}.${haltung}`;
  }
  if (s?.zustand === "wartet" || !s) return "Wird zur nächsten Börseneröffnung nach der Veröffentlichung ausgeführt.";
  return `${(ZUSTAND[s.zustand] || s.zustand).replace(/^./, (x) => x.toUpperCase())}.${entgangen}`;
}

/** Letzte Haltung der Redaktion zu einem Call (aus den Ereignissen), für den Satz unter dem Urteil. */
export function letzteHaltung(c: CallVoll): { ausgabe: string | null; haltung: string } | null {
  const h = c.ereignisse.filter((x) => x.art === "haltung");
  const z = h[h.length - 1];
  return z ? { ausgabe: z.ausgabe_id ?? null, haltung: String(z.daten.haltung || "") } : null;
}

/** Wer im Duell vorne liegt, gerundet wie angezeigt (eine Nachkommastelle), damit Satz und Zahlen zusammenpassen. */
export function duellStand(autor: number | null | undefined, du: number | null | undefined): { vorne: "autor" | "du" | null; abstand: number | null } {
  if (autor == null || du == null) return { vorne: null, abstand: null };
  const r = (x: number) => Math.round(x * 1000) / 10;
  const a = r(autor), m = r(du);
  return { vorne: a > m ? "autor" : m > a ? "du" : null, abstand: Math.round(Math.abs(a - m) * 10) / 10 };
}
export function duellWorte(s: { vorne: "autor" | "du" | null; abstand: number | null }): string {
  if (s.abstand == null) return "noch offen";
  return s.vorne === "autor" ? "Autor vorne" : s.vorne === "du" ? "Du vorne" : "Gleichstand";
}
export function prozentpunkte(x: number | null): string {
  return x == null ? "–" : `${x.toLocaleString("de-CH", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Pkt.`;
}

/** Warum jemand vorne liegt: eigene Ideen gegen gefolgte und ausgelassene Calls. */
export function duellWarum(v: { eigene_ideen: Gruppe; gefolgt: Gruppe; ignoriert: Gruppe }): string {
  const t: string[] = [];
  if (v.eigene_ideen.n && v.gefolgt.n)
    t.push(`Deine eigenen Ideen stehen bei ${pct(v.eigene_ideen.mittel_relativ_welt)}, die Calls, denen du gefolgt bist, bei ${pct(v.gefolgt.mittel_relativ_welt)}.`);
  else if (v.eigene_ideen.n) t.push(`Deine eigenen Ideen stehen bei ${pct(v.eigene_ideen.mittel_relativ_welt)}.`);
  else if (v.gefolgt.n) t.push(`Du bist ${v.gefolgt.n === 1 ? "einem Call" : `${v.gefolgt.n} Calls`} gefolgt, im Mittel ${pct(v.gefolgt.mittel_relativ_welt)}.`);
  if (v.ignoriert.n) t.push(`${v.ignoriert.n === 1 ? "Der Call, den du ausgelassen hast, steht" : `Die ${v.ignoriert.n} Calls, die du ausgelassen hast, stehen`} bei ${pct(v.ignoriert.mittel_relativ_welt)}.`);
  return t.join(" ");
}

// ------------------------------------------------------------------ Was neu ist (nur in diesem Browser)
const SPEICHER = "tw-gesehen";
interface Gesehen { calls?: string; a?: string; f?: Record<string, string> }
function lesen(): Gesehen { try { return JSON.parse(localStorage.getItem(SPEICHER) || "{}") as Gesehen; } catch { return {}; } }
function schreiben(g: Gesehen) { try { localStorage.setItem(SPEICHER, JSON.stringify(g)); } catch { /* privat oder voll */ } }
export function callsGesehen(jetzt: string): void { schreiben({ ...lesen(), calls: jetzt }); }
/** Die neueste Ausgabe gilt als gesehen, sobald die Startseite sie gezeigt hat. */
export function ausgabeGesehen(id: string): void { if (lesen().a !== id) schreiben({ ...lesen(), a: id }); }
export function neueAusgabe(id: string | undefined): boolean { return !!id && lesen().a !== id; }
export function antwortGesehen(schluessel: string, jetzt: string): void { const g = lesen(); schreiben({ ...g, f: { ...(g.f || {}), [schluessel]: jetzt } }); }

/** Beantwortete Fragen, die seit dem letzten Öffnen ihres Chats dazugekommen sind, je Bezug («call:C-0001»). */
export function neueAntworten(fragen: { bezug_art: string; bezug_id: string | null; status: string; beantwortet_at?: string | null }[]): Set<string> {
  const g = lesen().f || {};
  const aus = new Set<string>();
  for (const f of fragen) {
    const k = `${f.bezug_art}:${f.bezug_id || ""}`;
    if (f.status !== "offen" && f.beantwortet_at && (!g[k] || f.beantwortet_at > g[k])) aus.add(k);
  }
  return aus;
}
/** Calls, die seit dem letzten Besuch der Calls-Seite erschienen sind. Beim allerersten Besuch gilt nichts als neu. */
export function neueCalls(calls: { veroeffentlicht_at: string }[]): number {
  const g = lesen().calls;
  return g ? calls.filter((c) => c.veroeffentlicht_at > g).length : 0;
}
