import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from "preact/hooks";
import { ausgabeName, duell, offen, useApp } from "../kontext.js";
import { datum, datumLang, jetzt, kurzName, ZUSTAND } from "../format.js";
import { Art, CallZeile, Veraenderung } from "../ui.js";
import { callsGesehen, neueAntworten } from "../lage.js";
import { saetze } from "../kapitel.js";
import { Duell } from "./zeugnis.js";
import { termine } from "./calls.js";
import { gekippt } from "./zeitung.js";
import { kurse as kurseLaden } from "../daten.js";
export const NIE = new Set(["verfallen", "zurueckgezogen", "nicht_ausgefuehrt"]);
export function grund(c) {
    const h = c.ereignisse.filter((e) => e.art === "haltung").pop();
    const t = String(h?.daten?.begruendung || "").replace(/\s*\[[^\]]*\]/g, "").trim();
    return t ? { text: saetze(t)[0], ausgabe: h?.ausgabe_id || null } : null;
}
export function SeitCall({ c, etikett }) {
    const [w, setW] = useState(null);
    useEffect(() => {
        const ab = c.veroeffentlicht_at.slice(0, 10);
        kurseLaden([c.symbol, c.benchmark_welt], ab).then((k) => {
            const r = (s) => {
                const z = (k[s] || []).filter((x) => x.datum >= ab);
                const o = z[0]?.eroeffnung || z[0]?.schluss, e = z[z.length - 1];
                return z.length && o ? { pct: e.schluss / o - 1, ab: z[0].datum, bis: e.datum } : null;
            };
            const t = r(c.symbol), x = r(c.benchmark_welt);
            setW(t ? { titel: t.pct, welt: x?.pct ?? null, ab: t.ab, bis: t.bis } : null);
        }).catch(() => setW(null));
    }, [c.id]);
    if (!w)
        return null;
    return _jsxs("span", { class: "seit-call", children: [etikett || "Seit dem Call", ": ", kurzName(c.name), " ", _jsx(Veraenderung, { x: w.titel }), w.welt != null && _jsxs(_Fragment, { children: [", Welt ", _jsx(Veraenderung, { x: w.welt })] }), _jsxs("span", { class: "meta", children: [" ", w.ab === w.bis ? `am ${datum(w.bis, false)}` : `${datum(w.ab, false)} bis ${datum(w.bis, false)}`, ", ab Er\u00F6ffnung"] })] });
}
function Verzichte() {
    const { daten } = useApp();
    const st = daten.verzicht_stand || {};
    const liste = [...daten.ausgaben, ...(daten.ersetzte || [])].filter((a) => a.diesmal_nichts && a.bester_kandidat && !a.bester_kandidat.kaufen && st[`V-${a.id}`]);
    if (!liste.length)
        return null;
    const z = daten.stand.zeugnis_verzichte;
    return (_jsxs("section", { class: "abstand-gross", "aria-labelledby": "verzichte-titel", children: [_jsx("h2", { id: "verzichte-titel", class: "abschnitt-titel", children: "Verzichte" }), _jsx("p", { class: "meta", children: "Sagt die Redaktion \u00ABdiesmal nichts\u00BB, wird ihr bester Kandidat trotzdem gemessen: ab der n\u00E4chsten Er\u00F6ffnung drei Monate gegen die Welt. L\u00E4uft er der Welt davon, war der Verzicht zu vorsichtig. Z\u00E4hlt nicht in die Bilanz der Calls." }), z?.text && _jsx("p", { class: "lese klein", children: z.text }), _jsx("ul", { class: "call-zu-liste", children: liste.map((a) => {
                    const s = st[`V-${a.id}`], e = s.ergebnis, bk = a.bester_kandidat;
                    return (_jsx("li", { children: _jsxs("a", { href: daten.ausgaben[0].id === a.id ? "#/" : `#/ausgabe/${a.id}`, children: [_jsxs("span", { class: "call-zu-kopf", children: [_jsx("b", { children: bk.name }), _jsxs("span", { class: "meta", children: ["Verzicht in ", ausgabeName(daten, a.id), gekippt(a) ? ", Ja nach der Gegenlesung verworfen" : ""] })] }), s.einstieg && e && e.relativ_welt != null
                                    ? _jsxs("span", { class: "seit-call", children: ["Seit ", datum(s.einstieg.datum, false), ": ", kurzName(bk.name), " ", _jsx(Veraenderung, { x: e.brutto_chf ?? null }), " in Franken, Vorsprung auf die Welt ", _jsx(Veraenderung, { x: -e.relativ_welt }), _jsxs("span", { class: "meta", children: [" ", e.relativ_welt >= 0 ? "Verzicht bisher richtig" : "bisher zu vorsichtig"] })] })
                                    : _jsx("span", { class: "meta", children: "Gemessen wird ab der n\u00E4chsten Er\u00F6ffnung." })] }) }, a.id));
                }) })] }));
}
export function Redaktion() {
    const { daten } = useApp();
    const neu = neueAntworten(daten.fragen);
    const offene = daten.calls.filter(offen).slice().reverse();
    const zu = daten.calls.filter((c) => !offen(c)).slice().reverse();
    const tl = termine(daten);
    useEffect(() => { callsGesehen(jetzt().toISOString()); }, []);
    const du = duell(daten);
    const ausgefuehrt = daten.calls.filter((c) => c.stand?.einstieg).length;
    const nie = daten.calls.filter((c) => NIE.has(c.stand?.zustand || "")).length;
    const bilanz = ausgefuehrt > 0 || (du?.du.n || 0) > 0;
    return (_jsxs("div", { class: "spalte redaktion", children: [_jsx("div", { class: "seitentitel", children: _jsx("h1", { children: "Redaktion" }) }), _jsxs("section", { "aria-labelledby": "calls-titel", children: [_jsx("h2", { id: "calls-titel", class: "abschnitt-titel", children: "Calls" }), offene.length > 0
                        ? _jsx("ul", { class: "call-liste", children: offene.map((c) => _jsx("li", { children: _jsx(CallZeile, { c: c, neu: neu.has(`call:${c.id}`) }) }, c.id)) })
                        : _jsx("p", { class: "meta", children: "Kein Call offen. Die Redaktion kauft nur, wenn es Sinn ergibt; neue Calls stehen in der Zeitung." }), tl.length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { class: "kapital abstand-o", children: "N\u00E4chste Pr\u00FCfpunkte" }), _jsx("ul", { class: "zeilen termine", children: tl.map((x, i) => _jsxs("li", { children: [_jsx("span", { children: datum(x.d) }), _jsx("a", { href: `#/call/${x.id}`, children: x.was })] }, i)) })] }), zu.length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { class: "kapital abstand-gross", children: "Abgeschlossen" }), _jsx("ul", { class: "call-zu-liste", children: zu.map((c) => {
                                    const g = grund(c), z = c.stand?.zustand || "";
                                    return (_jsx("li", { children: _jsxs("a", { href: `#/call/${c.id}`, children: [_jsxs("span", { class: "call-zu-kopf", children: [_jsx("b", { children: c.name }), _jsxs("span", { class: "meta", children: [_jsx(Art, { art: c.art }), ", ", ZUSTAND[z] || z, g?.ausgabe ? ` in ${ausgabeName(daten, g.ausgabe)}` : ""] })] }), g && _jsx("span", { class: "call-zu-grund", children: g.text }), NIE.has(z) && _jsx(SeitCall, { c: c, etikett: "H\u00E4tte seither gebracht" })] }) }, c.id));
                                }) })] })] }), _jsx(Verzichte, {}), _jsxs("section", { class: "abstand-gross", "aria-labelledby": "bilanz-titel", children: [_jsx("h2", { id: "bilanz-titel", class: "abschnitt-titel", children: "Bilanz" }), bilanz ? _jsx(Duell, { eingebettet: true })
                        : _jsxs("p", { class: "lese klein", children: ["Noch keine Bilanz. Bisher ", daten.calls.length, " ", daten.calls.length === 1 ? "Call" : "Calls", nie ? `, ${nie === daten.calls.length ? (nie === 1 ? "nie ausgelöst" : "alle nie ausgelöst") : `${nie} nie ausgelöst`}` : "", ". Gez\u00E4hlt wird ab dem ersten ausgef\u00FChrten Call, gegen den Welt-ETF und nach Kosten."] })] }), _jsxs("section", { class: "abstand-gross", "aria-labelledby": "ausgaben-titel", children: [_jsx("h2", { id: "ausgaben-titel", class: "abschnitt-titel", children: "Ausgaben" }), _jsx("ul", { class: "liste-schlicht", children: daten.ausgaben.map((a) => (_jsx("li", { children: _jsxs("a", { class: "block", href: daten.ausgaben[0].id === a.id ? "#/" : `#/ausgabe/${a.id}`, children: [_jsxs("div", { class: "meta", children: [a.art === "ausgabe" ? `Ausgabe Nr. ${a.nummer}` : ausgabeName(daten, a.id), ", ", datumLang(a.veroeffentlicht_at)] }), _jsx("h3", { children: a.titel })] }) }, a.id))) })] })] }));
}
