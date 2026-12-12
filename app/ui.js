import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from "preact/hooks";
import { datum, kurs, laenge, pct, richtung, URTEIL, ZUSTAND } from "./format.js";
import { hauptzahl } from "./lage.js";
const PFADE = {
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
export function Zeichen({ n, titel }) {
    return (_jsxs("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": titel ? undefined : "true", role: titel ? "img" : undefined, children: [titel && _jsx("title", { children: titel }), _jsx("path", { d: PFADE[n] || "" })] }));
}
export function Veraenderung({ x, neutral }) {
    const r = neutral ? "" : richtung(x);
    return _jsx("span", { class: r ? "zahl-" + r : undefined, children: pct(x) });
}
export function Art({ art }) {
    return _jsx("span", { class: `art ${art}`, children: art === "kauf" ? "Kauf" : "Warnung" });
}
export function Merkmale({ c }) {
    const fakten = { belegt: "Fakten belegt", teilweise: "Fakten teilweise belegt", spekulation: "spekulativ" }[c.faktenlage] || `Fakten ${c.faktenlage}`;
    return _jsxs("p", { class: "merkmale", children: ["\u00DCberzeugung ", c.ueberzeugung, " \u00B7 ", fakten, " \u00B7 Einsatz ", c.einsatz] });
}
export function Kennzahl({ wert, etikett, gross, zusatz }) {
    return _jsxs("div", { class: "kennzahl", children: [_jsx("span", { class: "etikett", children: etikett }), _jsx("span", { class: `wert${gross ? " gross" : ""}`, children: wert }), zusatz && _jsx("span", { class: "zusatz", children: zusatz })] });
}
const HALTUNGSKLASSE = { raus: " verlust", aendert: " achtung", bedingung_erfuellt: " akzent", bedingung_faellt: " achtung" };
export function Haltungsmarke({ h, text }) {
    return _jsx("span", { class: `marke${HALTUNGSKLASSE[h] || ""}`, children: text });
}
export function Leer({ titel, children, aktion }) {
    return _jsxs("div", { class: "leer", children: [_jsx("h3", { children: titel }), children && _jsx("p", { children: children }), aktion && _jsx("div", { class: "knopfreihe", children: aktion })] });
}
export function Skelett({ h = 18, b = "100%" }) {
    return _jsx("div", { class: "skelett", style: `height:${h}px;width:${b}`, "aria-hidden": "true" });
}
export function Laden() {
    return (_jsxs("div", { role: "status", "aria-live": "polite", class: "laden", children: [_jsx("span", { class: "unsichtbar", children: "Wird geladen" }), _jsx(Skelett, { h: 12, b: "30%" }), _jsx(Skelett, { h: 26, b: "62%" }), _jsx(Skelett, { h: 56 }), _jsx("div", { class: "abstand-gross" }), _jsx(Skelett, { h: 34, b: "88%" }), _jsx(Skelett, { h: 34, b: "70%" }), _jsx(Skelett, { b: "94%" }), _jsx(Skelett, { b: "86%" }), _jsx(Skelett, { b: "90%" }), _jsx("div", { class: "abstand-gross" }), _jsx(Skelett, { h: 40 }), _jsx(Skelett, { h: 40 }), _jsx(Skelett, { h: 40 })] }));
}
export function Klapp({ titel, vorschau, children, offen, beimOeffnen, klasse }) {
    return (_jsxs("details", { class: `klapp${klasse ? " " + klasse : ""}`, open: offen, onToggle: (e) => { if (e.currentTarget.open)
            beimOeffnen?.(); }, children: [_jsxs("summary", { children: [_jsx("h2", { children: titel }), vorschau && _jsx("span", { class: "meta", children: vorschau })] }), _jsx("div", { class: "klapp-inhalt", children: children })] }));
}
export function Hinweis({ achtung, children }) {
    return _jsxs("div", { class: `hinweis${achtung ? " achtung" : ""}`, role: achtung ? "note" : undefined, children: [_jsx(Zeichen, { n: achtung ? "warnung" : "info" }), _jsx("div", { children: children })] });
}
export function Blatt({ titel, zu, children }) {
    const ref = useRef(null);
    const start = useRef(null);
    const [dy, setDy] = useState(0);
    useEffect(() => {
        const vorher = document.activeElement;
        const el = ref.current;
        const fokusierbar = () => Array.from(el.querySelectorAll("button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter((x) => !x.hasAttribute("disabled"));
        el.focus({ preventScroll: true });
        const taste = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                zu();
            }
            if (e.key === "Tab") {
                const f = fokusierbar();
                if (!f.length)
                    return;
                if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === el)) {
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
    const runter = (e) => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); };
    const ziehen = (e) => { if (start.current != null)
        setDy(Math.max(0, e.clientY - start.current)); };
    const los = () => { if (start.current == null)
        return; start.current = null; if (dy > 90)
        zu();
    else
        setDy(0); };
    return (_jsx("div", { class: "schleier", onClick: (e) => { if (e.target === e.currentTarget)
            zu(); }, children: _jsxs("div", { class: `blatt${start.current != null ? " zieht" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": titel, ref: ref, tabIndex: -1, style: dy ? `transform:translateY(${dy}px)` : undefined, children: [_jsx("div", { class: "blatt-griff", "aria-hidden": "true", onPointerDown: runter, onPointerMove: ziehen, onPointerUp: los, onPointerCancel: los }), _jsxs("div", { class: "blatt-kopf", children: [_jsx("h2", { children: titel }), _jsx("button", { class: "knopf-symbol", onClick: zu, "aria-label": "Schliessen", children: _jsx(Zeichen, { n: "schliessen" }) })] }), children] }) }));
}
export function Segmente({ wert, optionen, setzen, etikett }) {
    return (_jsx("div", { class: "segmente", role: "group", "aria-label": etikett, children: optionen.map(([w, t]) => _jsx("button", { type: "button", "aria-pressed": w === wert ? "true" : "false", onClick: () => setzen(w), children: t }, w)) }));
}
export function Gewichte({ teile, beschriftung }) {
    const max = Math.max(1, ...teile.map((t) => t.gewicht || 0));
    return (_jsx("div", { class: "gewichte", role: "list", "aria-label": beschriftung, children: teile.map((t) => (_jsxs("div", { class: "gewicht", role: "listitem", children: [_jsx("span", { children: t.name }), _jsx("span", { class: "spur", "aria-hidden": "true", children: _jsx("span", { class: (t.gewicht || 0) > 1 ? "ueber" : "", style: `width:${Math.max(0, ((t.gewicht || 0) / max) * 100)}%` }) }), _jsx("span", { class: "prozent", children: t.gewicht == null ? "–" : `${(t.gewicht * 100).toLocaleString("de-CH", { maximumFractionDigits: 1, minimumFractionDigits: 1 })} %` })] }, t.name))) }));
}
export function leiterVon(c) {
    if (c.art === "warnung")
        return null;
    const s = c.stand;
    const stopp = s?.stopp ?? c.ausstieg.stopp, ziel = s?.ziel ?? c.ausstieg.kursziel;
    const ein = s?.einstieg?.kurs ?? (c.ausfuehrung.typ === "limit" ? c.ausfuehrung.limit : null) ?? s?.hypothese?.kurs;
    const jetzt = s?.ausstieg?.kurs ?? s?.letzter?.kurs ?? s?.hypothese?.kurs;
    if (stopp == null || ziel == null || ein == null || jetzt == null)
        return null;
    return {
        stopp, ziel, ein, jetzt, w: c.waehrung || s?.waehrung || "",
        einName: s?.einstieg ? "Einstieg" : c.ausfuehrung.typ === "limit" ? "Limit" : "Veröffentlichung",
        jetztName: s?.ausstieg ? `Ausstieg ${datum(s.ausstieg.datum, false)}` : s?.letzter ? `Schluss ${datum(s.letzter.datum, false)}` : "bei Veröffentlichung",
        plus: jetzt >= ein,
    };
}
export function Kursleiter({ c, klein }) {
    const l = leiterVon(c);
    if (!l)
        return null;
    const lo = Math.min(l.stopp, l.ziel, l.ein, l.jetzt), hi = Math.max(l.stopp, l.ziel, l.ein, l.jetzt);
    const x = (v) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
    const p = (v) => `${x(v).toFixed(2)}%`;
    const a = Math.min(x(l.ein), x(l.jetzt)), b = Math.max(x(l.ein), x(l.jetzt));
    const zumStopp = (l.stopp - l.jetzt) / l.jetzt, zumZiel = (l.ziel - l.jetzt) / l.jetzt;
    const offen = !c.stand?.ausstieg;
    const text = `${l.jetztName} ${kurs(l.jetzt, l.w)}; ${l.einName} ${kurs(l.ein, l.w)}; Stopp ${kurs(l.stopp, l.w)}; Ziel ${kurs(l.ziel, l.w)}.`
        + (offen ? ` Bis zum Stopp ${pct(zumStopp)}, bis zum Ziel ${pct(zumZiel)}.` : "");
    const spur = (_jsxs("div", { class: "kl-spur", "aria-hidden": "true", children: [c.stand?.einstieg && _jsx("span", { class: `kl-strecke ${l.plus ? "plus" : "minus"}`, style: `left:${a.toFixed(2)}%;width:${(b - a).toFixed(2)}%` }), _jsx("span", { class: "kl-strich stopp", style: `left:${p(l.stopp)}` }), _jsx("span", { class: "kl-strich einstieg", style: `left:${p(l.ein)}` }), _jsx("span", { class: "kl-strich ziel", style: `left:${p(l.ziel)}` }), _jsx("span", { class: "kl-punkt", style: `left:${p(l.jetzt)}` })] }));
    if (klein)
        return _jsx("div", { class: "kursleiter klein", role: "img", "aria-label": text, children: spur });
    return (_jsxs("div", { class: "kursleiter", role: "img", "aria-label": text, children: [_jsx("div", { class: "kl-oben", "aria-hidden": "true", children: _jsx("span", { class: "kl-jetzt", style: `left:${Math.min(88, Math.max(12, x(l.jetzt))).toFixed(2)}%`, children: kurs(l.jetzt, l.w) }) }), spur, _jsxs("div", { class: "kl-unten", "aria-hidden": "true", children: [_jsxs("span", { children: ["Stopp ", _jsx("b", { children: kurs(l.stopp) }), offen && _jsx(_Fragment, { children: pct(zumStopp) })] }), _jsxs("span", { children: [l.einName, " ", _jsx("b", { children: kurs(l.ein) }), l.jetztName] }), _jsxs("span", { children: ["Ziel ", _jsx("b", { children: kurs(l.ziel) }), offen && _jsx(_Fragment, { children: pct(zumZiel) })] })] })] }));
}
export function CallZeile({ c, neu, ohneLeiter }) {
    const h = hauptzahl(c);
    return (_jsxs("a", { class: "call-zeile", href: `#/call/${c.id}`, children: [_jsxs("div", { class: "call-kopf", children: [_jsxs("div", { class: "cz-links", children: [_jsxs("div", { class: "cz-name", children: [_jsx(Art, { art: c.art }), " ", _jsx("b", { class: laenge(c.name), title: c.name, children: c.name })] }), _jsxs("div", { class: "meta", children: [c.symbol, " \u00B7 ", c.stand ? ZUSTAND[c.stand.zustand] : "neu", " \u00B7 seit ", datum(c.veroeffentlicht_at, false), neu && _jsx("span", { class: "neu-text", children: " \u00B7 neue Antwort" })] })] }), _jsxs("div", { class: "cz-zahl", children: [h.text && _jsx("span", { class: `cz-wert${h.ton ? " zahl-" + h.ton : ""}`, children: h.text }), _jsx("span", { class: "meta", children: h.etikett }), h.urteil && _jsx("span", { class: `cz-urteil ${h.urteil}`, children: h.urteil === "richtig" ? "liegt richtig" : "liegt falsch" })] })] }), !ohneLeiter && _jsx(Kursleiter, { c: c, klein: true })] }));
}
const PUNKT = { eingetreten: "eingetreten", nicht_eingetreten: "verfehlt", teilweise: "teilweise", faellig: "faellig" };
export function fahrplanStand(c) {
    return c.stand?.fahrplan?.length ? c.stand.fahrplan : c.fahrplan.map((f, i) => ({ punkt: i, ereignis: f.ereignis, erwartet_bis: f.erwartet_bis, urteil: "offen", begruendung: null }));
}
export function Zeitleiste({ c, ausgabeName }) {
    const s = c.stand;
    const p = [{ d: c.veroeffentlicht_at.slice(0, 10), klasse: "erreicht", titel: _jsxs(_Fragment, { children: ["Ver\u00F6ffentlicht in ", ausgabeName] }) }];
    if (s?.einstieg)
        p.push({ d: s.einstieg.datum, klasse: "erreicht", titel: _jsxs(_Fragment, { children: ["Ausgef\u00FChrt zu ", _jsx("b", { children: kurs(s.einstieg.kurs, c.waehrung) }), s.einstieg.art === "grenze" ? " (zur Grenze)" : " (zur Eröffnung)"] }) });
    else if (c.ausfuehrung.typ !== "markt" && c.ausfuehrung.gueltig_bis && s?.zustand === "order_offen")
        p.push({ d: c.ausfuehrung.gueltig_bis, klasse: "", titel: _jsx(_Fragment, { children: "Order g\u00FCltig bis hier" }), marke: "offen" });
    for (const f of fahrplanStand(c)) {
        p.push({ d: f.erwartet_bis, klasse: PUNKT[f.urteil] || "", titel: _jsx("b", { children: f.ereignis }), marke: URTEIL[f.urteil] || f.urteil,
            text: [c.fahrplan[f.punkt]?.pruefung ? `Erkennbar an: ${c.fahrplan[f.punkt].pruefung}` : "", f.begruendung || ""].filter(Boolean).join(". ") || null });
    }
    if (c.outperformance_ab)
        p.push({ d: c.outperformance_ab, klasse: "", titel: _jsx(_Fragment, { children: "Ab hier besser als die Welt erwartet" }) });
    if (s?.ausstieg)
        p.push({ d: s.ausstieg.datum, klasse: "erreicht", titel: _jsxs(_Fragment, { children: ["Ausstieg zu ", _jsx("b", { children: kurs(s.ausstieg.kurs, c.waehrung) })] }) });
    else
        p.push({ d: s?.horizont_bis || c.horizont_bis, klasse: "", titel: _jsx(_Fragment, { children: "Horizont" }) });
    p.sort((a, b) => a.d.localeCompare(b.d));
    return (_jsx("ol", { class: "zeitleiste", children: p.map((x, i) => (_jsxs("li", { children: [_jsx("span", { class: "zl-datum", children: datum(x.d) }), _jsx("span", { class: `zl-punkt ${x.klasse}`, "aria-hidden": "true" }), _jsxs("div", { class: "zl-text", children: [_jsxs("div", { class: "zeile", children: [_jsx("span", { children: x.titel }), x.marke && _jsx("span", { class: "marke", children: x.marke })] }), x.text && _jsx("div", { class: "meta", children: x.text })] })] }, i))) }));
}
export function NaechsterPunkt({ c }) {
    const s = c.stand;
    if (s?.zustand === "order_offen" && c.ausfuehrung.typ === "limit")
        return _jsxs("p", { class: "naechster", children: ["Limit ", _jsx("b", { children: kurs(c.ausfuehrung.limit, c.waehrung) }), " g\u00FCltig bis ", datum(c.ausfuehrung.gueltig_bis)] });
    if (s?.ausstieg)
        return null;
    const f = fahrplanStand(c).find((x) => x.urteil === "offen" || x.urteil === "faellig");
    return f ? _jsxs("p", { class: "naechster", children: ["N\u00E4chster Pr\u00FCfpunkt ", datum(f.erwartet_bis), ": ", _jsx("b", { children: f.ereignis })] }) : null;
}
