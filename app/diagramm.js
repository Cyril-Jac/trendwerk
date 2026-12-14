import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { datum, kurs, pct } from "./format.js";
const L = 50, O = 14, U = 34;
export function useBreite(abh) {
    const ref = useRef(null);
    const [B, setB] = useState(640);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === "undefined")
            return;
        const ro = new ResizeObserver(([e]) => setB(Math.max(280, Math.round(e.contentRect.width))));
        ro.observe(el);
        return () => ro.disconnect();
    }, [abh]);
    return [ref, B];
}
function ab(tage, z, kauf) {
    if (z === "alle" || !tage.length)
        return tage[0] || "";
    if (z === "kauf" && kauf) {
        const k = new Date(kauf + "T12:00:00Z");
        k.setUTCDate(k.getUTCDate() - 14);
        return k.toISOString().slice(0, 10);
    }
    const d = new Date(tage[tage.length - 1] + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - (z === "1M" ? 31 : z === "3M" ? 92 : 365));
    return d.toISOString().slice(0, 10);
}
function spanne(tage) { return tage.length > 1 ? (Date.parse(tage[tage.length - 1]) - Date.parse(tage[0])) / 864e5 : 0; }
const ZR_TEXT = { "1M": "1M", "3M": "3M", "1J": "1J", kauf: "Seit Kauf", alle: "Alles" };
function ZeitraumWahl({ tage, wert, setzen, kauf }) {
    const s = spanne(tage);
    const seitKauf = kauf && tage.length ? spanne([kauf, tage[tage.length - 1]]) : 0;
    const opt = [["1M", 40], ["3M", 100], ["1J", 400]].filter(([, min]) => s > min);
    const mitKauf = !!kauf && kauf > tage[0] && seitKauf > 45 && s - seitKauf > 60;
    const alle = [...opt.map(([z]) => z), ...(mitKauf ? ["kauf"] : []), "alle"];
    if (alle.length < 2)
        return null;
    return (_jsx("span", { class: "zeitraum", role: "group", "aria-label": "Zeitraum", children: alle.map((z) => _jsx("button", { type: "button", "aria-pressed": z === wert ? "true" : "false", onClick: () => setzen(z), children: ZR_TEXT[z] }, z)) }));
}
export function schoeneSchritte(lo, hi, n = 4) {
    const roh = (hi - lo) / n;
    const mag = Math.pow(10, Math.floor(Math.log10(roh)));
    const s = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= roh) || roh;
    const aus = [];
    for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s)
        aus.push(Math.round(v / s) * s);
    return aus;
}
export function entzerren(ys, abstand) {
    const idx = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
    for (let k = 1; k < idx.length; k++)
        if (idx[k].y - idx[k - 1].y < abstand)
            idx[k].y = idx[k - 1].y + abstand;
    const aus = new Array(ys.length);
    for (const z of idx)
        aus[z.i] = z.y;
    return aus;
}
function useZeiger(n, x0, breite, B) {
    const [z, setZ] = useState(null);
    const ref = useRef(null);
    const bewegen = (e) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r)
            return;
        const px = ((e.clientX - r.left) / r.width) * B;
        setZ(Math.max(0, Math.min(n - 1, Math.round(((px - x0) / breite) * (n - 1)))));
    };
    const taste = (e) => {
        if (e.key === "ArrowLeft") {
            e.preventDefault();
            setZ((v) => Math.max(0, (v ?? n - 1) - 1));
        }
        if (e.key === "ArrowRight") {
            e.preventDefault();
            setZ((v) => Math.min(n - 1, (v ?? 0) + 1));
        }
    };
    const props = {
        ref, tabIndex: 0, onPointerMove: bewegen, onPointerDown: bewegen,
        onPointerLeave: () => setZ(null), onKeyDown: taste, onFocus: () => setZ(n - 1), onBlur: () => setZ(null),
    };
    return { z, props };
}
function Marken({ marken, x, tage, O: oben, H }) {
    return _jsx("g", { class: "marken", "aria-hidden": "true", children: marken.map((m, i) => {
            const d = m.d.slice(0, 10) < tage[0] ? null : tage.find((t) => t >= m.d.slice(0, 10));
            if (!d)
                return null;
            const px = x(d), y = H - U + 6;
            return _jsxs("g", { class: `marke-${m.art || "haltung"}`, children: [_jsx("line", { x1: px, x2: px, y1: oben, y2: H - U }), _jsx("path", { d: `M${px - 5},${y + 8}L${px},${y}L${px + 5},${y + 8}Z` })] }, i);
        }) });
}
function markenAm(marken, tage, i) {
    if (!marken)
        return [];
    return marken.filter((m) => m.d.slice(0, 10) >= tage[0] && tage.find((t) => t >= m.d.slice(0, 10)) === tage[i]);
}
function Kopf({ titel, tabelle, setTabelle, kinder }) {
    return (_jsxs("div", { class: "zeile diagramm-kopf", children: [_jsx("figcaption", { class: "meta", children: titel }), _jsxs("span", { class: "diagramm-steuer", children: [kinder, _jsx("button", { type: "button", class: "knopf leise klein", onClick: () => setTabelle(!tabelle), "aria-pressed": tabelle ? "true" : "false", children: tabelle ? "Diagramm" : "Tabelle" })] })] }));
}
function Tip({ x, B, children }) {
    return _jsx("div", { class: "tip", style: `left:${Math.min(B - 176, Math.max(0, x + (x > B / 2 ? -176 : 14)))}px;top:8px`, "aria-live": "polite", children: children });
}
export function Diagramm({ titel, reihen, beschreibung, flaeche, flaecheText, marken }) {
    const [tabelle, setTabelle] = useState(false);
    const [zr, setZr] = useState("alle");
    const [huelle, B] = useBreite(tabelle);
    const id = useId();
    const alleTage = useMemo(() => [...new Set(reihen.flatMap((x) => x.punkte.map((p) => p.d)))].sort(), [reihen]);
    const start = ab(alleTage, zr);
    const r = reihen.map((s) => {
        const p = s.punkte.filter((q) => q.d >= start);
        const v0 = p[0]?.v ?? 0;
        return { name: s.name, punkte: p.map((q) => ({ d: q.d, v: (1 + q.v) / (1 + v0) - 1 })) };
    }).filter((x) => x.punkte.length > 1).slice(0, 3);
    const tage = alleTage.filter((d) => d >= start);
    const schmal = B < 480;
    const R = schmal ? 12 : 116;
    const H = Math.round(Math.min(300, Math.max(220, B * 0.58)));
    const { z, props } = useZeiger(tage.length, L, B - L - R, B);
    if (!r.length || tage.length < 2)
        return _jsx("p", { class: "meta", children: "F\u00FCr ein Diagramm fehlen noch Kurse (mindestens zwei Handelstage)." });
    const werte = r.flatMap((x) => x.punkte.map((p) => p.v));
    let lo = Math.min(0, ...werte), hi = Math.max(0, ...werte);
    const rand = (hi - lo) * 0.08 || 0.01;
    lo -= rand;
    hi += rand;
    const x = (d) => L + (tage.indexOf(d) / (tage.length - 1)) * (B - L - R);
    const y = (v) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
    const linie = (p) => p.map((q, i) => `${i ? "L" : "M"}${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("");
    const endY = entzerren(r.map((s) => y(s.punkte[s.punkte.length - 1].v)), 15);
    const wertAm = (s, d) => { let w = null; for (const p of s.punkte) {
        if (p.d <= d)
            w = p.v;
    } return w; };
    const zd = z != null ? tage[z] : null;
    const [fi, fj] = flaeche || [-1, -1];
    const a = r.find((s) => s.name === reihen[fi]?.name), b = r.find((s) => s.name === reihen[fj]?.name);
    const bPunkte = b ? b.punkte.map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join(" L") : "";
    const x0 = b ? x(b.punkte[0].d) : 0, x1 = b ? x(b.punkte[b.punkte.length - 1].d) : 0;
    const letzte = r[0].punkte[r[0].punkte.length - 1];
    return (_jsxs("figure", { class: "diagramm", children: [_jsx(Kopf, { titel: titel, tabelle: tabelle, setTabelle: setTabelle, kinder: _jsx(ZeitraumWahl, { tage: alleTage, wert: zr, setzen: setZr }) }), _jsxs("ul", { class: "legende", children: [r.map((s, i) => _jsxs("li", { children: [_jsx("svg", { viewBox: "0 0 22 8", "aria-hidden": "true", children: _jsx("line", { class: `linie s${i + 1}`, x1: "1", y1: "4", x2: "21", y2: "4" }) }), s.name, " ", _jsx("strong", { children: pct(s.punkte[s.punkte.length - 1].v) })] }, s.name)), a && b && _jsxs("li", { children: [_jsx("span", { class: "legende-flaeche", "aria-hidden": "true" }), flaecheText || `Vorsprung gegen ${b.name.split(" ")[0]}`] })] }), tabelle ? (_jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { children: [_jsx("caption", { children: beschreibung || titel }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Datum" }), r.map((s) => _jsx("th", { class: "n", children: s.name }, s.name))] }) }), _jsx("tbody", { children: tage.slice().reverse().slice(0, 90).map((d) => _jsxs("tr", { children: [_jsx("td", { children: datum(d) }), r.map((s) => _jsx("td", { class: "n", children: pct(wertAm(s, d)) }, s.name))] }, d)) })] }) })) : (_jsxs("div", { class: "diagramm-flaeche", ref: huelle, children: [_jsxs("svg", { ...props, viewBox: `0 0 ${B} ${H}`, role: "img", "aria-label": `${titel}. ${beschreibung || ""} Mit den Pfeiltasten durch die Tage gehen.`, children: [a && b && _jsxs("defs", { children: [_jsx("clipPath", { id: `${id}o`, children: _jsx("path", { d: `M${x0},${O}L${bPunkte}L${x1},${O}Z` }) }), _jsx("clipPath", { id: `${id}u`, children: _jsx("path", { d: `M${x0},${H - U}L${bPunkte}L${x1},${H - U}Z` }) })] }), _jsx("g", { class: "gitter", children: schoeneSchritte(lo, hi).map((v) => _jsxs("g", { children: [_jsx("line", { x1: L, x2: B - R, y1: y(v), y2: y(v), class: v === 0 ? "null" : "" }), _jsx("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", children: pct(v) })] }, v)) }), _jsxs("g", { class: "achse", children: [_jsx("text", { x: L, y: H - 4, children: datum(tage[0]) }), _jsx("text", { x: B - R, y: H - 4, "text-anchor": "end", children: datum(tage[tage.length - 1]) })] }), a && b && _jsxs("g", { class: "vorsprung", children: [_jsx("path", { class: "plus", "clip-path": `url(#${id}o)`, d: `${linie(a.punkte)}L${b.punkte.slice().reverse().map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("L")}Z` }), _jsx("path", { class: "minus", "clip-path": `url(#${id}u)`, d: `${linie(a.punkte)}L${b.punkte.slice().reverse().map((q) => `${x(q.d).toFixed(1)},${y(q.v).toFixed(1)}`).join("L")}Z` })] }), marken && _jsx(Marken, { marken: marken, x: x, tage: tage, O: O, H: H }), r.map((s, i) => _jsx("path", { class: `linie s${i + 1}`, d: linie(s.punkte), pathLength: i === 0 ? 1 : undefined }, s.name)).reverse(), _jsx("circle", { class: "endpunkt", cx: x(letzte.d), cy: y(letzte.v), r: "4" }), !schmal && r.map((s, i) => (_jsxs("text", { class: "etikett", x: B - R + 10, y: endY[i] + 4, children: [s.name.length > 13 ? s.name.slice(0, 12) + "…" : s.name, " ", pct(s.punkte[s.punkte.length - 1].v)] }, s.name))), zd && _jsx("line", { class: "fadenkreuz", x1: x(zd), x2: x(zd), y1: O, y2: H - U }), zd && r.map((s, i) => { const w = wertAm(s, zd); return w == null ? null : _jsx("circle", { class: "punkt", cx: x(zd), cy: y(w), r: "4.5", fill: `var(--serie-${i + 1})` }, s.name); })] }), zd && _jsxs(Tip, { x: x(zd), B: B, children: [_jsx("div", { class: "meta", children: datum(zd) }), r.map((s) => _jsxs("div", { children: [_jsx("strong", { children: pct(wertAm(s, zd)) }), " ", s.name] }, s.name)), a && b && (() => { const u = wertAm(a, zd), v = wertAm(b, zd); return u != null && v != null ? _jsxs("div", { class: "meta", children: ["Vorsprung ", pct(u - v)] }) : null; })(), markenAm(marken, tage, z).map((m, i) => _jsx("div", { class: "tip-marke", children: m.text }, i))] })] }))] }));
}
export function Kurschart({ titel, zeilen, stufen, marken, waehrung, kauf }) {
    const [tabelle, setTabelle] = useState(false);
    const alleTage = zeilen.map((k) => k.datum);
    const [zr, setZr] = useState(() => (kauf && alleTage.length && kauf > alleTage[0] && spanne([alleTage[0], kauf]) > 60 ? "kauf" : "alle"));
    const [huelle, B] = useBreite(tabelle);
    const start = ab(alleTage, zr, kauf);
    const k = zeilen.filter((q) => q.datum >= start);
    const tage = k.map((q) => q.datum);
    const schmal = B < 480;
    const R = schmal ? 12 : 96;
    const H = Math.round(Math.min(320, Math.max(240, B * 0.62)));
    const breite = B - L - R;
    const { z, props } = useZeiger(k.length, L + breite / Math.max(1, k.length) / 2, breite - breite / Math.max(1, k.length), B);
    if (k.length < 2)
        return _jsx("p", { class: "meta", children: "F\u00FCr einen Kurschart fehlen noch Kurse (mindestens zwei Handelstage)." });
    const vals = [...k.flatMap((q) => [q.hoch ?? q.schluss, q.tief ?? q.schluss]), ...stufen.map((s) => s.wert)];
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const rand = (hi - lo) * 0.06 || hi * 0.01;
    lo -= rand;
    hi += rand;
    const schritt = breite / k.length;
    const xi = (i) => L + (i + 0.5) * schritt;
    const x = (d) => xi(Math.max(0, tage.indexOf(d)));
    const y = (v) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
    const kb = Math.max(1.5, Math.min(9, schritt * 0.62));
    const dicht = schritt < 5;
    const sy = entzerren(stufen.map((s) => y(s.wert)), 15);
    const q = z != null ? k[z] : null;
    const vorher = (i) => (i ? k[i - 1].schluss : k[i].eroeffnung ?? k[i].schluss);
    return (_jsxs("figure", { class: "diagramm", children: [_jsx(Kopf, { titel: titel, tabelle: tabelle, setTabelle: setTabelle, kinder: _jsx(ZeitraumWahl, { tage: alleTage, wert: zr, setzen: setZr, kauf: kauf }) }), _jsx("ul", { class: "legende", children: stufen.map((s) => _jsxs("li", { children: [_jsx("svg", { viewBox: "0 0 22 8", "aria-hidden": "true", children: _jsx("line", { class: `stufe-${s.art}`, x1: "1", y1: "4", x2: "21", y2: "4" }) }), s.name, " ", _jsx("strong", { children: kurs(s.wert) })] }, s.art)) }), tabelle ? (_jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { children: [_jsxs("caption", { children: [titel, ": Tageskurse in ", waehrung || "Originalwährung"] }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Datum" }), _jsx("th", { class: "n", children: "Er\u00F6ffnung" }), _jsx("th", { class: "n", children: "Hoch" }), _jsx("th", { class: "n", children: "Tief" }), _jsx("th", { class: "n", children: "Schluss" })] }) }), _jsx("tbody", { children: k.slice().reverse().slice(0, 90).map((r) => _jsxs("tr", { children: [_jsx("td", { children: datum(r.datum) }), _jsx("td", { class: "n", children: kurs(r.eroeffnung) }), _jsx("td", { class: "n", children: kurs(r.hoch) }), _jsx("td", { class: "n", children: kurs(r.tief) }), _jsx("td", { class: "n", children: kurs(r.schluss) })] }, r.datum)) })] }) })) : (_jsxs("div", { class: "diagramm-flaeche", ref: huelle, children: [_jsxs("svg", { ...props, viewBox: `0 0 ${B} ${H}`, role: "img", "aria-label": `${titel}: Tageskerzen in ${waehrung || "Originalwährung"} mit ${stufen.map((s) => `${s.name} ${kurs(s.wert)}`).join(", ")}. Mit den Pfeiltasten durch die Tage gehen.`, children: [_jsx("g", { class: "gitter", children: schoeneSchritte(lo, hi, 5).map((v) => _jsxs("g", { children: [_jsx("line", { x1: L, x2: B - R, y1: y(v), y2: y(v) }), _jsx("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", children: kurs(v) })] }, v)) }), _jsxs("g", { class: "achse", children: [_jsx("text", { x: L, y: H - 4, children: datum(tage[0]) }), _jsx("text", { x: B - R, y: H - 4, "text-anchor": "end", children: datum(tage[tage.length - 1]) })] }), marken && _jsx(Marken, { marken: marken, x: x, tage: tage, O: O, H: H }), dicht ? _jsxs("g", { class: "spanne", children: [_jsx("path", { d: `M${k.map((r, i) => `${xi(i).toFixed(1)},${y(r.hoch ?? r.schluss).toFixed(1)}`).join("L")}L${k.map((r, i) => `${xi(i).toFixed(1)},${y(r.tief ?? r.schluss).toFixed(1)}`).reverse().join("L")}Z` }), _jsx("path", { class: "schluss", d: k.map((r, i) => `${i ? "L" : "M"}${xi(i).toFixed(1)},${y(r.schluss).toFixed(1)}`).join(""), pathLength: 1 })] }) : _jsx("g", { class: "kerzen", children: k.map((r, i) => {
                                    const auf = r.eroeffnung ?? vorher(i), zu = r.schluss, hoch = r.hoch ?? Math.max(auf, zu), tief = r.tief ?? Math.min(auf, zu);
                                    const steigt = zu >= auf, cx = xi(i);
                                    return _jsxs("g", { class: steigt ? "hoch" : "tief", children: [_jsx("line", { x1: cx, x2: cx, y1: y(hoch), y2: y(tief) }), _jsx("rect", { x: cx - kb / 2, width: kb, y: y(Math.max(auf, zu)), height: Math.max(1, Math.abs(y(auf) - y(zu))) })] }, r.datum);
                                }) }), stufen.map((s, i) => _jsxs("g", { class: `stufe-${s.art}`, children: [_jsx("line", { x1: L, x2: B - R, y1: y(s.wert), y2: y(s.wert) }), !schmal && _jsxs("text", { x: B - R + 8, y: sy[i] + 4, children: [s.name, " ", kurs(s.wert)] })] }, s.art)), q && _jsx("line", { class: "fadenkreuz", x1: xi(z), x2: xi(z), y1: O, y2: H - U })] }), q && _jsxs(Tip, { x: xi(z), B: B, children: [_jsx("div", { class: "meta", children: datum(q.datum) }), _jsxs("div", { children: [_jsx("strong", { children: kurs(q.schluss, waehrung) }), " Schluss"] }), _jsxs("div", { class: "meta", children: ["Hoch ", kurs(q.hoch), " \u00B7 Tief ", kurs(q.tief)] }), markenAm(marken, tage, z).map((m, i) => _jsx("div", { class: "tip-marke", children: m.text }, i))] })] }))] }));
}
