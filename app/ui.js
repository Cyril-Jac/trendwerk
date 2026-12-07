import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef } from "preact/hooks";
import { datum, pct, richtung, URTEIL } from "./format.js";
// ------------------------------------------------------------------ Zeichen (24er Raster, Strich)
const PFADE = {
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
export function Zeichen({ n, titel }) {
    return (_jsxs("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": titel ? undefined : "true", role: titel ? "img" : undefined, children: [titel && _jsx("title", { children: titel }), _jsx("path", { d: PFADE[n] || "" })] }));
}
// ------------------------------------------------------------------ Zahlen und Abzeichen
export function Veraenderung({ x, gross }) {
    const r = richtung(x);
    return _jsx("span", { class: `${r ? "zahl-" + r : ""}${gross ? " gross" : ""}`, children: pct(x) });
}
export function Art({ art }) {
    return _jsx("span", { class: `art ${art}`, children: art === "kauf" ? "Kauf" : "Warnung" });
}
export function Ueberzeugung({ w }) {
    const n = w === "hoch" ? 3 : w === "mittel" ? 2 : 1;
    return (_jsxs("span", { class: "stufen", title: "\u00DCberzeugung des Autors", children: [_jsx("span", { "aria-hidden": "true", children: [1, 2, 3].map((i) => _jsx("i", { class: i <= n ? "an" : "" }, i)) }), "\u00DCberzeugung ", w] }));
}
export function Faktenlage({ w }) {
    const kreis = w === "belegt" ? _jsx("circle", { cx: "6", cy: "6", r: "5", fill: "currentColor" })
        : w === "teilweise" ? _jsxs(_Fragment, { children: [_jsx("circle", { cx: "6", cy: "6", r: "4.5", fill: "none", stroke: "currentColor" }), _jsx("path", { d: "M6 1.5a4.5 4.5 0 0 1 0 9z", fill: "currentColor" })] })
            : _jsx("circle", { cx: "6", cy: "6", r: "4.5", fill: "none", stroke: "currentColor", "stroke-dasharray": "2 2" });
    return _jsxs("span", { class: "lage-zeichen", title: "Faktenlage", children: [_jsx("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", children: kreis }), "Fakten ", w] });
}
export function Kennzahl({ wert, etikett, gross }) {
    return _jsxs("div", { class: "kennzahl", children: [_jsx("span", { class: `wert${gross ? " gross" : ""}`, children: wert }), _jsx("span", { class: "etikett", children: etikett })] });
}
// ------------------------------------------------------------------ Zustände
export function Leer({ titel, children, aktion }) {
    return _jsxs("div", { class: "leer", children: [_jsx("h3", { children: titel }), children && _jsx("p", { children: children }), aktion && _jsx("div", { class: "knopfreihe", style: "justify-content:center", children: aktion })] });
}
export function Skelett({ h = 18, b = "100%" }) {
    return _jsx("div", { class: "skelett", style: `height:${h}px;width:${b};margin:8px 0`, "aria-hidden": "true" });
}
export function Laden() {
    return _jsxs("div", { role: "status", "aria-live": "polite", children: [_jsx("span", { class: "unsichtbar", children: "Wird geladen" }), _jsx(Skelett, { h: 44, b: "40%" }), _jsx(Skelett, { h: 28 }), _jsx(Skelett, {}), _jsx(Skelett, {}), _jsx(Skelett, { b: "70%" })] });
}
export function Hinweis({ achtung, children }) {
    return _jsxs("div", { class: `hinweis${achtung ? " achtung" : ""}`, role: achtung ? "note" : undefined, children: [_jsx(Zeichen, { n: achtung ? "warnung" : "info" }), _jsx("div", { children: children })] });
}
// ------------------------------------------------------------------ Blatt (Dialog)
export function Blatt({ titel, zu, children }) {
    const ref = useRef(null);
    useEffect(() => {
        const vorher = document.activeElement;
        const el = ref.current;
        const fokusierbar = () => Array.from(el.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((x) => !x.hasAttribute("disabled"));
        (fokusierbar()[1] || fokusierbar()[0] || el).focus();
        const taste = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                zu();
            }
            if (e.key === "Tab") {
                const f = fokusierbar();
                if (!f.length)
                    return;
                if (e.shiftKey && document.activeElement === f[0]) {
                    e.preventDefault();
                    f[f.length - 1].focus();
                }
                else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
                    e.preventDefault();
                    f[0].focus();
                }
            }
        };
        document.addEventListener("keydown", taste);
        document.body.style.overflow = "hidden";
        return () => { document.removeEventListener("keydown", taste); document.body.style.overflow = ""; vorher?.focus?.(); };
    }, []);
    return (_jsx("div", { class: "schleier", onClick: (e) => { if (e.target === e.currentTarget)
            zu(); }, children: _jsxs("div", { class: "blatt", role: "dialog", "aria-modal": "true", "aria-label": titel, ref: ref, tabIndex: -1, children: [_jsx("div", { class: "blatt-griff", "aria-hidden": "true" }), _jsxs("div", { class: "blatt-kopf", children: [_jsx("h2", { children: titel }), _jsx("button", { class: "knopf-symbol", onClick: zu, "aria-label": "Schliessen", children: _jsx(Zeichen, { n: "schliessen" }) })] }), children] }) }));
}
// ------------------------------------------------------------------ Segmente
export function Segmente({ wert, optionen, setzen, etikett }) {
    return (_jsx("div", { class: "segmente", role: "group", "aria-label": etikett, children: optionen.map(([w, t]) => _jsx("button", { type: "button", "aria-pressed": w === wert ? "true" : "false", onClick: () => setzen(w), children: t }, w)) }));
}
// ------------------------------------------------------------------ Gewichte (Balken, eine Farbe; über 100 % schraffiert)
export function Gewichte({ teile, beschriftung }) {
    const max = Math.max(1, ...teile.map((t) => t.gewicht || 0));
    return (_jsx("div", { class: "gewichte", role: "list", "aria-label": beschriftung, children: teile.map((t) => (_jsxs("div", { class: "gewicht", role: "listitem", children: [_jsx("span", { class: "name", title: t.name, children: t.name }), _jsx("span", { class: "spur", "aria-hidden": "true", children: _jsx("span", { class: (t.gewicht || 0) > 1 ? "ueber" : "", style: `width:${Math.max(0, ((t.gewicht || 0) / max) * 100)}%` }) }), _jsx("span", { class: "prozent", children: t.gewicht == null ? "–" : `${(t.gewicht * 100).toLocaleString("de-CH", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %` })] }, t.name))) }));
}
// ------------------------------------------------------------------ Lebenslauf eines Calls
export function Lebenslauf({ c }) {
    const s = c.stand;
    const stationen = [];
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
    return (_jsxs("div", { class: "lebenslauf", children: [_jsx("span", { class: "fortschritt", style: `width:calc(${(erreicht / (stationen.length - 1)) * 100}% - 12px)`, "aria-hidden": "true" }), _jsx("ol", { "aria-label": "Lebenslauf des Calls", children: stationen.map((st, i) => (_jsxs("li", { title: st.titel, children: [_jsx("span", { class: `station ${st.klasse}`, "aria-hidden": "true" }), _jsx("span", { class: "station-text", children: st.text }), _jsx("span", { class: "unsichtbar", children: st.titel })] }, i))) })] }));
}
