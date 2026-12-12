// Kapitel einer Ausgabe: Die Startseite zeigt nur ein Briefing (Kernsätze, was zu tun ist, Märkte) und das
// Inhaltsverzeichnis; gelesen wird kapitelweise mit Wischen. Kernsätze und Kandidatenliste liefert der Autor
// (kennzahlen.kurz, kennzahlen.kandidaten); ältere Ausgaben ohne diese Felder nehmen die ersten Sätze des Leads.
import { ohneMarken } from "./text.js";
import type { Ausgabe } from "./typen.js";

export interface Kapitel { titel: string; text: string; art: "text" | "entscheide" }
export interface KandidatKurz { name: string; symbol?: string; urteil: "ja" | "nein" | "bedingt"; grund: string }

/** Sätze ohne Belegmarken. Trennt nur vor einem Grossbuchstaben, einer Ziffer oder einem Anführungszeichen,
 *  damit Dezimalzahlen (7'046.57) und Abkürzungen mitten im Satz nicht zerschnitten werden. */
// Abkürzungen, nach denen kein Satz endet («11.4 Mrd. USD», «Nr. 4», «z. B. Nestlé»)
const ABK = /(?:\b(?:Mrd|Mio|Tsd|Bio|Nr|bzw|ca|vgl|inkl|exkl|Dr|Prof|St|Abs|Art|Jan|Feb|Apr|Aug|Sept|Okt|Nov|Dez|resp|evtl|[zdu]|z\.\s?B|d\.\s?h|u\.\s?a)\.)$/;
export function saetze(t: string): string[] {
  const teile = ohneMarken(t).replace(/[ \t]{2,}/g, " ").replace(/([.!?])\s+(?=[A-ZÄÖÜ«"„0-9])/g, "$1\u0001").split("\u0001");
  const aus: string[] = [];
  for (const x of teile) {
    const v = aus[aus.length - 1];
    // nach Abkürzungen und Ordnungszahlen («7. Dez.», «die 3. Welle») geht derselbe Satz weiter
    if (v && (ABK.test(v) || /(?:^|\s)\d{1,2}\.$/.test(v))) aus[aus.length - 1] += " " + x;
    else aus.push(x);
  }
  return aus.map((s) => s.trim()).filter(Boolean);
}
export function kuerzen(s: string, max: number): string { return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s; }
export function vorschau(t: string, max = 150): string { return kuerzen(saetze(t)[0] || "", max); }
export function lesezeit(t: string): number { return Math.max(1, Math.round(ohneMarken(t).split(/\s+/).filter(Boolean).length / 200)); }

export function hatEntscheide(a: Ausgabe, neueCalls: number): boolean {
  return (a.haltungen || []).length > 0 || !!a.bester_kandidat || a.diesmal_nichts || neueCalls > 0;
}
export function entscheidTexte(a: Ausgabe): string[] {
  return [...(a.haltungen || []).map((h) => h.begruendung), a.bester_kandidat?.begruendung || ""].filter(Boolean);
}
export function kapitelVon(a: Ausgabe, neueCalls: number): Kapitel[] {
  const k: Kapitel[] = a.inhalt.abschnitte.map((s, i) => ({ titel: s.titel || (i === 0 ? "Einstieg" : `Teil ${i + 1}`), text: s.text, art: "text" }));
  if (hatEntscheide(a, neueCalls)) k.push({ titel: "Haltungen und Entscheide", text: entscheidTexte(a).join("\n\n"), art: "entscheide" });
  return k;
}

export function kernsaetze(a: Ausgabe): string[] {
  const k = (a.kennzahlen as Record<string, unknown> | undefined)?.kurz;
  if (Array.isArray(k) && k.length) return k.slice(0, 3).map((x) => ohneMarken(String(x)));
  return saetze(a.lead || "").slice(0, 3).map((s) => kuerzen(s, 180));
}
export function kandidatenVon(a: Ausgabe): KandidatKurz[] | null {
  const k = (a.kennzahlen as Record<string, unknown> | undefined)?.kandidaten;
  return Array.isArray(k) && k.length ? (k as KandidatKurz[]) : null;
}
/** Kapitel, über dem die Kandidatenliste steht: «Die Kandidaten …»; sonst das Kapitel mit den Entscheiden. */
export function kandidatenKapitel(k: Kapitel[]): number {
  const i = k.findIndex((x) => /kandidaten/i.test(x.titel));
  return i >= 0 ? i : k.findIndex((x) => x.art === "entscheide");
}

// Gelesene Kapitel je Ausgabe (nur in diesem Browser; fehlt der Speicher, gibt es einfach keine Haken)
const SPEICHER = "tw-gelesen";
function lesen(): Record<string, number[]> { try { return JSON.parse(localStorage.getItem(SPEICHER) || "{}"); } catch { return {}; } }
export function gelesen(id: string): Set<number> { return new Set(lesen()[id] || []); }
export function alsGelesen(id: string, n: number): void {
  try {
    const j = lesen();
    j[id] = [...new Set([...(j[id] || []), n])];
    const ids = Object.keys(j);
    if (ids.length > 40) delete j[ids[0]];
    localStorage.setItem(SPEICHER, JSON.stringify(j));
  } catch { /* privat oder voll: ohne Haken weiter */ }
}
