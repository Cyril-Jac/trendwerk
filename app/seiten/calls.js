import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from "preact/hooks";
import { ausgabeName, offen, useApp } from "../kontext.js";
import { AUSF, ausfuehrungText, datum, GRUND, HALTUNG, kurs, laenge, pct, quellen, ZUSTAND } from "../format.js";
import { fakten as faktenLaden, kurse as kurseLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Diagramm, Kurschart } from "../diagramm.js";
import { Art, Haltungsmarke, Hinweis, Kennzahl, Kursleiter, Leer, Merkmale, Segmente, Veraenderung, Zeichen, Zeitleiste } from "../ui.js";
import { CallEintrag, Quellen } from "./zeitung.js";
import { indexReihe } from "../rechnen.js";
export function Calls() {
    const { daten } = useApp();
    const [f, setF] = useState("offen");
    const liste = daten.calls.slice().reverse().filter((c) => f === "alle" ? true : f === "offen" ? offen(c) : !offen(c));
    const n = { offen: daten.calls.filter(offen).length, abgeschlossen: daten.calls.filter((c) => !offen(c)).length };
    return (_jsxs("div", { class: "spalte", children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Calls" }), _jsxs("span", { class: "meta", children: [daten.calls.length, " insgesamt"] })] }), _jsx(Segmente, { etikett: "Calls filtern", wert: f, setzen: setF, optionen: [["offen", `Offen (${n.offen})`], ["abgeschlossen", `Erledigt (${n.abgeschlossen})`], ["alle", "Alle"]] }), liste.length ? _jsx("ul", { class: "call-liste abstand-o", children: liste.map((c) => _jsx("li", { children: _jsx(CallEintrag, { c: c }) }, c.id)) })
                : _jsx(Leer, { titel: f === "offen" ? "Keine offenen Calls." : "Noch nichts erledigt.", children: f === "offen" ? "Die Redaktion kauft nur, wenn es Sinn ergibt. Neue Calls erscheinen in der Zeitung." : "Abgeschlossene, nicht ausgeführte und verfallene Calls erscheinen hier." })] }));
}
export function CallSeite({ id }) {
    const { daten, chat, order } = useApp();
    const c = daten.calls.find((x) => x.id === id);
    const [quelle, setQuelle] = useState(null);
    const [faktKarte, setFaktKarte] = useState(new Map());
    const [verlauf, setVerlauf] = useState(null);
    const mitStufen = !!c && c.art === "kauf" && (c.stand?.stopp ?? c.ausstieg.stopp ?? c.stand?.ziel ?? c.ausstieg.kursziel) != null;
    const [sicht, setSicht] = useState(mitStufen ? "kurs" : "vergleich");
    const belege = useMemo(() => c ? belegliste([c.these, c.scheitern, c.ausstieg.plan, ...c.ereignisse.map((e) => String(e.daten?.begruendung || ""))]) : null, [id]);
    useEffect(() => {
        if (!c)
            return;
        const ids = [...new Set([...c.fakten, ...(belege?.reihenfolge || []).filter((x) => x.startsWith("F-"))])];
        faktenLaden(ids).then(setFaktKarte).catch(() => { });
        verlaufLaden(c).then(setVerlauf).catch(() => setVerlauf({ reihen: [], zeilen: [] }));
    }, [id]);
    if (!c)
        return _jsx(Leer, { titel: "Diesen Call gibt es nicht.", children: _jsx("a", { href: "#/calls", children: "Zu allen Calls" }) });
    const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung;
    const haltungen = c.ereignisse.filter((x) => x.art === "haltung");
    const alleBelege = [...new Set([...(belege?.reihenfolge || []), ...c.fakten])];
    const fertig = e?.art === "realisiert";
    const kaufbar = c.art === "kauf" && offen(c);
    const stufen = [];
    const stopp = s?.stopp ?? c.ausstieg.stopp, ziel = s?.ziel ?? c.ausstieg.kursziel;
    if (ziel != null && c.art === "kauf")
        stufen.push({ wert: ziel, name: "Ziel", art: "ziel" });
    if (s?.einstieg)
        stufen.push({ wert: s.einstieg.kurs, name: "Einstieg", art: "ein" });
    else if (a.typ === "limit" && a.limit != null)
        stufen.push({ wert: a.limit, name: "Limit", art: "limit" });
    if (s?.ausstieg)
        stufen.push({ wert: s.ausstieg.kurs, name: "Ausstieg", art: "aus" });
    if (stopp != null && c.art === "kauf")
        stufen.push({ wert: stopp, name: "Stopp", art: "stopp" });
    const marken = [{ d: c.veroeffentlicht_at.slice(0, 10), text: `Veröffentlicht in ${ausgabeName(daten, c.ausgabe_id)}` }];
    if (s?.einstieg)
        marken.push({ d: s.einstieg.datum, text: `Einstieg zu ${kurs(s.einstieg.kurs, c.waehrung)}`, art: "ein" });
    for (const h of haltungen) {
        const ag = daten.ausgaben.find((x) => x.id === h.ausgabe_id);
        if (ag)
            marken.push({ d: ag.veroeffentlicht_at.slice(0, 10), text: `${ausgabeName(daten, ag.id)}: ${HALTUNG[String(h.daten.haltung)] || String(h.daten.haltung)}` });
    }
    if (s?.ausstieg)
        marken.push({ d: s.ausstieg.datum, text: `Ausstieg zu ${kurs(s.ausstieg.kurs, c.waehrung)}`, art: "aus" });
    return (_jsxs("div", { class: "spalte", children: [_jsx("p", { children: _jsx("a", { href: "#/calls", class: "meta", children: "Alle Calls" }) }), _jsxs("header", { class: "abschnitt", children: [_jsxs("div", { class: "etiketten", children: [_jsx(Art, { art: c.art }), _jsx("span", { class: "marke", children: ZUSTAND[s?.zustand || "wartet"] })] }), _jsx("h1", { class: `titel-name ${laenge(c.name)}`, children: c.name }), _jsxs("p", { class: "meta", children: [c.symbol, " \u00B7 ", c.id, " \u00B7 ver\u00F6ffentlicht ", datum(c.veroeffentlicht_at), " in ", _jsx("a", { class: "ganz", href: `#/ausgabe/${c.ausgabe_id}`, children: ausgabeName(daten, c.ausgabe_id) })] }), _jsx(Merkmale, { c: c }), _jsx(Kursleiter, { c: c })] }), _jsx("section", { class: "karte", "aria-label": "Ergebnis", children: e && c.art === "kauf" ? (_jsxs("div", { class: "kennzahlen", children: [_jsx(Kennzahl, { gross: true, wert: _jsx(Veraenderung, { x: e.netto_chf ?? e.brutto_chf }), etikett: "Ergebnis in CHF", zusatz: fertig ? "realisiert, nach Kosten" : "nach Kosten" }), _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: e.relativ_welt }), etikett: "Gegen die Welt", zusatz: "Vorsprung" }), _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: e.relativ_thema }), etikett: "Gegen das Thema", zusatz: c.benchmark_thema }), _jsx(Kennzahl, { wert: `${e.tage} Tage`, etikett: "Laufzeit", zusatz: fertig ? `bis ${datum(e.bis)}` : `Stand ${datum(e.bis)}` })] })) : e ? (_jsxs("div", { class: "kennzahlen", children: [_jsx(Kennzahl, { gross: true, wert: _jsx(Veraenderung, { x: e.relativ_welt }), etikett: `Warnung ${fertig ? "lag" : "liegt"} ${(e.relativ_welt ?? 0) >= 0 ? "richtig" : "falsch"}`, zusatz: "Vorsprung gegen die Welt" }), _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: e.relativ_thema }), etikett: "Gegen das Thema", zusatz: c.benchmark_thema }), _jsx(Kennzahl, { wert: _jsx(Veraenderung, { x: e.brutto_chf, neutral: true }), etikett: "Titel in CHF" }), _jsx(Kennzahl, { wert: `${e.tage} Tage`, etikett: "Laufzeit", zusatz: fertig ? `bis ${datum(e.bis)}` : `Stand ${datum(e.bis)}` })] })) : s?.verpasst ? (_jsxs(Hinweis, { children: [s.zustand === "order_offen" ? "Order noch nicht ausgeführt." : "Nicht ausgeführt.", " Ein Kauf zur ersten Er\u00F6ffnung h\u00E4tte bis ", datum(s.verpasst.bis), " ", _jsx(Veraenderung, { x: s.verpasst.instrument, neutral: true }), " gebracht, gegen die Welt ", _jsx(Veraenderung, { x: s.verpasst.relativ_welt, neutral: true }), ". Das z\u00E4hlt nicht als Ergebnis."] })) : _jsx("p", { class: "meta", children: s ? `Noch kein Ergebnis: ${ZUSTAND[s.zustand]}.` : "Die erste Bewertung folgt nach dem nächsten Börsenschluss." }) }), _jsxs("div", { class: "aktionen", children: [kaufbar && _jsxs("button", { class: "knopf", onClick: () => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: a.typ === "limit" ? a.limit : null }), children: [_jsx(Zeichen, { n: "order" }), "Order vorbereiten"] }), _jsxs("button", { class: `knopf leise${kaufbar ? " nur-zeichen" : ""}`, onClick: () => chat({ art: "call", id: c.id, titel: c.name }), "aria-label": "Frage zu diesem Call", title: "Frage zu diesem Call", children: [_jsx(Zeichen, { n: "frage" }), _jsx("span", { children: "Frage zu diesem Call" })] })] }), _jsxs("section", { class: "abschnitt abstand-o", "aria-label": "Verlauf", children: [_jsx(Segmente, { etikett: "Ansicht des Verlaufs", wert: sicht, setzen: setSicht, optionen: [["kurs", mitStufen ? "Kurs, Stopp, Ziel" : "Kurs"], ["vergleich", "Gegen Welt und Thema"]] }), _jsx("div", { class: "abstand-o", children: verlauf === null ? _jsx("p", { class: "meta", children: "Kurse werden geladen." })
                            : sicht === "kurs" ? _jsx(Kurschart, { titel: `${c.name}, Tageskurse in ${c.waehrung || "Originalwährung"}`, zeilen: verlauf.zeilen, stufen: stufen, marken: marken, waehrung: c.waehrung })
                                : _jsx(Diagramm, { titel: s?.einstieg ? `Seit dem Einstieg am ${datum(s.einstieg.datum)}, in CHF` : "Seit der Veröffentlichung, in CHF", reihen: verlauf.reihen, flaeche: c.art === "warnung" ? [2, 0] : [0, 2], flaecheText: c.art === "warnung" ? "Warnung liegt richtig (grün) oder falsch (rot)" : undefined, marken: marken, beschreibung: `${c.name} gegen den Welt-ETF und den Themen-ETF ${c.benchmark_thema}, Veränderung in Prozent, in Franken. ${c.art === "warnung" ? "Grün: Titel schwächer als die Welt, die Warnung liegt richtig." : "Grün: Vorsprung gegen die Welt, rot: Rückstand."}` }) })] }), _jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "These" }), belege && _jsx(Text, { text: c.these, belege: belege, oeffnen: setQuelle })] }), _jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Fahrplan" }), _jsx("p", { class: "meta", children: "Ob ein Punkt eingetreten ist, urteilt der Faktenpr\u00FCfer, nicht der Autor." }), _jsx(Zeitleiste, { c: c, ausgabeName: ausgabeName(daten, c.ausgabe_id) })] }), _jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Ausf\u00FChrung und Ausstieg" }), _jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsx("table", { children: _jsxs("tbody", { children: [_jsxs("tr", { children: [_jsx("th", { children: "Ausf\u00FChrung" }), _jsxs("td", { children: [a.typ === "limit" ? "" : `${AUSF[a.typ]}: `, ausfuehrungText(a, c.waehrung)] })] }), _jsxs("tr", { children: [_jsx("th", { children: "Einstieg" }), _jsx("td", { children: s?.einstieg ? `${kurs(s.einstieg.kurs, c.waehrung)} am ${datum(s.einstieg.datum)} (${s.einstieg.art === "grenze" ? "zur Grenze" : "zur Eröffnung"})` : ZUSTAND[s?.zustand || "wartet"] })] }), s?.letzter && !s.ausstieg && _jsxs("tr", { children: [_jsx("th", { children: "Schluss" }), _jsxs("td", { children: [kurs(s.letzter.kurs, c.waehrung), " am ", datum(s.letzter.datum)] })] }), _jsxs("tr", { children: [_jsx("th", { children: "Stopp" }), _jsx("td", { children: kurs(s?.stopp ?? c.ausstieg.stopp, c.waehrung) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Ziel" }), _jsx("td", { children: kurs(s?.ziel ?? c.ausstieg.kursziel, c.waehrung) })] }), _jsxs("tr", { children: [_jsx("th", { children: "Horizont" }), _jsx("td", { children: datum(s?.horizont_bis || c.horizont_bis) })] }), s?.ausstieg && _jsxs("tr", { children: [_jsx("th", { children: "Ausstieg" }), _jsxs("td", { children: [kurs(s.ausstieg.kurs, c.waehrung), " am ", datum(s.ausstieg.datum), ": ", GRUND[s.ausstieg.grund] || s.ausstieg.grund] })] }), s?.ausstieg_beschlossen && _jsxs("tr", { children: [_jsx("th", { children: "Ausstieg" }), _jsx("td", { children: "beschlossen, zur n\u00E4chsten Er\u00F6ffnung" })] }), _jsxs("tr", { children: [_jsx("th", { children: "Vergleich" }), _jsxs("td", { children: ["Welt ", c.benchmark_welt, ", Thema ", c.benchmark_thema] })] })] }) }) }), _jsx("div", { class: "abstand-o", children: belege && _jsx(Text, { text: c.ausstieg.plan, belege: belege, oeffnen: setQuelle }) }), (c.ausstieg.signale || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { class: "kapital", children: "Ausstiegssignale" }), _jsx("ul", { class: "lese klein", children: c.ausstieg.signale.map((x, i) => _jsx("li", { children: x }, i)) })] })] }), _jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Wie der Call scheitern k\u00F6nnte" }), belege && _jsx(Text, { text: c.scheitern, belege: belege, oeffnen: setQuelle })] }), s && s.horizonte.length > 0 && (_jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Prognoseg\u00FCte nach Horizont" }), _jsx("p", { class: "meta", children: "Kaufen und halten ab Einstieg, vor Kosten, in CHF." }), _jsx("div", { class: "tabelle-huelle", tabIndex: 0, role: "region", "aria-label": "Tabelle, seitlich verschiebbar", children: _jsxs("table", { class: "kompakt", children: [_jsx("caption", { class: "unsichtbar", children: "Rendite des Titels, der Welt und des Themas je Horizont und Vorsprung gegen die Welt" }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Horizont" }), _jsx("th", { class: "n", children: "Titel" }), _jsx("th", { class: "n", children: "Welt" }), _jsx("th", { class: "n", children: "Thema" }), _jsx("th", { class: "n", children: "Vorsprung" })] }) }), _jsx("tbody", { children: s.horizonte.map((h) => _jsxs("tr", { children: [_jsx("td", { class: "k", children: h.h.replace("M", " Mt.") }), h.offen ? _jsxs("td", { colSpan: 4, class: "meta", children: ["ab ", datum(h.bis)] }) : _jsxs(_Fragment, { children: [_jsx("td", { class: "n", children: pct(h.instrument) }), _jsx("td", { class: "n", children: pct(h.welt) }), _jsx("td", { class: "n", children: pct(h.thema) }), _jsx("td", { class: "n", children: _jsx(Veraenderung, { x: h.relativ_welt }) })] })] }, h.h)) })] }) })] })), s?.vierfeld && (_jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Vierfeld" }), _jsxs("p", { class: "lese klein", children: ["Kurs ", _jsx("strong", { children: s.vierfeld.kurs }), ", Begr\u00FCndung ", _jsx("strong", { children: s.vierfeld.begruendung ?? "ohne Urteil" }), s.vierfeld.feld && ` – ${{ treffer: "Treffer", glueck: "Glück", pech: "Pech", fehler: "Fehler" }[s.vierfeld.feld]}`, "."] })] })), haltungen.length > 0 && (_jsxs("section", { class: "abschnitt", children: [_jsx("h2", { children: "Haltungen der Redaktion" }), _jsx("ul", { class: "liste-schlicht", children: haltungen.slice().reverse().map((h) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("a", { href: `#/ausgabe/${h.ausgabe_id}`, class: "meta", children: ausgabeName(daten, String(h.ausgabe_id)) }), _jsx(Haltungsmarke, { h: String(h.daten.haltung), text: HALTUNG[String(h.daten.haltung)] || String(h.daten.haltung) })] }), belege && _jsx(Text, { text: String(h.daten.begruendung || ""), belege: belege, oeffnen: setQuelle })] }, h.id))) })] })), alleBelege.length > 0 && _jsx("button", { class: "knopf leise", onClick: () => setQuelle(alleBelege[0]), children: quellen(alleBelege.length) }), quelle && _jsx(Quellen, { belege: alleBelege, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
}
async function verlaufLaden(c) {
    const ab = c.stand?.einstieg?.datum || c.stand?.hypothese?.datum || c.veroeffentlicht_at.slice(0, 10);
    const fxSym = (w) => (!w || w === "CHF" ? null : `${w}CHF=X`);
    const symbole = [c.symbol, c.benchmark_welt, c.benchmark_thema];
    const vor = new Date(Date.parse(ab + "T12:00:00Z") - 45 * 864e5).toISOString().slice(0, 10);
    const [k, kv] = await Promise.all([kurseLaden(symbole, ab), kurseLaden([c.symbol], vor)]);
    const waehrungen = new Set(symbole.map((s) => k[s]?.[0]?.waehrung).filter(Boolean));
    const fx = await kurseLaden([...waehrungen].map(fxSym).filter(Boolean), ab);
    const umrechnen = (z) => {
        const w = z[0]?.waehrung, f = fxSym(w) ? fx[fxSym(w)] || [] : [];
        let j = 0, letzter = f[0]?.schluss || 1;
        return z.map((x) => { while (j < f.length && f[j].datum <= x.datum)
            letzter = f[j++].schluss; return { d: x.datum, c: x.schluss, fx: w === "CHF" || !fxSym(w) ? 1 : letzter }; });
    };
    return { zeilen: kv[c.symbol] || [], reihen: [
            { name: c.name, punkte: indexReihe(umrechnen(k[c.symbol] || []), ab) },
            { name: `Thema ${c.benchmark_thema}`, punkte: indexReihe(umrechnen(k[c.benchmark_thema] || []), ab) },
            { name: "Welt", punkte: indexReihe(umrechnen(k[c.benchmark_welt] || []), ab) },
        ] };
}
