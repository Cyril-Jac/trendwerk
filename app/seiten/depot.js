import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, offen, useApp } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, datumLang, kurs, kurzName, marktName, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm, Kurschart } from "../diagramm.js";
import { Blatt, Hinweis, Kennzahl, Klapp, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
import { anteileNach, anteilAmDepot, aufteilung, bereich, depotTag, gvSumme, gvVon, tagPosition, ZEITRAEUME } from "../depotrechnen.js";
import { erwaehnungen } from "../erwaehnung.js";
const fxSymbol = (w) => (!w || w.toUpperCase() === "CHF" ? null : `${w.toUpperCase()}CHF=X`);
const tageZurueck = (iso, n) => new Date(Date.parse((iso || new Date().toISOString().slice(0, 10)) + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);
async function depotKurse(d) {
    const sym = [...new Set([...d.positionen.map((p) => p.yahoo).filter(Boolean), ...d.positionen.map((p) => fxSymbol(p.waehrung)).filter(Boolean)])];
    return sym.length ? kurseLaden(sym, tageZurueck(d.stand, 45)) : {};
}
export function useDepotZeilen(d) {
    const [k, setK] = useState(null);
    useEffect(() => { if (d)
        depotKurse(d).then(setK).catch(() => setK({})); }, [d?.berechnet]);
    if (!d || !k)
        return null;
    return d.positionen.slice().sort((x, y) => y.wert_chf - x.wert_chf).map((p) => {
        const z = p.yahoo ? (k[p.yahoo] || []).filter((x) => !d.stand || x.datum <= d.stand) : [];
        const fx = fxSymbol(p.waehrung);
        return { p, tag: tagPosition(p, z, fx ? k[fx] || null : null, d.stand), spark: z.length > 2 ? z.slice(-23).map((x) => x.schluss) : null };
    });
}
export function hebelSatz(d) {
    if (!d.engagement_chf || !d.depotwert_chf || d.engagement_chf / d.depotwert_chf < 1.05)
        return null;
    return `Mit Hebel und CFD bewegt dein Depot ${chf(d.engagement_chf)} Markt, ${(d.engagement_chf / d.depotwert_chf).toLocaleString("de-CH", { maximumFractionDigits: 1 })}-mal seinen Wert.`;
}
export function Depot({ offen: offenSaxo } = {}) {
    const { daten, order } = useApp();
    const d = depotVon(daten);
    const [sicht, setSicht] = useState("thema");
    const [zeige, setZeige] = useState("tag");
    const [zr, setZr] = useState("1M");
    const [pos, setPos] = useState(() => (offenSaxo && d?.positionen.find((p) => p.saxo === offenSaxo)) || null);
    const [gvOffen, setGvOffen] = useState(false);
    const [rueckOffen, setRueckOffen] = useState(false);
    const geladen = useDepotZeilen(d);
    if (!d)
        return _jsx(Leer, { titel: "Die Depot-Sicht entsteht nach dem n\u00E4chsten Abendlauf.", children: "Sie rechnet nach US-B\u00F6rsenschluss aus den Saxo-Daten." });
    const v = d.verlauf, b = bereich(v, zr);
    const zeilen = geladen || d.positionen.slice().sort((x, y) => y.wert_chf - x.wert_chf).map((p) => ({ p, tag: null, spark: null }));
    const lt = geladen ? depotTag(geladen) : null;
    const gs = gvSumme(d.positionen);
    const tagDatum = lt?.datum || d.stand;
    const schliessen = () => { setPos(null); if (location.hash.startsWith("#/depot/"))
        history.replaceState(null, "", "#/depot"); };
    const zrText = zr === "MAX" ? `seit ${datum(b?.ab, (b?.ab || "").slice(0, 4) !== (b?.bis || "").slice(0, 4))}` : zr === "YTD" ? "seit Jahresbeginn" : `in ${ZEITRAEUME.find((x) => x[0] === zr)[1].replace("W", " Woche").replace("1M", "1 Monat").replace("3M", "3 Monaten")}`;
    return (_jsxs("div", { class: "depot", children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Depot" }), _jsxs("span", { class: "meta", children: ["Saxo, ", datum(d.stand, false)] })] }), _jsxs("div", { class: "depot-oben", children: [_jsxs("section", { class: "depot-kopf", "aria-label": "Depotwert", children: [_jsx("span", { class: "kapital", children: "Wert mit Cash" }), _jsx("div", { class: "depot-wert", children: chf(d.kontowert_chf ?? d.depotwert_chf) }), lt && _jsxs("p", { class: "depot-tag", children: [_jsx(Betrag, { x: lt.chf }), " ", _jsx(Veraenderung, { x: lt.pct }), " ", _jsxs("span", { class: "meta", children: ["am ", datumLang(lt.datum).replace(/ \d{4}$/, "")] })] }), _jsxs("ul", { class: "nebenzahlen", children: [_jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Gewinn/Verlust seit Kauf" }), _jsxs("button", { type: "button", class: "gv-knopf", "aria-haspopup": "dialog", "aria-label": `Gewinn/Verlust seit Kauf ${chfDiff(gs.total)}, aufschlüsseln`, onClick: () => setGvOffen(true), children: [_jsx(Betrag, { x: gs.total }), _jsx("span", { class: "gv-mehr", "aria-hidden": "true" })] })] }), d.rueckschau?.gewinn_chf != null && _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Seit Er\u00F6ffnung" }), _jsxs("button", { type: "button", class: "gv-knopf", "aria-haspopup": "dialog", "aria-label": `Gewinn/Verlust seit Eröffnung ${chfDiff(d.rueckschau.gewinn_chf)}, Rückschau öffnen`, onClick: () => setRueckOffen(true), children: [_jsx(Betrag, { x: d.rueckschau.gewinn_chf }), _jsx("span", { class: "gv-mehr", "aria-hidden": "true" })] }), _jsxs("span", { class: "meta", children: ["auf ", chf(d.rueckschau.einzahlungen_chf), " eingezahlt"] })] }), _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Cash" }), chf(d.cash_chf)] })] })] }), _jsx("section", { class: "depot-verlauf", "aria-label": "Wertentwicklung gegen die Welt", children: b ? _jsxs(_Fragment, { children: [_jsx("p", { class: "verlauf-satz", children: b.vorsprungChf != null
                                        ? _jsxs(_Fragment, { children: [b.vorsprungChf >= 0 ? "Vorsprung" : "Rückstand", " gegen die Welt ", zrText, ": ", _jsx(Betrag, { x: b.vorsprungChf })] })
                                        : _jsxs(_Fragment, { children: ["Depot ", _jsx(Veraenderung, { x: b.rendite.depot }), " ", zrText] }) }), _jsx(Diagramm, { titel: `Seit ${datum(b.ab)}, zeitgewichtet in CHF`, flaeche: [0, 1], reihen: [{ name: "Depot", punkte: b.depot }, { name: "Welt", punkte: b.welt }], beschreibung: "Zeitgewichtete Rendite des Depots gegen ein Schattendepot im Welt-ETF mit denselben Ein- und Auszahlungen." }, zr), _jsx(Segmente, { etikett: "Zeitraum", wert: zr, setzen: setZr, optionen: ZEITRAEUME.map(([w, t]) => [w, t]) })] }) : _jsx("p", { class: "meta", children: "Die Wertentwicklung erscheint, sobald der Verlauf zwei Tage hat." }) })] }), _jsxs("section", { class: "abstand-gross", "aria-labelledby": "pos-titel", children: [_jsxs("div", { class: "zeile", children: [_jsxs("h2", { id: "pos-titel", class: "abschnitt-titel", children: ["Positionen ", _jsx("span", { class: "meta", children: d.anzahl })] }), _jsxs("button", { class: "knopf leise klein", onClick: () => order({ symbol: "", name: "" }), children: [_jsx(Zeichen, { n: "order" }), "Ordermaske"] })] }), _jsx("div", { class: "nur-handy", children: _jsx(Segmente, { etikett: "Zahl je Position", wert: zeige, setzen: setZeige, optionen: [["tag", `Tag${tagDatum ? `, ${datum(tagDatum, false)}` : ""}`], ["seit", "Seit Kauf"], ["gewicht", "Anteil"]] }) }), _jsxs("div", { class: "pos-kopf kapital", "aria-hidden": "true", children: [_jsx("span", { children: "Position" }), _jsx("span", { children: "1 Monat" }), _jsx("span", { children: "Wert" }), _jsx("span", { children: "Tag" }), _jsx("span", { children: "Seit Kauf" }), _jsx("span", { children: "Anteil" })] }), _jsxs("ul", { class: `positionen zeige-${zeige}`, children: [zeilen.map(({ p, tag, spark }) => {
                                const c = callZu(daten.calls, p);
                                return (_jsx("li", { children: _jsxs("button", { class: "pos-zeile", onClick: () => setPos(p), children: [_jsxs("span", { class: "pos-name", children: [_jsx("b", { title: p.name, children: kurzName(p.name) }), _jsxs("span", { class: "meta", children: [p.thema, p.art === "CFD" ? ", CFD" : "", c ? ", Call der Redaktion" : ""] })] }), _jsx(Spark, { werte: spark }), _jsx("span", { class: "pos-wert", children: chf(p.wert_chf) }), _jsxs("span", { class: "pos-zahl tag", children: [_jsx(Betrag, { x: tag?.chf }), _jsx("span", { class: "meta", children: tag ? _jsx(Veraenderung, { x: tag.pct }) : geladen ? "kein Kurs" : "…" })] }), _jsxs("span", { class: "pos-zahl seit", children: [_jsx(Betrag, { x: gvVon(p).chf }), _jsx("span", { class: "meta", children: gvVon(p).pct == null ? "–" : _jsx(Veraenderung, { x: gvVon(p).pct }) })] }), _jsx("span", { class: "pos-zahl gewicht", children: p.art === "CFD"
                                                    ? _jsxs(_Fragment, { children: [_jsx("span", { children: "CFD" }), _jsxs("span", { class: "meta", children: ["bewegt ", chf(p.engagement_chf)] })] })
                                                    : _jsxs(_Fragment, { children: [_jsx("span", { children: anteil(anteilAmDepot(p, d.depotwert_chf)) }), _jsx("span", { class: "meta", children: p.hebel > 1 ? `Hebel ${p.hebel}×` : chf(p.wert_chf) })] }) })] }) }, p.saxo));
                            }), _jsxs("li", { class: "cash-zeile", children: [_jsxs("span", { class: "pos-name", children: [_jsx("b", { children: "Cash" }), _jsx("span", { class: "meta", children: "verf\u00FCgbar bei Saxo" })] }), _jsx("span", { class: "spark", "aria-hidden": "true" }), _jsx("span", { class: "pos-wert", children: chf(d.cash_chf) }), _jsxs("span", { class: "pos-zahl tag", children: [_jsx("span", { class: "cash-betrag", children: chf(d.cash_chf) }), _jsx("span", { class: "cash-strich meta", children: "\u2013" })] }), _jsxs("span", { class: "pos-zahl seit", children: [_jsx("span", { class: "cash-betrag", children: chf(d.cash_chf) }), _jsx("span", { class: "cash-strich meta", children: "\u2013" })] }), _jsxs("span", { class: "pos-zahl gewicht", children: [_jsx("span", { children: anteil(d.cash_quote) }), _jsx("span", { class: "meta", children: chf(d.cash_chf) })] })] })] })] }), _jsxs("section", { class: "aufteilung abstand-gross", "aria-labelledby": "aufteilung", children: [_jsx("h2", { id: "aufteilung", class: "abschnitt-titel", children: "Aufteilung" }), _jsx(Segmente, { etikett: "Aufteilung nach", wert: sicht, setzen: setSicht, optionen: [["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"]] }), _jsx(Aufteilung, { ...anteileNach(d.positionen, d.cash_chf, sicht) }, sicht), _jsxs("p", { class: "meta", children: ["Wo dein Geld im Markt steckt, zusammen 100 %: Hebel-ETF und CFD z\u00E4hlen mit dem ganzen Betrag, den sie bewegen. ", hebelSatz(d) || ""] })] }), _jsx(Anfragen, {}), pos && _jsx(PositionBlatt, { p: pos, tag: zeilen.find((z) => z.p.saxo === pos.saxo)?.tag ?? null, stand: d.stand, depotwert: d.depotwert_chf, zu: schliessen }), gvOffen && _jsx(GvBlatt, { ps: d.positionen, s: gs, zu: () => setGvOffen(false), oeffne: (p) => { setGvOffen(false); setPos(p); } }), rueckOffen && d.rueckschau && _jsx(RueckschauBlatt, { r: d.rueckschau, v: v, n: d.anzahl, zu: () => setRueckOffen(false) })] }));
}
function RueckschauBlatt({ r, v, n, zu }) {
    const [alle, setAlle] = useState(false);
    const b = bereich(v, "MAX");
    const liste = r.abgeschlossen || [];
    const zeige = alle ? liste : liste.slice(0, 8);
    const kennzahl = (etikett, x, j) => _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: x }), etikett: etikett, zusatz: j != null ? `${pct(j)} pro Jahr` : undefined });
    return (_jsxs(Blatt, { titel: "R\u00FCckschau seit Er\u00F6ffnung", zu: zu, children: [_jsxs("div", { class: "pos-blatt-kopf", children: [_jsx("span", { class: "depot-wert klein", children: _jsx(Betrag, { x: r.gewinn_chf, stellen: 2 }) }), _jsxs("span", { class: "meta", children: ["Kontowert ", chf(r.wert_chf, 2), " minus Einzahlungen ", chf(r.einzahlungen_chf, 2), ", seit ", datum(r.seit)] })] }), b && _jsxs("div", { class: "kennzahlen abstand-o", children: [kennzahl("Depot, zeitgewichtet", b.rendite.depot, b.proJahr.depot), kennzahl("Welt, gleiche Zahlungen", b.rendite.welt, b.proJahr.welt), b.rendite.kern != null && kennzahl("Kern CL2, gleiche Zahlungen", b.rendite.kern, b.proJahr.kern), b.vorsprungChf != null && _jsx(Kennzahl, { wert: _jsx(Betrag, { x: b.vorsprungChf }), etikett: b.vorsprungChf >= 0 ? "Vorsprung gegen die Welt" : "Rückstand gegen die Welt" })] }), _jsx("h3", { class: "kapital abstand-o", children: "Woher der Gewinn kommt" }), _jsxs("dl", { class: "gv-tabelle", children: [_jsxs("div", { children: [_jsxs("dt", { children: ["Offene Positionen", _jsxs("span", { class: "meta", children: [n, " Titel, mit Geb\u00FChren, Dividenden und Finanzierung"] })] }), _jsx("dd", { children: _jsx(Betrag, { x: r.offen_chf, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["Verkaufte Titel", _jsxs("span", { class: "meta", children: [liste.length, " Titel, realisiert"] })] }), _jsx("dd", { children: _jsx(Betrag, { x: r.abgeschlossen_chf, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["Zinsen auf dem Konto", _jsx("span", { class: "meta", children: "Haben- und Sollzinsen, Verrechnungssteuer" })] }), _jsx("dd", { children: _jsx(Betrag, { x: r.zinsen_chf, stellen: 2 }) })] }), Math.abs(r.kontogebuehren_chf || 0) >= 0.005 && _jsxs("div", { children: [_jsx("dt", { children: "Kontogeb\u00FChren" }), _jsx("dd", { children: _jsx(Betrag, { x: r.kontogebuehren_chf, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["\u00DCbriges", _jsx("span", { class: "meta", children: "Wechselkurs auf Fremdw\u00E4hrungs-Cash, Kosten, die Saxo erst abgegrenzt hat" })] }), _jsx("dd", { children: _jsx(Betrag, { x: r.rest_chf, stellen: 2 }) })] }), _jsxs("div", { class: "gv-total", children: [_jsxs("dt", { children: ["Gewinn seit Er\u00F6ffnung", r.pct_auf_einzahlungen != null && _jsx("span", { class: "meta", children: "auf die Einzahlungen" })] }), _jsxs("dd", { children: [_jsx(Betrag, { x: r.gewinn_chf, stellen: 2 }), r.pct_auf_einzahlungen != null && _jsx("span", { class: "meta", children: _jsx(Veraenderung, { x: r.pct_auf_einzahlungen }) })] })] })] }), _jsxs("ul", { class: "nebenzahlen", children: [_jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Geb\u00FChren" }), _jsx(Betrag, { x: r.gebuehren_chf }), _jsx("span", { class: "meta", children: "Courtage, Stempel, B\u00F6rse" })] }), _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "CFD-Finanzierung" }), _jsx(Betrag, { x: r.finanzierung_chf }), _jsx("span", { class: "meta", children: "Zinsen \u00FCber Nacht" })] }), _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Dividenden" }), _jsx(Betrag, { x: r.dividenden_chf }), _jsx("span", { class: "meta", children: "netto, mit Ausgleich auf CFD" })] })] }), liste.length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { class: "kapital abstand-o", children: "Verkaufte Titel" }), _jsx("ul", { class: "gv-liste", children: zeige.map((x) => (_jsx("li", { children: _jsxs("div", { class: "gv-zeile", children: [_jsx("span", { class: "gv-name", children: kurzName(x.name, x.symbol) }), _jsx("span", { class: "gv-wert", children: _jsx(Betrag, { x: x.total_chf }) }), _jsxs("span", { class: "meta", children: [x.cfd ? "CFD, " : "", datum(x.von, x.von.slice(0, 4) !== x.bis.slice(0, 4)), " bis ", datum(x.bis)] }), _jsx("span", { class: "meta gv-wert", children: x.pct == null ? "" : _jsx(Veraenderung, { x: x.pct }) })] }) }, `${x.symbol}|${x.asset}`))) }), liste.length > 8 && _jsx("button", { type: "button", class: "knopf leise klein abstand-o", "aria-expanded": alle ? "true" : "false", onClick: () => setAlle(!alle), children: alle ? "Weniger zeigen" : `Alle ${liste.length} zeigen` })] }), _jsx("p", { class: "meta abstand-o", children: "Aus allen Saxo-Buchungen, in Franken zum Kurs am Buchungstag. Zeitgewichtet: Ein- und Auszahlungen z\u00E4hlen nicht als Rendite." })] }));
}
function Spark({ werte }) {
    if (!werte || werte.length < 3)
        return _jsx("span", { class: "spark", "aria-hidden": "true" });
    const lo = Math.min(...werte), hi = Math.max(...werte), w = 72, h = 26;
    const pts = werte.map((x, i) => `${((i / (werte.length - 1)) * w).toFixed(1)},${(hi > lo ? h - 2 - ((x - lo) / (hi - lo)) * (h - 4) : h / 2).toFixed(1)}`).join(" ");
    const r = werte[werte.length - 1] >= werte[0] ? "plus" : "minus";
    return _jsx("svg", { class: `spark ${r}`, viewBox: `0 0 ${w} ${h}`, "aria-hidden": "true", preserveAspectRatio: "none", children: _jsx("polyline", { points: pts }) });
}
function Aufteilung({ teile, cash }) {
    const [alle, setAlle] = useState(false);
    const { liste, rest } = aufteilung(teile, cash);
    if (!liste.length)
        return _jsx("p", { class: "meta abstand-o", children: "Keine Positionen." });
    const summe = liste.reduce((s, x) => s + x.g, 0) || 1, r = 40, u = 2 * Math.PI * r, luecke = liste.length > 1 ? 2 : 0;
    let lauf = 0;
    return (_jsxs("figure", { class: "aufteilung-flaeche", children: [_jsxs("svg", { class: "aufteilung-ring", viewBox: "0 0 100 100", "aria-hidden": "true", children: [_jsx("defs", { children: _jsxs("pattern", { id: "aufteilung-schraffur", width: "4", height: "4", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)", children: [_jsx("rect", { class: "schraffur-grund", width: "4", height: "4" }), _jsx("rect", { class: "schraffur-strich", width: "1.6", height: "4" })] }) }), liste.map((t, i) => {
                        const l = (t.g / summe) * u, el = (_jsx("circle", { class: t.k, cx: "50", cy: "50", r: r, "stroke-dasharray": `${Math.max(0.6, l - luecke).toFixed(2)} ${u.toFixed(2)}`, "stroke-dashoffset": (-lauf).toFixed(2), children: _jsx("title", { children: `${t.name}: ${anteil(t.g)}` }) }, i));
                        lauf += l;
                        return el;
                    })] }), _jsx("div", { class: "aufteilung-band", "aria-hidden": "true", children: liste.map((t, i) => _jsx("span", { class: t.k, style: `flex-grow:${t.g.toFixed(4)}`, title: `${t.name}: ${anteil(t.g)}` }, i)) }), _jsx("ul", { class: "aufteilung-legende", children: liste.map((t, i) => (_jsxs("li", { children: [_jsx("span", { class: `farbe ${t.k}`, "aria-hidden": "true" }), t.weitere
                            ? _jsxs("button", { type: "button", class: "weitere-knopf", "aria-expanded": alle ? "true" : "false", onClick: () => setAlle(!alle), children: ["Weitere (", rest.length, ")"] })
                            : _jsx("span", { class: "aufteilung-name", children: t.name }), _jsx("span", { class: "aufteilung-prozent", children: anteil(t.g) })] }, i))) }), alle && rest.length > 0 && _jsx("p", { class: "meta aufteilung-weitere", children: rest.map((t) => `${t.name}\u00a0${anteil(t.gewicht).replace(/ /g, "\u00a0")}`).join(" · ") })] }));
}
export function Betrag({ x, stellen = 0 }) {
    const g = stellen === 2 ? 0.005 : 0.5;
    return _jsx("span", { class: x == null || Math.abs(x) < g ? undefined : x > 0 ? "zahl-plus" : "zahl-minus", children: chfDiff(x, stellen) });
}
const fx4 = (x) => (x == null ? "–" : x.toLocaleString("de-CH", { minimumFractionDigits: 4, maximumFractionDigits: 4 }));
function BilanzTabelle({ p, b }) {
    const cfd = p.art === "CFD", fremd = (p.waehrung || "CHF").toUpperCase() !== "CHF";
    const geteilt = !cfd && fremd && b.kurs_chf != null && b.waehrung_chf != null;
    const kursText = cfd ? "offener und realisierter Gewinn laut Saxo" : "Wert heute plus Verkäufe minus Käufe, wie gebucht";
    const div = Math.abs(b.dividenden_chf) >= 0.005;
    return (_jsxs("dl", { class: "gv-tabelle", children: [geteilt ? _jsxs(_Fragment, { children: [_jsxs("div", { children: [_jsxs("dt", { children: ["Kurs", _jsx("span", { class: "meta", children: "Kursver\u00E4nderung, zum Wechselkurs beim Kauf" })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.kurs_chf, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["W\u00E4hrung", _jsxs("span", { class: "meta", children: [p.zerlegung ? waehrungText(p, p.zerlegung) : "Wechselkurs seit Kauf", ", mit Wechselspesen"] })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.waehrung_chf, stellen: 2 }) })] })] }) : _jsxs("div", { children: [_jsxs("dt", { children: [cfd || !fremd ? "Kurs" : "Kurs und Währung", _jsx("span", { class: "meta", children: kursText })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.kurs_und_waehrung_chf, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["Courtage und Abgaben", _jsx("span", { class: "meta", children: cfd ? "Courtage" : "Courtage, Stempel, Börsengebühr" })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.gebuehren_chf, stellen: 2 }) })] }), (div || !cfd) && _jsxs("div", { children: [_jsxs("dt", { children: [cfd ? "Dividendenausgleich" : "Dividenden", _jsx("span", { class: "meta", children: cfd ? "auf dem CFD, netto" : div ? "netto nach Quellensteuer" : "keine ausbezahlt" })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.dividenden_chf, stellen: 2 }) })] }), cfd && _jsxs("div", { children: [_jsxs("dt", { children: ["Finanzierung", _jsxs("span", { class: "meta", children: ["Zinsen \u00FCber Nacht", b.finanzierung_30t_chf ? `, in den letzten 30 Tagen ${chf(-b.finanzierung_30t_chf, 2)}` : ""] })] }), _jsx("dd", { children: _jsx(Betrag, { x: b.finanzierung_chf, stellen: 2 }) })] }), Math.abs(b.uebrige_chf) >= 0.005 && _jsxs("div", { children: [_jsx("dt", { children: "\u00DCbrige Buchungen" }), _jsx("dd", { children: _jsx(Betrag, { x: b.uebrige_chf, stellen: 2 }) })] }), _jsxs("div", { class: "gv-total", children: [_jsxs("dt", { children: ["Total in Franken", _jsxs("span", { class: "meta", children: ["seit ", datum(b.von), b.eingesetzt_chf ? `, auf ${chf(b.eingesetzt_chf, 2)} eingesetzt` : ""] })] }), _jsxs("dd", { children: [_jsx(Betrag, { x: b.total_chf, stellen: 2 }), b.pct != null && _jsx("span", { class: "meta", children: _jsx(Veraenderung, { x: b.pct }) })] })] })] }));
}
function bilanzText(p, b) {
    const f = (x) => chfDiff(x).replace(" ", "\u00a0");
    return [p.art === "CFD" ? "CFD" : null, `Kurs ${f(b.kurs_und_waehrung_chf)}`, `Kosten ${f(b.gebuehren_chf)}`,
        Math.abs(b.dividenden_chf) >= 0.5 ? `Dividenden ${f(b.dividenden_chf)}` : null,
        p.art === "CFD" ? `Finanzierung ${f(b.finanzierung_chf)}` : null].filter(Boolean).join(" · ");
}
function waehrungText(p, z) {
    if (!z.vollstaendig)
        return "Kaufdaten unvollständig";
    if ((p.waehrung || "CHF").toUpperCase() === "CHF")
        return "Franken-Titel, kein Währungseffekt";
    return `${p.waehrung}/CHF ${fx4(z.fx_kauf)} beim Kauf, heute ${fx4(z.fx_jetzt)}`;
}
function GvBlatt({ ps, s, zu, oeffne }) {
    const zeilen = ps.slice().sort((a, b) => Math.abs(gvVon(b).chf) - Math.abs(gvVon(a).chf));
    const saxo = ps.reduce((n, p) => n + (p.gv_chf || 0), 0);
    return (_jsxs(Blatt, { titel: "Gewinn/Verlust seit Kauf", zu: zu, children: [_jsxs("div", { class: "pos-blatt-kopf", children: [_jsx("span", { class: "depot-wert klein", children: _jsx(Betrag, { x: s.total, stellen: 2 }) }), _jsx("span", { class: "meta", children: "Heutiger Wert minus bezahlte Franken" })] }), s.bilanz
                ? _jsxs("dl", { class: "gv-tabelle", children: [_jsxs("div", { children: [_jsxs("dt", { children: ["Kurs und W\u00E4hrung", _jsx("span", { class: "meta", children: "Wert heute minus Kaufbetrag, wie gebucht" })] }), _jsx("dd", { children: _jsx(Betrag, { x: s.kurs + s.waehrung, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["Courtage und Abgaben", _jsx("span", { class: "meta", children: "Courtage, Stempel, B\u00F6rsengeb\u00FChr" })] }), _jsx("dd", { children: _jsx(Betrag, { x: -s.kosten, stellen: 2 }) })] }), _jsxs("div", { children: [_jsxs("dt", { children: ["Dividenden", _jsx("span", { class: "meta", children: "netto nach Quellensteuer, mit Ausgleich auf CFD" })] }), _jsx("dd", { children: _jsx(Betrag, { x: s.dividenden, stellen: 2 }) })] }), s.cfd.n > 0 && _jsxs("div", { children: [_jsxs("dt", { children: ["CFD-Finanzierung", _jsx("span", { class: "meta", children: "Zinsen \u00FCber Nacht" })] }), _jsx("dd", { children: _jsx(Betrag, { x: -s.finanzierung, stellen: 2 }) })] }), _jsxs("div", { class: "gv-total", children: [_jsx("dt", { children: "Total in Franken" }), _jsx("dd", { children: _jsx(Betrag, { x: s.total, stellen: 2 }) })] })] })
                : _jsx("p", { class: "meta abstand-o", children: "Aufschl\u00FCsselung nach dem n\u00E4chsten Abendlauf; bis dahin Saxos Zahlen (nur Kurs)." }), _jsxs("ul", { class: "nebenzahlen", children: [_jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Aktien und ETF" }), _jsxs("span", { children: [_jsx(Betrag, { x: s.kasse.total }), " ", s.kasse.pct != null && _jsx("span", { class: "meta", children: _jsx(Veraenderung, { x: s.kasse.pct }) })] }), _jsxs("span", { class: "meta", children: ["auf ", chf(s.kasse.investiert), " ", s.bilanz ? "eingesetzt" : "bezahlt"] })] }), s.cfd.n > 0 && _jsxs("li", { children: [_jsxs("span", { class: "kapital", children: ["CFD (", s.cfd.n, ")"] }), _jsx(Betrag, { x: s.cfd.total }), _jsx("span", { class: "meta", children: s.bilanz ? `mit ${chf(s.cfd.finanzierung)} Finanzierung` : "ohne Zinsen" })] })] }), _jsx("h3", { class: "kapital abstand-o", children: "Je Position" }), _jsx("ul", { class: "gv-liste", children: zeilen.map((p) => {
                    const g = gvVon(p);
                    return (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => oeffne(p), children: [_jsx("span", { class: "gv-name", children: kurzName(p.name) }), _jsx("span", { class: "gv-wert", children: _jsx(Betrag, { x: g.chf }) }), _jsx("span", { class: "meta", children: p.bilanz ? bilanzText(p, p.bilanz) : "Saxo-Zahl, nur Kurs" }), _jsx("span", { class: "meta gv-wert", children: g.pct == null ? "" : _jsx(Veraenderung, { x: g.pct }) })] }) }, p.saxo));
                }) }), _jsx("p", { class: "meta abstand-o", children: s.bilanz
                    ? _jsxs(_Fragment, { children: ["Aus den Saxo-Buchungen seit dem ersten Kauf je Titel: Courtage, Stempel, Dividenden nach Quellensteuer und CFD-Finanzierung sind enthalten. Saxo zeigt nur den Kurs (zusammen ", chfDiff(saxo), ")."] })
                    : _jsxs(_Fragment, { children: ["Saxo zeigt nur den Kurs (zusammen ", chfDiff(saxo), ")."] }) })] }));
}
function callZu(calls, p) {
    const k = (x) => x.split(/[.:]/)[0].toUpperCase();
    return calls.slice().reverse().find((c) => p.yahoo ? c.symbol === p.yahoo : k(c.symbol) === k(p.saxo));
}
function PositionBlatt({ p, tag, stand, depotwert, zu }) {
    const { daten, order, setzeDaten } = useApp();
    const [thema, setThema] = useState(p.thema);
    const [gespeichert, setGespeichert] = useState("");
    const [zeilen, setZeilen] = useState(null);
    const c = callZu(daten.calls, p);
    const g = gvVon(p), z = p.zerlegung;
    useEffect(() => {
        if (!p.yahoo) {
            setZeilen([]);
            return;
        }
        kurseLaden([p.yahoo], tageZurueck(stand, 5 * 366)).then((k) => setZeilen((k[p.yahoo] || []).filter((x) => !stand || x.datum <= stand))).catch(() => setZeilen([]));
    }, [p.saxo]);
    const ins = p.yahoo ? daten.insider?.[p.yahoo] : undefined;
    const bench = p.benchmark ? marktName(p.benchmark, daten.instrumente.find((i) => i.symbol === p.benchmark)?.name) : null;
    const inZeitung = imBlatt(daten, p);
    const ek = z?.einstandskurs ?? null;
    const stufen = ek ? [{ wert: ek, name: "Einstand", art: "ein" }] : [];
    const marken = z?.kauf_von ? [{ d: z.kauf_von, text: `${z.kauf_bis && z.kauf_bis !== z.kauf_von ? "Erster Kauf" : "Kauf"}${ek ? `, Einstand ${kurs(ek, p.waehrung)}` : ""}`, art: "ein" }] : [];
    const speichern = async () => {
        if (!p.yahoo)
            return;
        try {
            await instrumentSetzen(p.yahoo, { thema });
            setzeDaten((d) => d);
            setGespeichert("Gespeichert. Die Aufteilung rechnet sich im nächsten Abendlauf neu.");
        }
        catch (e) {
            setGespeichert(`Nicht gespeichert: ${e.message}`);
        }
    };
    return (_jsxs(Blatt, { titel: p.name, zu: zu, children: [_jsxs("div", { class: "pos-blatt-kopf", children: [_jsx("span", { class: "depot-wert klein", children: chf(p.wert_chf) }), tag && _jsxs("span", { class: "depot-tag", children: [_jsx(Betrag, { x: tag.chf }), " ", _jsx(Veraenderung, { x: tag.pct }), " ", _jsxs("span", { class: "meta", children: ["am ", datum(tag.datum, false)] })] }), _jsxs("span", { class: "meta", children: [p.menge, " St\u00FCck zu ", kurs(p.kurs, p.waehrung), ek ? `, Einstand ${kurs(ek, p.waehrung)} (${pct(p.kurs / ek - 1)})` : "", p.art === "CFD" ? `, Engagement ${chf(p.engagement_chf)}` : ""] })] }), _jsx("div", { class: "abstand-o", children: zeilen === null ? _jsx("p", { class: "meta", children: "Kurse werden geladen." }) : zeilen.length > 1
                    ? _jsx(Kurschart, { titel: `${kurzName(p.name)}, Tageskurse in ${p.waehrung}`, zeilen: zeilen, stufen: stufen, marken: marken, waehrung: p.waehrung, kauf: z?.kauf_von })
                    : _jsx("p", { class: "meta", children: "F\u00FCr diesen Titel liegen noch keine Kurse im Archiv." }) }), _jsxs("div", { class: "kennzahlen abstand-o", children: [_jsx(Kennzahl, { wert: _jsx(Betrag, { x: g.chf }), etikett: "Seit Kauf", zusatz: _jsxs(_Fragment, { children: [g.pct == null ? "" : _jsx(Veraenderung, { x: g.pct }), " ", p.bilanz?.eingesetzt_chf ? `Eingesetzt ${chf(p.bilanz.eingesetzt_chf)}` : z?.investiert_chf ? `Bezahlt ${chf(z.investiert_chf)}` : p.art === "CFD" ? (p.bilanz ? "mit Finanzierung" : "") : `Einstand ${chf(p.einstand_chf)}`] }) }), p.art === "CFD"
                        ? _jsx(Kennzahl, { wert: chf(p.engagement_chf), etikett: "Bewegt am Markt", zusatz: `CFD, ${anteil(p.engagement_chf / depotwert).replace(" ", "\u00a0")} deines Depotwerts` })
                        : _jsx(Kennzahl, { wert: anteil(anteilAmDepot(p, depotwert)), etikett: "Anteil am Depot", zusatz: p.hebel > 1 ? `Hebel ${p.hebel}×, bewegt ${chf(p.engagement_chf)}` : chf(p.wert_chf) }), _jsx(Kennzahl, { wert: p.seit || p.bilanz?.von ? datum(p.seit || p.bilanz?.von) : "–", etikett: "Im Bestand seit" }), p.seit && _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: p.welt_seit_kauf }), etikett: "Welt seit Kauf", zusatz: bench ? _jsxs(_Fragment, { children: [bench, " ", _jsx(Veraenderung, { x: p.thema_seit_kauf })] }) : undefined })] }), (ins || inZeitung.length > 0) && _jsxs("ul", { class: "zeilen abstand-o pos-hinweise", children: [ins && _jsxs("li", { children: [_jsxs("span", { children: ["Insider, ", Math.round((Date.parse(ins.datum) - Date.parse(ins.seit)) / 864e5), " Tage"] }), _jsx("span", { children: _jsx("a", { href: ins.url, target: "_blank", rel: "noopener", children: insiderText(ins) }) })] }), inZeitung.map((x) => _jsxs("li", { children: [_jsx("span", { children: "In der Zeitung" }), _jsx("span", { children: _jsx("a", { href: x.href, onClick: zu, children: x.text }) })] }, x.href))] }), _jsxs("section", { class: "abstand-o", "aria-labelledby": "gv-pos", children: [_jsx("h3", { id: "gv-pos", class: "kapital", children: "Gewinn/Verlust seit Kauf" }), p.bilanz ? _jsxs(_Fragment, { children: [_jsx(BilanzTabelle, { p: p, b: p.bilanz }), _jsxs("p", { class: "meta", children: [p.bilanz.fruehere_verkaeufe ? "Enthält auch Stücke, die du schon verkauft hast. " : "", "Saxo zeigt ", chfDiff(p.gv_chf, 2), ", nur den Kurs", p.art === "CFD" ? ", ohne Courtage und Finanzierung" : "", "."] })] })
                        : _jsx("p", { class: "meta", children: "Aufschl\u00FCsselung nach dem n\u00E4chsten Abendlauf; bis dahin Saxos Zahl (nur Kurs)." })] }), c && _jsx("p", { class: "abstand-o", children: _jsxs("a", { href: `#/call/${c.id}`, onClick: zu, children: ["Zum Call ", c.id, " der Redaktion (", c.art === "kauf" ? "Kauf" : "Warnung", ", ", offen(c) ? "offen" : "abgeschlossen", ")"] }) }), _jsxs("div", { class: "knopfreihe", children: [_jsx("button", { class: "knopf", onClick: () => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "kauf", thema: p.thema }); }, children: "Kauf rechnen" }), _jsx("button", { class: "knopf leise", onClick: () => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }, children: "Verkauf rechnen" })] }), _jsxs("details", { class: "mehr abstand-o", children: [_jsx("summary", { children: "Thema \u00E4ndern" }), _jsxs("label", { class: "feld", children: ["Thema dieser Position", _jsx("input", { value: thema, onInput: (e) => setThema(e.target.value), maxLength: 60 })] }), _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf leise", onClick: speichern, disabled: !p.yahoo || thema === p.thema, children: "Thema speichern" }) }), gespeichert && _jsx("p", { class: "meta", role: "status", children: gespeichert })] })] }));
}
export function OrderBlatt({ v, zu }) {
    const { daten } = useApp();
    const d = depotVon(daten), m = kostenmodell(daten);
    const einsatz = daten.einstellungen.einsatz_chf || {};
    const [symbol, setSymbol] = useState(v.symbol);
    const [richtung, setRichtung] = useState(v.richtung || "kauf");
    const [modus, setModus] = useState("betrag");
    const [wert, setWert] = useState(String(v.einsatz && einsatz[v.einsatz] ? einsatz[v.einsatz] : ""));
    const [preis, setPreis] = useState(v.limit ? String(v.limit) : "");
    const [info, setInfo] = useState(null);
    const [laedt, setLaedt] = useState(false);
    const [fehler, setFehler] = useState("");
    const holen = async (s) => {
        if (!s)
            return;
        setLaedt(true);
        setFehler("");
        try {
            const ab = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
            const k = (await kurseLaden([s], ab))[s] || [];
            const z = k[k.length - 1];
            if (!z) {
                setInfo(null);
                setFehler(`Für ${s} liegen keine Kurse im Archiv. Kurse kommen mit dem nächsten Abendlauf, sobald das Symbol in einem Call, einer Anfrage oder im Depot vorkommt.`);
            }
            else {
                setInfo({ waehrung: z.waehrung || v.waehrung || "CHF", datum: z.datum, schluss: z.schluss });
                if (!preis)
                    setPreis(String(z.schluss));
            }
        }
        catch (e) {
            setFehler(e.message);
        }
        finally {
            setLaedt(false);
        }
    };
    useEffect(() => { if (v.symbol)
        holen(v.symbol); }, []);
    const w = info?.waehrung || v.waehrung || "CHF";
    const t = info ? ticket({ richtung, modus, wert: Number(wert), kurs: Number(preis), waehrung: w, saxo: v.saxo || symbol, thema: v.thema }, m, d) : null;
    const fx = fxKurs(m, w);
    const kopieText = t ? `${richtung === "kauf" ? "Kauf" : "Verkauf"} ${t.stueck} × ${symbol} zu ${kurs(Number(preis), w)}` : "";
    return (_jsxs(Blatt, { titel: v.name ? `Order: ${v.name}` : "Ordermaske", zu: zu, children: [_jsxs("p", { class: "meta", children: ["Rechnet mit dem Saxo-Kostenmodell (", m.version, "). Die Order gibst du selbst bei Saxo ein."] }), _jsxs("div", { class: "felder", children: [!v.symbol && (_jsxs("div", { class: "reihe", children: [_jsxs("label", { class: "feld", children: ["Symbol (Yahoo, z. B. NESN.SW)", _jsx("input", { value: symbol, onInput: (e) => setSymbol(e.target.value.trim().toUpperCase()) })] }), _jsx("button", { class: "knopf leise", onClick: () => holen(symbol), disabled: !symbol || laedt, children: "Kurs holen" })] })), _jsx(Segmente, { etikett: "Richtung", wert: richtung, setzen: setRichtung, optionen: [["kauf", "Kauf"], ["verkauf", "Verkauf"]] }), _jsx(Segmente, { etikett: "Eingabe als", wert: modus, setzen: setModus, optionen: [["betrag", "Betrag in CHF"], ["stueck", "Stückzahl"]] }), _jsxs("div", { class: "felder zwei", children: [_jsxs("label", { class: "feld", children: [modus === "betrag" ? "Betrag in CHF" : "Stück", _jsx("input", { inputMode: "decimal", value: wert, onInput: (e) => setWert(e.target.value.replace(",", ".")) })] }), _jsxs("label", { class: "feld", children: ["Preis je St\u00FCck (", w, ")", _jsx("input", { inputMode: "decimal", value: preis, onInput: (e) => setPreis(e.target.value.replace(",", ".")) })] })] }), info && _jsxs("p", { class: "meta", children: ["Letzter Schluss ", kurs(info.schluss, w), " am ", datum(info.datum), fx && w !== "CHF" ? `, 1 ${w} = ${fx.toFixed(4)} CHF` : "", ". Kein Echtzeitkurs."] }), laedt && _jsx("p", { class: "meta", role: "status", children: "Kurs wird geholt." }), fehler && _jsx(Hinweis, { achtung: true, children: fehler }), !fx && info && _jsxs(Hinweis, { achtung: true, children: ["F\u00FCr ", w, " fehlt ein Wechselkurs im Kostenmodell."] })] }), t && t.stueck > 0 && (_jsxs("div", { class: "abstand-o", children: [_jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { class: "kompakt", children: [_jsx("caption", { class: "unsichtbar", children: "St\u00FCckzahl, Kosten und neue Gewichte der Order" }), _jsxs("tbody", { children: [_jsxs("tr", { children: [_jsx("th", { children: "St\u00FCck" }), _jsx("td", { class: "n", children: _jsx("strong", { children: t.stueck }) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Kurswert" }), _jsxs("td", { class: "n", children: [kurs(t.kurswert, w), w !== "CHF" && _jsxs(_Fragment, { children: [_jsx("br", {}), chf(t.kurswertChf, 2)] })] })] }), _jsxs("tr", { children: [_jsxs("th", { children: ["Kommission", t.kosten.mindestgebuehr ? " (Mindestgebühr)" : ""] }), _jsx("td", { class: "n", children: chf(t.kosten.kommission, 2) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Umsatzabgabe" }), _jsx("td", { class: "n", children: chf(t.kosten.stempel, 2) })] }), t.kosten.wechsel > 0 && _jsxs("tr", { children: [_jsx("th", { children: "W\u00E4hrungswechsel" }), _jsx("td", { class: "n", children: chf(t.kosten.wechsel, 2) })] }), _jsxs("tr", { children: [_jsx("th", { children: richtung === "kauf" ? "Belastung total" : "Gutschrift total" }), _jsx("td", { class: "n", children: _jsx("strong", { children: chf(t.totalChf, 2) }) })] }), d && _jsxs("tr", { children: [_jsx("th", { children: "Cash danach" }), _jsx("td", { class: "n", children: chf(t.cashNachher) })] }), d && _jsxs("tr", { children: [_jsx("th", { children: "Gewicht der Position" }), _jsxs("td", { class: "n", children: [anteil(t.gewichtVorher), " auf ", anteil(t.gewichtNachher)] })] }), d && t.themaVorher != null && _jsxs("tr", { children: [_jsx("th", { children: "Gewicht des Themas" }), _jsxs("td", { class: "n", children: [anteil(t.themaVorher), " auf ", anteil(t.themaNachher)] })] })] })] }) }), t.hinweise.map((h, i) => _jsx("div", { class: "abstand-o", children: _jsx(Hinweis, { achtung: true, children: h }) }, i)), _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf", onClick: () => navigator.clipboard?.writeText(kopieText), children: "Order kopieren" }) })] })), t && t.stueck === 0 && t.hinweise.map((h, i) => _jsx("div", { class: "abstand-o", children: _jsx(Hinweis, { achtung: true, children: h }) }, i))] }));
}
function Anfragen() {
    const { daten, setzeDaten } = useApp();
    const [symbol, setSymbol] = useState("");
    const [fehler, setFehler] = useState("");
    const [offenId, setOffenId] = useState(null);
    const stellen = async (e) => {
        e.preventDefault();
        const s = symbol.trim().toUpperCase();
        if (!/^[A-Z0-9^=.\-]{1,24}$/.test(s)) {
            setFehler("Bitte ein Yahoo-Symbol, z. B. NESN.SW, SAP.DE oder MSFT.");
            return;
        }
        try {
            const a = await anfrageStellen(s, null);
            setzeDaten((d) => ({ ...d, anfragen: [a, ...d.anfragen] }));
            setSymbol("");
            setFehler("");
        }
        catch (x) {
            setFehler(x.message);
        }
    };
    const a = daten.anfragen.find((x) => x.id === offenId) || null;
    const inArbeit = daten.anfragen.filter((x) => x.status === "offen").length;
    const z = daten.stand.zeugnis_anfragen;
    return (_jsxs(Klapp, { titel: "Anfrage-Analyse", klasse: "abstand-gross", vorschau: daten.anfragen.length ? `${daten.anfragen.length} ${daten.anfragen.length === 1 ? "Anfrage" : "Anfragen"}${inArbeit ? `, ${inArbeit} in Arbeit` : ""}` : "Einen Titel im Reinraum prüfen lassen", children: [_jsxs("p", { class: "meta", children: ["Eine eigene Instanz pr\u00FCft einen Titel im Reinraum: Sie erf\u00E4hrt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie.", z && z.n_calls > 0 && z.alle.mittel_relativ_welt != null && ` Bisher ${z.n_calls} gemessen, im Mittel ${pct(z.alle.mittel_relativ_welt)} gegen die Welt${z.zwischenstand ? " (vorläufig)" : ""}.`] }), _jsxs("form", { onSubmit: stellen, class: "reihe", "aria-label": "Anfrage stellen", children: [_jsxs("label", { class: "feld", children: [_jsx("span", { class: "unsichtbar", children: "Symbol" }), _jsx("input", { placeholder: "Symbol, z. B. NOVN.SW", value: symbol, onInput: (e) => setSymbol(e.target.value) })] }), _jsx("button", { class: "knopf", type: "submit", children: "Anfragen" })] }), fehler && _jsx("p", { class: "fehler-text", role: "alert", children: fehler }), daten.anfragen.length > 0 && (_jsx("ul", { class: "liste-schlicht", children: daten.anfragen.map((x) => {
                    const st = daten.anfrage_stand[x.id];
                    return (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsxs("button", { class: "knopf-text", onClick: () => setOffenId(x.id), disabled: x.status !== "fertig", children: [x.name || x.symbol, " ", _jsxs("span", { class: "meta", children: ["(", x.symbol, ")"] })] }), _jsx("span", { children: x.status === "offen" ? _jsx("span", { class: "meta", children: "in Arbeit" }) : x.status === "fehler" ? _jsx("span", { class: "meta", children: "nicht m\u00F6glich" })
                                            : _jsxs(_Fragment, { children: [_jsx("span", { class: "marke akzent", children: { kauf: "Kauf", warnung: "Warnung", neutral: "neutral" }[x.prognose?.art || "neutral"] }), " ", st?.ergebnis && _jsx(Veraenderung, { x: st.ergebnis.relativ_welt })] }) })] }), _jsx("div", { class: "meta", children: x.status === "fertig" ? `fertig ${wann(x.beantwortet_at)}` : `gestellt ${wann(x.gestellt_at)}; Antwort mit der nächsten Auskunftsrunde` })] }, x.id));
                }) })), a && _jsx(AnfrageBlatt, { a: a, zu: () => setOffenId(null) })] }));
}
function AnfrageBlatt({ a, zu }) {
    const { daten } = useApp();
    const e = a.ergebnis || {}, p = a.prognose, st = daten.anfrage_stand[a.id];
    return (_jsxs(Blatt, { titel: `Analyse: ${a.name || a.symbol}`, zu: zu, children: [_jsxs("div", { class: "entscheid", children: [_jsx("span", { class: `entscheid-wort ${p?.art === "kauf" ? "ja" : "nein"}`, children: { kauf: "Kauf", warnung: "Warnung", neutral: "Neutral" }[p?.art || "neutral"] }), _jsxs("span", { class: "meta", children: ["bis ", datum(p?.horizont_bis), ", \u00DCberzeugung ", p?.ueberzeugung || "–", ", Fakten ", p?.faktenlage || "–"] })] }), e.kurz && _jsx("p", { class: "lead", children: e.kurz }), st?.ergebnis && _jsxs("p", { class: "meta", children: ["Seit ", datum(st.ergebnis.von), ": gegen die Welt ", _jsx(Veraenderung, { x: st.ergebnis.relativ_welt }), ", Ergebnis ", pct(st.ergebnis.netto_chf), "."] }), e.these && _jsxs(_Fragment, { children: [_jsx("h3", { class: "abstand-o", children: "These" }), _jsx("div", { class: "lese klein", children: e.these.split(/\n{2,}/).map((x, i) => _jsx("p", { children: x }, i)) })] }), e.bewertung && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Bewertung" }), _jsx("p", { class: "lese klein", children: e.bewertung })] }), e.risiken && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Risiken" }), _jsx("p", { class: "lese klein", children: e.risiken })] }), (e.luecken || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { children: "L\u00FCcken" }), _jsx("ul", { class: "lese klein", children: e.luecken.map((x, i) => _jsx("li", { children: x }, i)) })] }), (e.quellen || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Quellen" }), _jsx("ol", { class: "quellen", children: e.quellen.map((q, i) => _jsxs("li", { children: [_jsx("span", { class: "nr", children: i + 1 }), _jsxs("div", { class: "meta", children: [q.stufe && _jsxs("span", { class: `stufe ${q.stufe}`, children: ["Stufe ", q.stufe] }), " ", _jsx("a", { href: q.url, target: "_blank", rel: "noopener noreferrer", children: q.titel || q.url }), " ", datum(q.datum)] })] }, i)) })] })] }));
}
function insiderText(i) {
    if (!i.kaeufe && !i.verkaeufe)
        return "keine Käufe oder Verkäufe";
    const mio = (x) => `${(x / 1e6).toLocaleString("de-CH", { maximumFractionDigits: x >= 1e7 ? 0 : 1 })} Mio. USD`;
    const teile = [i.verkaeufe ? `${i.verkaeufe} ${i.verkaeufe === 1 ? "Verkauf" : "Verkäufe"} (${mio(i.verkauf_usd)})` : "", i.kaeufe ? `${i.kaeufe} ${i.kaeufe === 1 ? "Kauf" : "Käufe"} (${mio(i.kauf_usd)})` : ""];
    return teile.filter(Boolean).join(", ");
}
function imBlatt(d, p) {
    const aus = [];
    for (const a of d.ausgaben) {
        const e = erwaehnungen(a, [p], d.calls.filter((c) => c.ausgabe_id === a.id).length)[0];
        if (e)
            aus.push({ href: `#/ausgabe/${a.id}/${e.kapitel}`, text: `${a.art === "ausgabe" ? `Nr. ${a.nummer}` : "Eilmeldung"}, ${datum(a.veroeffentlicht_at, false)}: ${e.titel}` });
        if (aus.length >= 3)
            break;
    }
    return aus;
}
