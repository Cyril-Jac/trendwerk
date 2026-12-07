// Gemeinsamer Zustand der App: Daten, Neu laden, Chat und Ordermaske öffnen.
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { STANDARD_MODELL } from "./rechnen.js";
export const AppKontext = createContext(null);
export function useApp() {
    const a = useContext(AppKontext);
    if (!a)
        throw new Error("App-Kontext fehlt");
    return a;
}
export function call(d, id) { return d.calls.find((c) => c.id === id); }
export function depot(d) { return d.stand.depot_analyse || null; }
export function kostenmodell(d) { return { ...STANDARD_MODELL, ...(d.stand.kostenmodell || {}) }; }
export function zeugnis(d) { return d.stand.zeugnis_autor || null; }
export function offen(c) { return !c.stand || ["wartet", "order_offen", "laufend", "faellig"].includes(c.stand.zustand); }
