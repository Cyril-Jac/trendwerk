// Gemeinsamer Zustand der App: Daten, Neu laden, Chat und Ordermaske öffnen.
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { CallVoll, Daten, DepotAnalyse, Kostenmodell, ZeugnisAutor } from "./typen.js";
import { STANDARD_MODELL } from "./rechnen.js";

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
export function offen(c: CallVoll): boolean { return !c.stand || ["wartet", "order_offen", "laufend", "faellig"].includes(c.stand.zustand); }
