// Gemeinsamer Zustand der App: Daten, Neu laden, Chat und Ordermaske öffnen.
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { Ausgabe, CallVoll, Daten, DepotAnalyse, Gruppe, Kostenmodell, Vergleich, ZeugnisAutor } from "./typen.js";
import { STANDARD_MODELL } from "./rechnen.js";
import { datum } from "./format.js";

export interface Bezug { art: "ausgabe" | "call" | "allgemein"; id: string | null; titel: string }
export interface Ordervorschlag { symbol: string; name: string; waehrung?: string | null; saxo?: string | null; richtung?: "kauf" | "verkauf"; einsatz?: string; thema?: string | null; limit?: number | null }
export interface App {
  daten: Daten; offline: boolean; fehler: string | null; laedt: boolean;
  neuLaden: () => Promise<void>; setzeDaten: (f: (d: Daten) => Daten) => void;
  chat: (b: Bezug) => void; order: (v: Ordervorschlag) => void;
}
export const AppKontext = createContext<App | null>(null);
export function useApp(): App {
  const a = useContext(AppKontext);
  if (!a) throw new Error("App-Kontext fehlt");
  return a;
}

export function call(d: Daten, id: string): CallVoll | undefined { return d.calls.find((c) => c.id === id); }
export function depot(d: Daten): DepotAnalyse | null { return (d.stand.depot_analyse as DepotAnalyse) || null; }
export function kostenmodell(d: Daten): Kostenmodell { return { ...STANDARD_MODELL, ...((d.stand.kostenmodell as Kostenmodell) || {}) }; }
export function zeugnis(d: Daten): ZeugnisAutor | null { return (d.stand.zeugnis_autor as ZeugnisAutor) || null; }
export const alleAusgaben = (d: Daten): Ausgabe[] => d.ausgaben.concat(d.ersetzte || []);
/** Auch ersetzte Ausgaben: Alte Verweise bleiben lesbar. */
export function ausgabeVon(d: Daten, id: string): Ausgabe | undefined { return alleAusgaben(d).find((x) => x.id === id); }
/** «Ausgabe Nr. 4», «Eilmeldung vom 8. Dez.» statt der internen Kennung. */
export function ausgabeName(d: Daten, id: string): string {
  const a = ausgabeVon(d, id);
  if (!a) return id;
  return a.art === "ausgabe" || a.art === "quartal" ? `Ausgabe Nr. ${a.nummer}` : `${a.art === "eilmeldung" ? "Eilmeldung" : "These"} vom ${datum(a.veroeffentlicht_at, false)}`;
}
export function offen(c: CallVoll): boolean { return !c.stand || ["wartet", "order_offen", "laufend", "faellig"].includes(c.stand.zustand); }

/** Duell: alle Calls des Autors gegen deine Käufe (eigene Ideen und gefolgte Calls), je Idee gegen den Welt-ETF. */
export function duell(d: Daten): { autor: Gruppe; du: Gruppe; seit: string | null; stand: string; v: Vergleich } | null {
  const v = d.stand.vergleich as Vergleich | undefined;
  if (!v) return null;
  const g = [v.eigene_ideen, v.gefolgt].filter((x) => x && x.n > 0);
  const mittel = (k: "mittel_relativ_welt" | "trefferquote") => {
    const t = g.filter((x) => x[k] != null), m = t.reduce((s, x) => s + x.n, 0);
    return m ? t.reduce((s, x) => s + (x[k] as number) * x.n, 0) / m : null;
  };
  return { autor: v.autor_alle, du: { n: g.reduce((s, x) => s + x.n, 0), mittel_relativ_welt: mittel("mittel_relativ_welt"), trefferquote: mittel("trefferquote") }, seit: v.seit, stand: v.stand, v };
}
