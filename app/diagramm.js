import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
// Liniendiagramm für Renditen seit einem Startpunkt (eine Achse, Index in Prozent). Bis drei Reihen:
// Farbe + Strichart + Beschriftung am Ende + Legende, Fadenkreuz mit Werten aller Reihen, Tabelle als Alternative.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { datum, pct } from "./format.js";
const L = 46, O = 14, U = 28;
export function Diagramm({ titel, reihen, beschreibung }) {
    const [tabelle, setTabelle] = useState(false);
    const [zeiger, setZeiger] = useState(null);
    const ref = useRef(null);
    const huelle = useRef(null);
    const [B, setB] = useState(640);
    useEffect(() => {
        const el = huelle.current;
        if (!el || typeof ResizeObserver === "undefined")
            return;
        const ro = new ResizeObserver(([e]) => setB(Math.max(280, Math.round(e.contentRect.width))));
        ro.observe(el);
        return () => ro.disconnect();
    }, [tabelle]);
    const schmal = B < 480;
    const R = schmal ? 10 : 112;
    const H = Math.round(Math.min(300, Math.max(210, B * 0.58)));
    const r = reihen.filter((x) => x.punkte.length > 1).slice(0, 3);
    const tage = useMemo(() => [...new Set(r.flatMap((x) => x.punkte.map((p) => p.d)))].sort(), [reihen]);
    if (!r.length || tage.length < 2)
        return _jsx("p", { class: "meta", children: "F\u00FCr ein Diagramm fehlen noch Kurse (mindestens zwei Handelstage)." });
    const werte = r.flatMap((x) => x.punkte.map((p) => p.v));
    let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
    const rand = (hi - lo) * 0.08 || 0.01;
    lo -= rand;
    hi += rand;
    const x = (d) => L + (tage.indexOf(d) / (tage.length - 1)) * (B - L - R);
    const y = (v) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
    const schritt = schoeneSchritte(lo, hi);
    const pfad = (p) => p.map((q, i) => `${i ? "L" : "M"}${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
    const endY = r.map((s) => y(s.punkte[s.punkte.length - 1].v));
    const etikettY = entzerren(endY, 14);
    const wertAm = (s, d) => { let w = null; for (const p of s.punkte) {
        if (p.d <= d)
            w = p.v;
    } return w; };
    const bewegen = (e) => {
        const svg = ref.current;
        if (!svg)
            return;
        const rect = svg.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * B;
        const i = Math.round(((px - L) / (B - L - R)) * (tage.length - 1));
        setZeiger(Math.max(0, Math.min(tage.length - 1, i)));
    };
    const taste = (e) => {
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            setZeiger((z) => Math.max(0, (z ?? tage.length - 1) - 1));
        }
        if (e.key === "ArrowRight") {
            e.preventDefault();
            setZeiger((z) => Math.min(tage.length - 1, (z ?? 0) + 1));
        }
    };
    const zd = zeiger != null ? tage[zeiger] : null;
    return (_jsxs("figure", { class: "diagramm", children: [_jsxs("div", { class: "zeile", style: "margin-bottom:6px", children: [_jsx("figcaption", { class: "meta", children: titel }), _jsx("button", { type: "button", class: "knopf leise", style: "min-height:32px;padding:0 12px;font-size:var(--t-meta)", onClick: () => setTabelle(!tabelle), "aria-pressed": tabelle ? "true" : "false", children: tabelle ? "Diagramm" : "Tabelle" })] }), r.length > 1 && (_jsx("ul", { class: "legende", children: r.map((s, i) => _jsxs("li", { children: [_jsx("svg", { viewBox: "0 0 22 8", "aria-hidden": "true", children: _jsx("line", { class: `linie s${i + 1}`, x1: "1", y1: "4", x2: "21", y2: "4" }) }), s.name, " ", _jsx("strong", { style: "color:var(--tinte);font-weight:500", children: pct(s.punkte[s.punkte.length - 1].v) })] }, s.name)) })), tabelle ? (_jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { children: [_jsx("caption", { children: beschreibung || titel }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Datum" }), r.map((s) => _jsx("th", { class: "n", children: s.name }, s.name))] }) }), _jsx("tbody", { children: tage.slice().reverse().slice(0, 60).map((d) => _jsxs("tr", { children: [_jsx("td", { children: datum(d) }), r.map((s) => _jsx("td", { class: "n", children: pct(wertAm(s, d)) }, s.name))] }, d)) })] }) })) : (_jsxs("div", { style: "position:relative", ref: huelle, children: [_jsxs("svg", { ref: ref, viewBox: `0 0 ${B} ${H}`, role: "img", "aria-label": `${titel}. ${beschreibung || ""} Mit den Pfeiltasten durch die Tage gehen.`, tabIndex: 0, onPointerMove: bewegen, onPointerLeave: () => setZeiger(null), onKeyDown: taste, onFocus: () => setZeiger(tage.length - 1), onBlur: () => setZeiger(null), children: [_jsx("g", { class: "gitter", children: schritt.map((v) => _jsxs("g", { children: [_jsx("line", { x1: L, x2: B - R, y1: y(v), y2: y(v), class: v === 0 ? "null" : "" }), _jsx("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", children: pct(v) })] }, v)) }), _jsxs("g", { class: "achse", children: [_jsx("text", { x: L, y: H - 8, children: datum(tage[0]) }), _jsx("text", { x: B - R, y: H - 8, "text-anchor": "end", children: datum(tage[tage.length - 1]) })] }), r.map((s, i) => _jsx("path", { class: `linie s${i + 1}`, d: pfad(s.punkte) }, s.name)), !schmal && r.map((s, i) => (_jsxs("text", { class: "etikett", x: B - R + 8, y: etikettY[i] + 4, children: [s.name.length > 14 ? s.name.slice(0, 13) + "…" : s.name, " ", pct(s.punkte[s.punkte.length - 1].v)] }, s.name))), zd && _jsx("line", { class: "fadenkreuz", x1: x(zd), x2: x(zd), y1: O, y2: H - U }), zd && r.map((s, i) => { const w = wertAm(s, zd); return w == null ? null : _jsx("circle", { class: "punkt", cx: x(zd), cy: y(w), r: "4.5", fill: `var(--serie-${i + 1})` }, s.name); })] }), zd && (_jsxs("div", { class: "tip", style: `left:${Math.min(B - 170, Math.max(0, x(zd) + (x(zd) > B / 2 ? -170 : 12)))}px;top:8px`, "aria-live": "polite", children: [_jsx("div", { class: "meta", children: datum(zd) }), r.map((s) => _jsxs("div", { children: [_jsx("strong", { children: pct(wertAm(s, zd)) }), " ", s.name] }, s.name))] }))] }))] }));
}
function schoeneSchritte(lo, hi) {
    const roh = (hi - lo) / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(roh)));
    const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= roh) || roh;
    const aus = [];
    for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s)
        aus.push(Math.round(v / s) * s);
    return aus;
}
function entzerren(ys, abstand) {
    const idx = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < idx.length; k++)
        if (idx[k].y - idx[k - 1].y < abstand)
            idx[k].y = idx[k - 1].y + abstand;
    const aus = new Array(ys.length);
    for (const z of idx)
        aus[z.i] = z.y;
    return aus;
}
