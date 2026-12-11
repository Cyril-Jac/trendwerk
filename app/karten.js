import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "preact/jsx-runtime";
import { useState } from "preact/hooks";
import { datum, kurzName, pct } from "./format.js";
import { entzerren, schoeneSchritte, useBreite } from "./diagramm.js";
function quadrate(teile, x, y, w, h) {
    const summe = teile.reduce((s, q) => s + q.a, 0) || 1;
    let rest = teile.map((q) => ({ a: (q.a / summe) * w * h, t: q.t }));
    const aus = [];
    const schlecht = (r, k) => {
        const s = r.reduce((n, q) => n + q.a, 0), max = Math.max(...r.map((q) => q.a)), min = Math.min(...r.map((q) => q.a));
        return Math.max((k * k * max) / (s * s), (s * s) / (k * k * min));
    };
    while (rest.length) {
        const k = Math.min(w, h);
        let n = 1;
        while (n < rest.length && schlecht(rest.slice(0, n + 1), k) <= schlecht(rest.slice(0, n), k))
            n++;
        const reihe = rest.slice(0, n), s = reihe.reduce((m, q) => m + q.a, 0);
        if (w >= h) {
            const b = s / h;
            let yy = y;
            for (const q of reihe) {
                aus.push({ x, y: yy, w: b, h: q.a / b, t: q.t });
                yy += q.a / b;
            }
            x += b;
            w -= b;
        }
        else {
            const b = s / w;
            let xx = x;
            for (const q of reihe) {
                aus.push({ x: xx, y, w: q.a / b, h: b, t: q.t });
                xx += q.a / b;
            }
            y += b;
            h -= b;
        }
        rest = rest.slice(n);
    }
    return aus;
}
export function DepotKarte({ positionen, oeffnen }) {
    const [huelle, B] = useBreite(null);
    const H = Math.round(Math.min(340, Math.max(220, B * 0.55)));
    const teile = positionen.filter((p) => Math.abs(p.engagement_chf) > 0).map((p) => ({ a: Math.abs(p.engagement_chf), t: p })).sort((a, b) => b.a - a.a);
    const kacheln = quadrate(teile, 0, 0, B, H);
    const gv = (p) => p.gv_pct != null ? p.gv_pct / 100 : p.einstand_chf ? p.gv_chf / Math.abs(p.einstand_chf) : p.engagement_chf ? p.gv_chf / Math.abs(p.engagement_chf) : 0;
    return (_jsx("div", { class: "depotkarte", ref: huelle, style: `height:${H}px`, children: kacheln.map(({ x, y, w, h, t: p }) => {
            const g = gv(p), st = Math.min(1, Math.abs(g) / 0.25);
            const farbe = Math.abs(g) < 0.0005 ? "var(--flaeche-2)" : `color-mix(in srgb, var(${g > 0 ? "--gewinn" : "--verlust"}) ${Math.round(10 + 30 * st)}%, var(--flaeche))`;
            const stufe = w < 76 || h < 46 ? 0 : h < 80 ? 1 : 2;
            return (_jsxs("button", { type: "button", class: `kachel${h > 130 ? " hoch" : ""}`, onClick: () => oeffnen(p), title: `${p.name}: ${pct(p.gewicht)} des Depots, ${pct(g)}`, "aria-label": `${p.name}, Gewicht ${pct(p.gewicht, false)}, Gewinn oder Verlust ${pct(g)}`, style: `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${Math.max(0, w - 2).toFixed(1)}px;height:${Math.max(0, h - 2).toFixed(1)}px;background:${farbe}`, children: [stufe > 0 && _jsxs(_Fragment, { children: [_jsx("span", { class: "kachel-name", children: kurzName(p.name) }), _jsx("span", { class: "kachel-zahl", children: pct(g) })] }), stufe > 1 && _jsxs("span", { class: "kachel-gewicht", children: [pct(p.gewicht, false), " des Depots"] })] }, p.saxo));
        }) }));
}
export function Streuung({ punkte, mittel }) {
    const [huelle, B] = useBreite(null);
    const [aktiv, setAktiv] = useState(null);
    if (punkte.length < 2)
        return null;
    const L = 60, R = B < 480 ? 12 : 92, O = 12, U = 30, H = Math.round(Math.min(300, Math.max(220, B * 0.5)));
    const t = punkte.map((p) => Date.parse(p.d.slice(0, 10)));
    const a0 = Math.min(...t), a1 = Math.max(...t, a0 + 864e5), pad = (a1 - a0) * 0.05;
    const t0 = a0 - pad, t1 = a1 + pad;
    const ys = [0, ...punkte.map((p) => p.v), ...[mittel.autor, mittel.du].filter((v) => v != null)];
    let lo = Math.min(...ys), hi = Math.max(...ys);
    const rand = (hi - lo) * 0.1 || 0.02;
    lo -= rand;
    hi += rand;
    const x = (d) => L + ((Date.parse(d.slice(0, 10)) - t0) / (t1 - t0)) * (B - L - R);
    const y = (v) => O + (1 - (v - lo) / (hi - lo)) * (H - O - U);
    const naechster = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * B, py = ((e.clientY - r.top) / r.height) * H;
        let best = 0, bd = Infinity;
        punkte.forEach((p, i) => { const dd = (x(p.d) - px) ** 2 + (y(p.v) - py) ** 2; if (dd < bd) {
            bd = dd;
            best = i;
        } });
        setAktiv(best);
    };
    const taste = (e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
            e.preventDefault();
            setAktiv((a) => ((a ?? -1) + 1) % punkte.length);
        }
        if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
            e.preventDefault();
            setAktiv((a) => ((a ?? punkte.length) - 1 + punkte.length) % punkte.length);
        }
    };
    const p = aktiv != null ? punkte[aktiv] : null;
    const ty = entzerren([mittel.autor ?? 0, mittel.du ?? 0].map(y), 15);
    const mlinie = (v, wer) => v == null ? null : _jsxs("g", { class: `mittel ${wer}`, children: [_jsx("line", { x1: L, x2: B - R, y1: y(v), y2: y(v) }), B >= 480 && _jsxs("text", { x: B - R + 8, y: ty[wer === "autor" ? 0 : 1] + 4, children: ["\u00D8 ", wer === "autor" ? "Autor" : "Du", " ", pct(v)] })] });
    return (_jsxs("figure", { class: "diagramm streuung", children: [_jsxs("ul", { class: "legende", children: [_jsxs("li", { children: [_jsx("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", children: _jsx("circle", { class: "pkt-autor", cx: "6", cy: "6", r: "4.5" }) }), "Calls des Autors"] }), _jsxs("li", { children: [_jsx("svg", { viewBox: "0 0 12 12", "aria-hidden": "true", children: _jsx("rect", { class: "pkt-du", x: "2", y: "2", width: "8", height: "8" }) }), "Deine K\u00E4ufe"] }), _jsx("li", { children: "gestrichelt: Mittelwerte" })] }), _jsxs("div", { class: "diagramm-flaeche", ref: huelle, children: [_jsxs("svg", { viewBox: `0 0 ${B} ${H}`, role: "img", tabIndex: 0, "aria-label": `Jede Idee einzeln: ${punkte.length} Punkte, Vorsprung gegen die Welt. Mittel Autor ${pct(mittel.autor)}, du ${pct(mittel.du)}. Mit den Pfeiltasten von Punkt zu Punkt.`, onPointerDown: naechster, onPointerMove: naechster, onPointerLeave: () => setAktiv(null), onKeyDown: taste, onBlur: () => setAktiv(null), children: [_jsx("g", { class: "gitter", children: schoeneSchritte(lo, hi).map((v) => _jsxs("g", { children: [_jsx("line", { x1: L, x2: B - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? "null" : "" }), _jsx("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end", children: pct(v) })] }, v)) }), _jsxs("g", { class: "achse", children: [_jsx("text", { x: x(new Date(a0).toISOString()), y: H - 4, children: datum(new Date(a0).toISOString()) }), _jsx("text", { x: x(new Date(a1).toISOString()), y: H - 4, "text-anchor": "end", children: datum(new Date(a1).toISOString()) })] }), mlinie(mittel.autor, "autor"), mlinie(mittel.du, "du"), punkte.map((q, i) => q.wer === "autor"
                                ? _jsx("circle", { class: `pkt-autor${i === aktiv ? " an" : ""}`, cx: x(q.d), cy: y(q.v), r: i === aktiv ? 8 : 6 }, i)
                                : _jsx("rect", { class: `pkt-du${i === aktiv ? " an" : ""}`, x: x(q.d) - (i === aktiv ? 7 : 5.5), y: y(q.v) - (i === aktiv ? 7 : 5.5), width: i === aktiv ? 14 : 11, height: i === aktiv ? 14 : 11 }, i))] }), p && _jsxs("div", { class: "tip", style: `left:${Math.min(B - 176, Math.max(0, x(p.d) + (x(p.d) > B / 2 ? -176 : 14)))}px;top:8px`, "aria-live": "polite", children: [_jsxs("div", { class: "meta", children: [p.wer === "autor" ? "Call des Autors" : "Dein Kauf", " \u00B7 ", datum(p.d)] }), _jsx("div", { children: _jsx("strong", { children: p.name }) }), _jsxs("div", { children: [pct(p.v), " gegen die Welt"] })] })] })] }));
}
