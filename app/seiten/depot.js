import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
// Depot ohne KI: Wert, Engagement und Hebel, Verlauf gegen Welt und Kern (Schattendepots mit denselben Ein- und Auszahlungen),
// Aufteilung nach Thema, Region, Währung, Art und Topf, Positionen, Ordermaske und Anfrage-Analysen.
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, useApp } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, kurs, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm } from "../diagramm.js";
import { Blatt, Gewichte, Hinweis, Kennzahl, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
export function Depot() {
    const { daten, order } = useApp();
    const d = depotVon(daten);
    const [sicht, setSicht] = useState("thema");
    const [sort, setSort] = useState("gewicht");
    const [pos, setPos] = useState(null);
    if (!d)
        return _jsx(Leer, { titel: "Die Depot-Sicht entsteht nach dem n\u00E4chsten Abendlauf.", children: "Sie rechnet nach US-B\u00F6rsenschluss aus den Saxo-Daten." });
    const v = d.verlauf;
    const reihen = [
        { name: "Depot", punkte: v.depot.map((p) => ({ d: p.datum, v: p.index / 100 - 1 })) },
        { name: "Welt (gleiche Zahlungen)", punkte: v.welt.map((p) => ({ d: p.datum, v: p.wert / (v.welt[0]?.wert || 1) - 1 })) },
        { name: "Kern 2× USA", punkte: v.kern.map((p) => ({ d: p.datum, v: p.wert / (v.kern[0]?.wert || 1) - 1 })) },
    ];
    const liste = d.positionen.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "gv" ? (b.gv_pct ?? -1e9) - (a.gv_pct ?? -1e9) : Math.abs(b.engagement_chf) - Math.abs(a.engagement_chf));
    const th = (s, t, n = true) => (_jsx("th", { class: n ? "n" : "", "aria-sort": sort === s ? "descending" : "none", children: _jsxs("button", { onClick: () => setSort(s), children: [t, sort === s ? " ▾" : ""] }) }));
    return (_jsxs("div", { children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Depot" }), _jsxs("span", { class: "meta", children: ["Saxo-Stand ", datum(d.stand)] })] }), _jsx("section", { class: "karte", children: _jsxs("div", { class: "kennzahlen", children: [_jsx(Kennzahl, { gross: true, wert: chf(d.depotwert_chf), etikett: "Depotwert mit Cash" }), _jsx(Kennzahl, { wert: chf(d.engagement_chf), etikett: "wirtschaftliches Engagement" }), _jsx(Kennzahl, { wert: d.hebel == null ? "–" : `${d.hebel.toLocaleString("de-CH", { maximumFractionDigits: 2 })}×`, etikett: "Hebel (Engagement / Depotwert)" }), _jsx(Kennzahl, { wert: anteil(d.cash_quote), etikett: `Cash ${chf(d.cash_chf)}` })] }) }), _jsxs("div", { class: "raster zwei", style: "margin-top:12px", children: [_jsxs("section", { class: "karte", "aria-label": "Verlauf gegen Welt und Kern", children: [_jsx(Diagramm, { titel: `Seit ${datum(v.seit)}, in CHF`, reihen: reihen, beschreibung: "Zeitgewichtete Rendite des Depots gegen zwei Schattendepots mit denselben Ein- und Auszahlungen: Welt-ETF und Kern (2\u00D7 MSCI USA)." }), _jsxs("p", { class: "meta", style: "margin:10px 0 0", children: ["Mehrwert gegen\u00FCber dem Schattendepot Welt ", chfDiff(v.differenz_chf.welt), ", gegen\u00FCber dem Kern ", chfDiff(v.differenz_chf.kern), "."] })] }), _jsxs("section", { class: "karte", "aria-labelledby": "aufteilung", children: [_jsxs("div", { class: "zeile", style: "margin-bottom:12px", children: [_jsx("h2", { id: "aufteilung", style: "font-size:var(--t-h3)", children: "Aufteilung" }), _jsxs("span", { class: "meta", children: ["Top 5: ", anteil(d.top5_gewicht)] })] }), _jsx(Segmente, { etikett: "Aufteilung nach", wert: sicht, setzen: setSicht, optionen: [["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"], ["topf", "Topf"]] }), _jsx("div", { style: "margin-top:14px", children: _jsx(Gewichte, { teile: d.nach[sicht], beschriftung: `Gewichte nach ${sicht}` }) }), _jsx("p", { class: "meta", style: "margin:12px 0 0", children: "Gewicht = wirtschaftliches Engagement am Depotwert (CFD mit Engagement, gehebelte ETFs mal Hebel). \u00DCber 100 % schraffiert." })] })] }), _jsxs("section", { style: "margin-top:24px", "aria-labelledby": "pos-titel", children: [_jsxs("div", { class: "zeile", style: "margin-bottom:10px", children: [_jsx("h2", { id: "pos-titel", style: "font-size:var(--t-h3)", children: "Positionen" }), _jsxs("button", { class: "knopf leise", onClick: () => order({ symbol: "", name: "" }), children: [_jsx(Zeichen, { n: "order" }), "Ordermaske"] })] }), _jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { children: [_jsx("caption", { class: "unsichtbar", children: "Positionen mit Gewicht und Gewinn oder Verlust" }), _jsx("thead", { children: _jsxs("tr", { children: [th("name", "Position", false), th("gewicht", "Gewicht"), _jsx("th", { class: "n", children: "Wert" }), th("gv", "G/V")] }) }), _jsx("tbody", { children: liste.map((p) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx("button", { class: "knopf-text", style: "background:none;border:0;padding:0;color:var(--akzent);text-align:left;cursor:pointer;font:inherit;min-height:24px", onClick: () => setPos(p), children: p.name }), _jsxs("div", { class: "meta", children: [p.art, p.hebel !== 1 ? `, ${p.hebel}×` : "", ", ", p.thema] })] }), _jsx("td", { class: "n", children: anteil(p.gewicht) }), _jsx("td", { class: "n", children: chf(p.wert_chf) }), _jsx("td", { class: "n", children: p.gv_pct == null ? chf(p.gv_chf) : _jsx(Veraenderung, { x: p.gv_pct / 100 }) })] }, p.saxo))) })] }) })] }), _jsx(Anfragen, {}), pos && _jsx(PositionBlatt, { p: pos, zu: () => setPos(null) })] }));
}
function PositionBlatt({ p, zu }) {
    const { order, setzeDaten } = useApp();
    const [thema, setThema] = useState(p.thema);
    const [gespeichert, setGespeichert] = useState("");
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
    return (_jsxs(Blatt, { titel: p.name, zu: zu, children: [_jsxs("div", { class: "kennzahlen", children: [_jsx(Kennzahl, { wert: chf(p.wert_chf), etikett: `${p.menge} Stück zu ${kurs(p.kurs, p.waehrung)}` }), _jsx(Kennzahl, { wert: anteil(p.gewicht), etikett: `Gewicht, Engagement ${chf(p.engagement_chf)}` }), _jsx(Kennzahl, { wert: p.gv_pct == null ? chf(p.gv_chf) : _jsx(Veraenderung, { x: p.gv_pct / 100 }), etikett: `G/V, Einstand ${chf(p.einstand_chf)}` }), _jsx(Kennzahl, { wert: p.seit ? datum(p.seit) : "–", etikett: "im Bestand seit" })] }), p.seit && _jsxs("p", { class: "lese", style: "font-size:1rem;margin-top:16px", children: ["Seit dem ersten Kauf: Welt ", _jsx(Veraenderung, { x: p.welt_seit_kauf }), p.benchmark ? _jsxs(_Fragment, { children: [", Thema ", p.benchmark, " ", _jsx(Veraenderung, { x: p.thema_seit_kauf })] }) : "", "."] }), _jsxs("label", { class: "feld", style: "margin-top:12px", children: ["Thema dieser Position", _jsx("input", { value: thema, onInput: (e) => setThema(e.target.value), maxLength: 60 })] }), _jsxs("div", { class: "knopfreihe", children: [_jsx("button", { class: "knopf leise", onClick: speichern, disabled: !p.yahoo || thema === p.thema, children: "Thema speichern" }), _jsx("button", { class: "knopf", onClick: () => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }, children: "Verkauf rechnen" })] }), gespeichert && _jsx("p", { class: "meta", role: "status", children: gespeichert })] }));
}
// ------------------------------------------------------------------ Ordermaske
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
    return (_jsxs(Blatt, { titel: v.name ? `Order: ${v.name}` : "Ordermaske", zu: zu, children: [_jsxs("p", { class: "meta", style: "margin-top:0", children: ["Rechnet mit dem Saxo-Kostenmodell (", m.version, "). Die Order gibst du selbst bei Saxo ein."] }), _jsxs("div", { style: "display:grid;gap:12px", children: [!v.symbol && (_jsxs("label", { class: "feld", children: ["Symbol (Yahoo, z. B. NESN.SW)", _jsxs("span", { style: "display:flex;gap:8px", children: [_jsx("input", { value: symbol, onInput: (e) => setSymbol(e.target.value.trim().toUpperCase()), style: "flex:1" }), _jsx("button", { class: "knopf leise", onClick: () => holen(symbol), disabled: !symbol || laedt, children: "Kurs holen" })] })] })), _jsx(Segmente, { etikett: "Richtung", wert: richtung, setzen: setRichtung, optionen: [["kauf", "Kauf"], ["verkauf", "Verkauf"]] }), _jsxs("div", { style: "display:grid;grid-template-columns:1fr 1fr;gap:10px", children: [_jsxs("label", { class: "feld", children: [modus === "betrag" ? "Betrag in CHF" : "Stück", _jsx("input", { inputMode: "decimal", value: wert, onInput: (e) => setWert(e.target.value.replace(",", ".")) })] }), _jsxs("label", { class: "feld", children: ["Preis je St\u00FCck (", w, ")", _jsx("input", { inputMode: "decimal", value: preis, onInput: (e) => setPreis(e.target.value.replace(",", ".")) })] })] }), _jsx(Segmente, { etikett: "Eingabe als", wert: modus, setzen: setModus, optionen: [["betrag", "Betrag"], ["stueck", "Stück"]] }), info && _jsxs("p", { class: "meta", style: "margin:0", children: ["Letzter Schluss ", kurs(info.schluss, w), " am ", datum(info.datum), fx && w !== "CHF" ? `, 1 ${w} = ${fx.toFixed(4)} CHF` : "", ". Kein Echtzeitkurs."] }), laedt && _jsx("p", { class: "meta", role: "status", children: "Kurs wird geholt." }), fehler && _jsx(Hinweis, { achtung: true, children: fehler }), !fx && info && _jsxs(Hinweis, { achtung: true, children: ["F\u00FCr ", w, " fehlt ein Wechselkurs im Kostenmodell."] })] }), t && t.stueck > 0 && (_jsxs("div", { style: "margin-top:16px", children: [_jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { class: "kompakt", children: [_jsx("caption", { class: "unsichtbar", children: "St\u00FCckzahl, Kosten und neue Gewichte der Order" }), _jsxs("tbody", { children: [_jsxs("tr", { children: [_jsx("th", { children: "St\u00FCck" }), _jsx("td", { class: "n", children: _jsx("strong", { children: t.stueck }) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Kurswert" }), _jsxs("td", { class: "n", children: [kurs(t.kurswert, w), w !== "CHF" && _jsxs(_Fragment, { children: [_jsx("br", {}), chf(t.kurswertChf, 2)] })] })] }), _jsxs("tr", { children: [_jsxs("th", { children: ["Kommission", t.kosten.mindestgebuehr ? " (Mindestgebühr)" : ""] }), _jsx("td", { class: "n", children: chf(t.kosten.kommission, 2) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Umsatzabgabe" }), _jsx("td", { class: "n", children: chf(t.kosten.stempel, 2) })] }), t.kosten.wechsel > 0 && _jsxs("tr", { children: [_jsx("th", { children: "W\u00E4hrungswechsel" }), _jsx("td", { class: "n", children: chf(t.kosten.wechsel, 2) })] }), _jsxs("tr", { children: [_jsx("th", { children: richtung === "kauf" ? "Belastung total" : "Gutschrift total" }), _jsx("td", { class: "n", children: _jsx("strong", { children: chf(t.totalChf, 2) }) })] }), d && _jsxs("tr", { children: [_jsx("th", { children: "Cash danach" }), _jsx("td", { class: "n", children: chf(t.cashNachher) })] }), d && _jsxs("tr", { children: [_jsx("th", { children: "Gewicht der Position" }), _jsxs("td", { class: "n", children: [anteil(t.gewichtVorher), " auf ", anteil(t.gewichtNachher)] })] }), d && t.themaVorher != null && _jsxs("tr", { children: [_jsx("th", { children: "Gewicht des Themas" }), _jsxs("td", { class: "n", children: [anteil(t.themaVorher), " auf ", anteil(t.themaNachher)] })] })] })] }) }), t.hinweise.map((h, i) => _jsx("div", { style: "margin-top:8px", children: _jsx(Hinweis, { achtung: true, children: h }) }, i)), _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf", onClick: () => navigator.clipboard?.writeText(kopieText), children: "Order kopieren" }) })] })), t && t.stueck === 0 && t.hinweise.map((h, i) => _jsx("div", { style: "margin-top:12px", children: _jsx(Hinweis, { achtung: true, children: h }) }, i))] }));
}
// ------------------------------------------------------------------ Anfrage-Analysen (Reinraum)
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
    return (_jsxs("section", { style: "margin-top:32px", "aria-labelledby": "anfr", children: [_jsx("h2", { id: "anfr", style: "font-size:var(--t-h3)", children: "Anfrage-Analyse" }), _jsx("p", { class: "meta", style: "margin-top:4px", children: "Eine eigene Instanz pr\u00FCft einen Titel im Reinraum: Sie erf\u00E4hrt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie." }), _jsxs("form", { onSubmit: stellen, style: "display:flex;gap:8px;margin:12px 0", "aria-label": "Anfrage stellen", children: [_jsxs("label", { class: "feld", style: "flex:1", children: [_jsx("span", { class: "unsichtbar", children: "Symbol" }), _jsx("input", { placeholder: "Symbol, z. B. NOVN.SW", value: symbol, onInput: (e) => setSymbol(e.target.value) })] }), _jsx("button", { class: "knopf", type: "submit", children: "Anfragen" })] }), fehler && _jsx("p", { class: "fehler-text", role: "alert", children: fehler }), daten.anfragen.length > 0 && (_jsx("ul", { class: "liste-schlicht", children: daten.anfragen.map((x) => {
                    const st = daten.anfrage_stand[x.id];
                    return (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsxs("button", { style: "background:none;border:0;padding:0;font:inherit;color:var(--akzent);cursor:pointer;min-height:24px", onClick: () => setOffenId(x.id), disabled: x.status !== "fertig", children: [x.name || x.symbol, " ", _jsxs("span", { class: "meta", children: ["(", x.symbol, ")"] })] }), _jsx("span", { children: x.status === "offen" ? _jsx("span", { class: "meta", children: "in Arbeit" }) : x.status === "fehler" ? _jsx("span", { class: "meta", children: "nicht m\u00F6glich" })
                                            : _jsxs(_Fragment, { children: [_jsx("span", { class: "marke", children: { kauf: "Kauf", warnung: "Warnung", neutral: "neutral" }[x.prognose?.art || "neutral"] }), " ", st?.ergebnis && _jsx(Veraenderung, { x: st.ergebnis.relativ_welt })] }) })] }), _jsx("div", { class: "meta", children: x.status === "fertig" ? `fertig ${wann(x.beantwortet_at)}` : `gestellt ${wann(x.gestellt_at)}; Antwort mit der nächsten Auskunftsrunde` })] }, x.id));
                }) })), a && _jsx(AnfrageBlatt, { a: a, zu: () => setOffenId(null) })] }));
}
function AnfrageBlatt({ a, zu }) {
    const { daten } = useApp();
    const e = a.ergebnis || {}, p = a.prognose, st = daten.anfrage_stand[a.id];
    return (_jsxs(Blatt, { titel: `Analyse: ${a.name || a.symbol}`, zu: zu, children: [_jsxs("div", { class: "entscheid", children: [_jsx("span", { class: `entscheid-wort ${p?.art === "kauf" ? "ja" : "nein"}`, children: { kauf: "Kauf", warnung: "Warnung", neutral: "Neutral" }[p?.art || "neutral"] }), _jsxs("span", { class: "meta", children: ["bis ", datum(p?.horizont_bis), ", \u00DCberzeugung ", p?.ueberzeugung || "–", ", Fakten ", p?.faktenlage || "–"] })] }), e.kurz && _jsx("p", { class: "lead", style: "margin-top:0", children: e.kurz }), st?.ergebnis && _jsxs("p", { class: "meta", children: ["Seit ", datum(st.ergebnis.von), ": gegen die Welt ", _jsx(Veraenderung, { x: st.ergebnis.relativ_welt }), ", Ergebnis ", pct(st.ergebnis.netto_chf), "."] }), e.these && _jsxs(_Fragment, { children: [_jsx("h3", { style: "margin-top:16px", children: "These" }), _jsx("div", { class: "lese", style: "font-size:1rem", children: e.these.split(/\n{2,}/).map((x, i) => _jsx("p", { children: x }, i)) })] }), e.bewertung && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Bewertung" }), _jsx("p", { class: "lese", style: "font-size:1rem", children: e.bewertung })] }), e.risiken && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Risiken" }), _jsx("p", { class: "lese", style: "font-size:1rem", children: e.risiken })] }), (e.luecken || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { children: "L\u00FCcken" }), _jsx("ul", { class: "lese", style: "font-size:1rem", children: e.luecken.map((x, i) => _jsx("li", { children: x }, i)) })] }), (e.quellen || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { children: "Quellen" }), _jsx("ol", { class: "quellen", children: e.quellen.map((q, i) => _jsxs("li", { children: [_jsx("span", { class: "nr", children: i + 1 }), _jsxs("div", { class: "meta", children: [q.stufe && _jsxs("span", { class: `stufe ${q.stufe}`, children: ["Stufe ", q.stufe] }), " ", _jsx("a", { href: q.url, target: "_blank", rel: "noopener noreferrer", children: q.titel || q.url }), " ", datum(q.datum)] })] }, i)) })] })] }));
}
