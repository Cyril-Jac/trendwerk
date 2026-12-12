import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, offen, useApp } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, kurs, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm } from "../diagramm.js";
import { DepotKarte } from "../karten.js";
import { Blatt, Gewichte, Hinweis, Kennzahl, Klapp, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
export function Depot() {
    const { daten, order } = useApp();
    const d = depotVon(daten);
    const [sicht, setSicht] = useState("thema");
    const [sort, setSort] = useState("gewicht");
    const [pos, setPos] = useState(null);
    const breit = useBreit();
    if (!d)
        return _jsx(Leer, { titel: "Die Depot-Sicht entsteht nach dem n\u00E4chsten Abendlauf.", children: "Sie rechnet nach US-B\u00F6rsenschluss aus den Saxo-Daten." });
    const v = d.verlauf;
    const reihen = [
        { name: "Depot", punkte: v.depot.map((p) => ({ d: p.datum, v: p.index / 100 - 1 })) },
        { name: "Welt (gleiche Zahlungen)", punkte: v.welt.map((p) => ({ d: p.datum, v: p.wert / (v.welt[0]?.wert || 1) - 1 })) },
        { name: "Kern 2× USA", punkte: v.kern.map((p) => ({ d: p.datum, v: p.wert / (v.kern[0]?.wert || 1) - 1 })) },
    ];
    const liste = d.positionen.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "gv" ? b.gv_chf - a.gv_chf : Math.abs(b.engagement_chf) - Math.abs(a.engagement_chf));
    const gvChf = d.positionen.reduce((n, p) => n + (p.gv_chf || 0), 0);
    const maxGewicht = Math.max(0.0001, ...d.positionen.map((p) => Math.abs(p.gewicht || 0)));
    return (_jsxs("div", { children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Depot" }), _jsxs("span", { class: "meta", children: ["Saxo-Stand ", datum(d.stand)] })] }), _jsxs("section", { class: "depot-kopf", "aria-label": "Depot in einer Zahl", children: [_jsx("span", { class: "kapital", children: "Depotwert mit Cash" }), _jsx("div", { class: "depot-wert", children: chf(d.depotwert_chf) }), _jsx("p", { class: "depot-satz", children: v.differenz_chf.welt == null ? "Der Vergleich mit dem Welt-ETF folgt nach dem nächsten Abendlauf."
                            : _jsxs(_Fragment, { children: [_jsx(Betrag, { x: v.differenz_chf.welt }), " gegen ein Schattendepot im Welt-ETF seit ", datum(v.seit), ", offene Gewinne und Verluste ", _jsx(Betrag, { x: gvChf }), "."] }) }), _jsxs("ul", { class: "nebenzahlen", children: [_jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Engagement" }), chf(d.engagement_chf)] }), _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Hebel" }), d.hebel == null ? "–" : d.hebel.toLocaleString("de-CH", { maximumFractionDigits: 2 }) + "×"] }), _jsxs("li", { children: [_jsx("span", { class: "kapital", children: "Cash" }), chf(d.cash_chf), " ", _jsx("span", { class: "meta", children: anteil(d.cash_quote) })] })] }), breit ? _jsx(DepotKarte, { positionen: d.positionen, oeffnen: setPos }) : _jsx(Gewichtsband, { positionen: d.positionen, cash: d.cash_quote })] }), _jsxs("section", { class: "abstand-gross", "aria-labelledby": "pos-titel", children: [_jsxs("div", { class: "zeile", children: [_jsx("h2", { id: "pos-titel", class: "abschnitt-titel", children: "Positionen" }), _jsxs("button", { class: "knopf leise klein", onClick: () => order({ symbol: "", name: "" }), children: [_jsx(Zeichen, { n: "order" }), "Ordermaske"] })] }), _jsx(Segmente, { etikett: "Positionen sortieren nach", wert: sort, setzen: setSort, optionen: [["gewicht", "Gewicht"], ["gv", "Gewinn/Verlust"], ["name", "Name"]] }), _jsx("ul", { class: "positionen", children: liste.map((p) => {
                            const c = callZu(daten.calls, p);
                            return (_jsx("li", { children: _jsxs("button", { class: "pos-zeile", onClick: () => setPos(p), children: [_jsxs("span", { class: "pos-name", children: [_jsx("b", { children: p.name }), _jsxs("span", { class: "meta", children: [p.art, p.hebel !== 1 ? ` ${p.hebel}×` : "", " \u00B7 ", p.thema, c ? ` · ${c.id}` : ""] })] }), _jsxs("span", { class: "pos-gewicht", children: [_jsx("span", { class: "spur", "aria-hidden": "true", children: _jsx("span", { style: `width:${(Math.abs(p.gewicht || 0) / maxGewicht * 100).toFixed(1)}%` }) }), _jsx("span", { class: "meta", children: anteil(p.gewicht) })] }), _jsx("span", { class: "pos-wert meta", children: chf(p.wert_chf) }), _jsxs("span", { class: "pos-gv", children: [_jsx(Betrag, { x: p.gv_chf }), _jsx("span", { class: "meta", children: p.gv_pct == null ? "" : _jsx(Veraenderung, { x: p.gv_pct / 100 }) })] })] }) }, p.saxo));
                        }) })] }), _jsxs("div", { class: "raster zwei abstand-gross", children: [_jsxs("section", { class: "karte", "aria-label": "Verlauf gegen Welt und Kern", children: [_jsx(Diagramm, { titel: `Seit ${datum(v.seit)}, in CHF`, reihen: reihen, flaeche: [0, 1], beschreibung: "Zeitgewichtete Rendite des Depots gegen zwei Schattendepots mit denselben Ein- und Auszahlungen: Welt-ETF und Kern (2\u00D7 MSCI USA)." }), _jsxs("p", { class: "meta", children: ["Mehrwert gegen\u00FCber dem Schattendepot Welt ", chfDiff(v.differenz_chf.welt), ", gegen\u00FCber dem Kern ", chfDiff(v.differenz_chf.kern), "."] })] }), _jsxs("section", { class: "karte", "aria-labelledby": "aufteilung", children: [_jsxs("div", { class: "zeile", children: [_jsx("h2", { id: "aufteilung", class: "abschnitt-titel", children: "Aufteilung" }), _jsx("span", { class: "meta", children: d.anzahl > 5 ? `Grösste 5: ${anteil(d.top5_gewicht)}` : `${d.anzahl} Positionen` })] }), _jsx(Segmente, { etikett: "Aufteilung nach", wert: sicht, setzen: setSicht, optionen: [["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"], ["topf", "Topf"]] }), _jsx("div", { class: "abstand-o", children: _jsx(Gewichte, { teile: d.nach[sicht], beschriftung: `Gewichte nach ${sicht}` }) }), _jsx("p", { class: "meta", children: "Gewicht = wirtschaftliches Engagement am Depotwert (CFD mit Engagement, gehebelte ETFs mal Hebel). \u00DCber 100 % schraffiert." })] })] }), _jsx(Anfragen, {}), pos && _jsx(PositionBlatt, { p: pos, zu: () => setPos(null) })] }));
}
function Gewichtsband({ positionen, cash }) {
    const teile = positionen.filter((p) => (p.gewicht || 0) > 0).sort((a, b) => (b.gewicht || 0) - (a.gewicht || 0));
    const summe = teile.reduce((n, p) => n + (p.gewicht || 0), 0), c = Math.max(0, cash || 0);
    const total = Math.max(1, summe + c);
    return (_jsxs("figure", { class: "gewichtsband", children: [_jsxs("div", { class: "band", role: "img", "aria-label": `Engagement ${anteil(summe)} des Depots in ${teile.length} Positionen, Cash ${anteil(c)}.`, children: [teile.map((p, i) => _jsx("span", { class: `b${i % 3}`, style: `width:${((p.gewicht || 0) / total * 100).toFixed(2)}%`, title: `${p.name}: ${anteil(p.gewicht)}` }, p.saxo)), c > 0 && _jsx("span", { class: "cash", style: `width:${(c / total * 100).toFixed(2)}%`, title: `Cash: ${anteil(c)}` })] }), _jsxs("figcaption", { class: "meta", children: [_jsxs("span", { children: ["Positionen ", anteil(summe)] }), _jsxs("span", { children: ["Cash ", anteil(c)] })] })] }));
}
function useBreit() {
    const q = "(min-width: 64rem)";
    const [b, setB] = useState(() => matchMedia(q).matches);
    useEffect(() => { const m = matchMedia(q); const f = () => setB(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
    return b;
}
function Betrag({ x }) {
    return _jsx("span", { class: x == null || Math.abs(x) < 0.5 ? undefined : x > 0 ? "zahl-plus" : "zahl-minus", children: chfDiff(x) });
}
function callZu(calls, p) {
    const k = (x) => x.split(/[.:]/)[0].toUpperCase();
    return calls.slice().reverse().find((c) => p.yahoo ? c.symbol === p.yahoo : k(c.symbol) === k(p.saxo));
}
function PositionBlatt({ p, zu }) {
    const { daten, order, setzeDaten } = useApp();
    const [thema, setThema] = useState(p.thema);
    const [gespeichert, setGespeichert] = useState("");
    const c = callZu(daten.calls, p);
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
    return (_jsxs(Blatt, { titel: p.name, zu: zu, children: [_jsxs("div", { class: "kennzahlen", children: [_jsx(Kennzahl, { wert: chf(p.wert_chf), etikett: "Wert", zusatz: `${p.menge} Stück zu ${kurs(p.kurs, p.waehrung)}` }), _jsx(Kennzahl, { wert: _jsx(Betrag, { x: p.gv_chf }), etikett: "Gewinn/Verlust", zusatz: _jsxs(_Fragment, { children: [p.gv_pct == null ? "" : _jsx(Veraenderung, { x: p.gv_pct / 100 }), " Einstand ", chf(p.einstand_chf)] }) }), _jsx(Kennzahl, { wert: anteil(p.gewicht), etikett: "Gewicht", zusatz: `Engagement ${chf(p.engagement_chf)}` }), _jsx(Kennzahl, { wert: p.seit ? datum(p.seit) : "–", etikett: "im Bestand seit" })] }), p.seit && _jsxs("p", { class: "lese klein abstand-o", children: ["Seit dem ersten Kauf: Welt ", _jsx(Veraenderung, { x: p.welt_seit_kauf }), p.benchmark ? _jsxs(_Fragment, { children: [", Thema ", p.benchmark, " ", _jsx(Veraenderung, { x: p.thema_seit_kauf })] }) : "", "."] }), c && _jsx("p", { class: "abstand-o", children: _jsxs("a", { href: `#/call/${c.id}`, onClick: zu, children: ["Zum Call ", c.id, " der Redaktion (", c.art === "kauf" ? "Kauf" : "Warnung", ", ", offen(c) ? "offen" : "abgeschlossen", ")"] }) }), _jsxs("label", { class: "feld abstand-o", children: ["Thema dieser Position", _jsx("input", { value: thema, onInput: (e) => setThema(e.target.value), maxLength: 60 })] }), _jsxs("div", { class: "knopfreihe", children: [_jsx("button", { class: "knopf", onClick: () => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }, children: "Verkauf rechnen" }), _jsx("button", { class: "knopf leise", onClick: speichern, disabled: !p.yahoo || thema === p.thema, children: "Thema speichern" })] }), gespeichert && _jsx("p", { class: "meta", role: "status", children: gespeichert })] }));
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
    return (_jsxs(Klapp, { titel: "Anfrage-Analyse", klasse: "abstand-gross", vorschau: daten.anfragen.length ? `${daten.anfragen.length} ${daten.anfragen.length === 1 ? "Anfrage" : "Anfragen"}${inArbeit ? `, ${inArbeit} in Arbeit` : ""}` : "Einen Titel im Reinraum prüfen lassen", children: [_jsx("p", { class: "meta", children: "Eine eigene Instanz pr\u00FCft einen Titel im Reinraum: Sie erf\u00E4hrt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie." }), _jsxs("form", { onSubmit: stellen, class: "reihe", "aria-label": "Anfrage stellen", children: [_jsxs("label", { class: "feld", children: [_jsx("span", { class: "unsichtbar", children: "Symbol" }), _jsx("input", { placeholder: "Symbol, z. B. NOVN.SW", value: symbol, onInput: (e) => setSymbol(e.target.value) })] }), _jsx("button", { class: "knopf", type: "submit", children: "Anfragen" })] }), fehler && _jsx("p", { class: "fehler-text", role: "alert", children: fehler }), daten.anfragen.length > 0 && (_jsx("ul", { class: "liste-schlicht", children: daten.anfragen.map((x) => {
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
