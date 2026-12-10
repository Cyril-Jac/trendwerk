// Gemeinsamer Zustand der App: Daten, Neu laden, Chat und Ordermaske öffnen.
import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { STANDARD_MODELL } from "./rechnen.js";
import { datum } from "./format.js";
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
/** «Ausgabe Nr. 4», «Eilmeldung vom 8. Dez.» statt der internen Kennung. */
export function ausgabeName(d, id) {
    const a = d.ausgaben.find((x) => x.id === id);
    if (!a)
        return id;
    return a.art === "ausgabe" || a.art === "quartal" ? `Ausgabe Nr. ${a.nummer}` : `${a.art === "eilmeldung" ? "Eilmeldung" : "These"} vom ${datum(a.veroeffentlicht_at, false)}`;
}
export function offen(c) { return !c.stand || ["wartet", "order_offen", "laufend", "faellig"].includes(c.stand.zustand); }
/** Duell: alle Calls des Autors gegen deine Käufe (eigene Ideen und gefolgte Calls), je Idee gegen den Welt-ETF. */
export function duell(d) {
    const v = d.stand.vergleich;
    if (!v)
        return null;
    const g = [v.eigene_ideen, v.gefolgt].filter((x) => x && x.n > 0);
    const mittel = (k) => {
        const t = g.filter((x) => x[k] != null), m = t.reduce((s, x) => s + x.n, 0);
        return m ? t.reduce((s, x) => s + x[k] * x.n, 0) / m : null;
    };
    return { autor: v.autor_alle, du: { n: g.reduce((s, x) => s + x.n, 0), mittel_relativ_welt: mittel("mittel_relativ_welt"), trefferquote: mittel("trefferquote") }, seit: v.seit, stand: v.stand, v };
}
