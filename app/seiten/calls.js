import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from "preact/hooks";
import { ausgabeName, offen, useApp } from "../kontext.js";
import { AUSF, ausfuehrungText, datum, GRUND, HALTUNG, heuteIso, jetzt, kurs, laenge, pct, quellen, ZUSTAND } from "../format.js";
import { fakten as faktenLaden, kurse as kurseLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Diagramm, Kurschart } from "../diagramm.js";
import { Art, CallZeile, fahrplanStand, Haltungsmarke, Klapp, Kursleiter, Leer, Merkmale, NaechsterPunkt, Segmente, Veraenderung, Zeichen, Zeitleiste } from "../ui.js";
import { Quellen } from "./zeitung.js";
import { callsGesehen, hauptzahl, letzteHaltung, neueAntworten, urteilSatz } from "../lage.js";
import { saetze } from "../kapitel.js";
import { indexReihe } from "../rechnen.js";
function termine(d) {
    const heute = heuteIso();
    const t = [];
    for (const c of d.calls.filter(offen)) {
        if (c.stand?.zustand === "order_offen" && c.ausfuehrung.gueltig_bis)
            t.push({ d: c.ausfuehrung.gueltig_bis, was: `${c.name}: Order läuft ab`, id: c.id });
        for (const f of fahrplanStand(c))
            if (f.urteil === "offen" || f.urteil === "faellig")
                t.push({ d: f.erwartet_bis, was: `${c.name}: ${f.ereignis}`, id: c.id });
    }
    return t.filter((x) => x.d >= heute).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 4);
}
export function Calls() {
    const { daten } = useApp();
    const [f, setF] = useState("offen");
    const liste = daten.calls.slice().reverse().filter((c) => f === "offen" ? offen(c) : !offen(c));
    const n = { offen: daten.calls.filter(offen).length, abgeschlossen: daten.calls.filter((c) => !offen(c)).length };
    const neu = neueAntworten(daten.fragen);
    const tl = termine(daten);
    useEffect(() => { callsGesehen(jetzt().toISOString()); }, []);
    return (_jsxs("div", { class: "spalte", children: [_jsx("div", { class: "seitentitel", children: _jsx("h1", { children: "Calls" }) }), _jsx(Segmente, { etikett: "Calls filtern", wert: f, setzen: setF, optionen: [["offen", `Offen (${n.offen})`], ["abgeschlossen", `Abgeschlossen (${n.abgeschlossen})`]] }), liste.length ? _jsx("ul", { class: "call-liste abstand-o", children: liste.map((c) => _jsx("li", { children: _jsx(CallZeile, { c: c, neu: neu.has(`call:${c.id}`) }) }, c.id)) })
                : _jsx(Leer, { titel: f === "offen" ? "Keine offenen Calls." : "Noch nichts abgeschlossen.", children: f === "offen" ? "Die Redaktion kauft nur, wenn es Sinn ergibt. Neue Calls erscheinen in der Zeitung." : "Abgeschlossene, nicht ausgeführte und verfallene Calls erscheinen hier." }), f === "offen" && tl.length > 0 && (_jsxs("section", { class: "abstand-gross", "aria-labelledby": "termine-titel", children: [_jsx("h2", { id: "termine-titel", class: "abschnitt-titel", children: "N\u00E4chste Pr\u00FCfpunkte" }), _jsx("ul", { class: "zeilen termine", children: tl.map((x, i) => _jsxs("li", { children: [_jsx("span", { children: datum(x.d) }), _jsx("a", { href: `#/call/${x.id}`, children: x.was })] }, i)) })] }))] }));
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
    }, [id]);
    const verlaufHolen = () => { if (c && verlauf === null)
        verlaufLaden(c).then(setVerlauf).catch(() => setVerlauf({ reihen: [], zeilen: [] })); };
    if (!c)
        return _jsx(Leer, { titel: "Diesen Call gibt es nicht.", children: _jsx("a", { href: "#/calls", children: "Zu allen Calls" }) });
    const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung;
    const haltungen = c.ereignisse.filter((x) => x.art === "haltung");
    const alleBelege = [...new Set([...(belege?.reihenfolge || []), ...c.fakten])];
    const kaufbar = c.art === "kauf" && offen(c);
    const h = hauptzahl(c);
    const lh = letzteHaltung(c);
    const theseSaetze = saetze(c.these);
    const theseKurz = theseSaetze.slice(0, 2).join(" ");
    const fp = fahrplanStand(c);
    const fpOffen = fp.filter((f) => f.urteil === "offen" || f.urteil === "faellig").length;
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
    for (const x of haltungen) {
        const ag = daten.ausgaben.find((y) => y.id === x.ausgabe_id);
        if (ag)
            marken.push({ d: ag.veroeffentlicht_at.slice(0, 10), text: `${ausgabeName(daten, ag.id)}: ${HALTUNG[String(x.daten.haltung)] || String(x.daten.haltung)}` });
    }
    if (s?.ausstieg)
        marken.push({ d: s.ausstieg.datum, text: `Ausstieg zu ${kurs(s.ausstieg.kurs, c.waehrung)}`, art: "aus" });
    return (_jsxs("div", { class: "spalte call-seite", children: [_jsx("p", { children: _jsx("a", { href: "#/calls", class: "meta", children: "\u2190 Calls" }) }), _jsxs("header", { class: "abschnitt call-antwort", children: [_jsxs("p", { class: "meta", children: [_jsx(Art, { art: c.art }), ", ", ZUSTAND[s?.zustand || "wartet"]] }), _jsx("h1", { class: `titel-name ${laenge(c.name)}`, children: c.name }), _jsxs("p", { class: "meta", children: [c.symbol, ", aus ", _jsx("a", { class: "ganz", href: `#/ausgabe/${c.ausgabe_id}`, children: ausgabeName(daten, c.ausgabe_id) }), " vom ", datum(c.veroeffentlicht_at)] }), _jsxs("p", { class: "urteil-satz", children: [urteilSatz(c, lh?.ausgabe ? ausgabeName(daten, lh.ausgabe) : null), s?.ausstieg_beschlossen && " Ausstieg beschlossen, zur nächsten Eröffnung."] }), (e || h.text || s?.verpasst) && _jsxs("dl", { class: "zahlen-zeile", children: [e && _jsxs("div", { children: [_jsx("dt", { children: "Gegen die Welt" }), _jsx("dd", { children: _jsx(Veraenderung, { x: e.relativ_welt }) })] }), e && c.art === "kauf" && _jsxs("div", { children: [_jsx("dt", { children: e.art === "realisiert" ? "Ergebnis nach Kosten" : "Seit Einstieg, nach Kosten" }), _jsx("dd", { class: h.ton ? `zahl-${h.ton}` : undefined, children: h.text })] }), e && c.art === "warnung" && _jsxs("div", { children: [_jsx("dt", { children: e.art === "realisiert" ? "Titel bis zum Schluss" : "Titel seit der Warnung" }), _jsx("dd", { children: pct(e.brutto_chf) })] }), !e && h.text && _jsxs("div", { children: [_jsx("dt", { children: h.etikett.replace(/^./, (x) => x.toUpperCase()) }), _jsx("dd", { children: h.text })] }), !e && s?.verpasst && _jsxs("div", { children: [_jsx("dt", { children: "Entgangen, z\u00E4hlt nicht" }), _jsx("dd", { class: "leise", children: pct(s.verpasst.instrument) })] })] }), _jsx(Kursleiter, { c: c })] }), _jsxs("section", { class: "these-kurz", "aria-labelledby": "tk", children: [_jsx("h2", { id: "tk", class: "kapital", children: "These" }), _jsx("p", { class: "lese", children: theseKurz }), _jsx(NaechsterPunkt, { c: c }), _jsx(Merkmale, { c: c })] }), _jsxs("div", { class: "klapp-liste", children: [(theseSaetze.length > 2 || alleBelege.length > 0) && belege && _jsxs(Klapp, { titel: "These mit Belegen", vorschau: alleBelege.length ? `Ganzer Text, ${alleBelege.length === 1 ? "eine Quelle" : `${alleBelege.length} Quellen`}` : "Ganzer Text", children: [_jsx(Text, { text: c.these, belege: belege, oeffnen: setQuelle }), alleBelege.length > 0 && _jsx("button", { class: "knopf leise klein", onClick: () => setQuelle(alleBelege[0]), children: quellen(alleBelege.length) })] }), _jsxs(Klapp, { titel: "Kursverlauf", vorschau: mitStufen ? "Kurs, Stopp und Ziel; gegen Welt und Thema" : "gegen Welt und Thema", beimOeffnen: verlaufHolen, children: [_jsx(Segmente, { etikett: "Ansicht des Verlaufs", wert: sicht, setzen: setSicht, optionen: [["kurs", mitStufen ? "Kurs, Stopp, Ziel" : "Kurs"], ["vergleich", "Gegen Welt und Thema"]] }), _jsx("div", { class: "abstand-o", children: verlauf === null ? _jsx("p", { class: "meta", children: "Kurse werden geladen." })
                                    : sicht === "kurs" ? _jsx(Kurschart, { titel: `${c.name}, Tageskurse in ${c.waehrung || "Originalwährung"}`, zeilen: verlauf.zeilen, stufen: stufen, marken: marken, waehrung: c.waehrung })
                                        : _jsx(Diagramm, { titel: s?.einstieg ? `Seit dem Einstieg am ${datum(s.einstieg.datum)}, in CHF` : "Seit der Veröffentlichung, in CHF", reihen: verlauf.reihen, flaeche: c.art === "warnung" ? [2, 0] : [0, 2], flaecheText: c.art === "warnung" ? "Warnung liegt richtig (grün) oder falsch (rot)" : undefined, marken: marken, beschreibung: `${c.name} gegen den Welt-ETF und den Themen-ETF ${c.benchmark_thema}, Veränderung in Prozent, in Franken. ${c.art === "warnung" ? "Grün: Titel schwächer als die Welt, die Warnung liegt richtig." : "Grün: Vorsprung gegen die Welt, rot: Rückstand."}` }) })] }), _jsxs(Klapp, { titel: "Fahrplan", vorschau: fpOffen ? `${fpOffen} von ${fp.length} Punkten offen` : `${fp.length} ${fp.length === 1 ? "Punkt" : "Punkte"}, alle beurteilt`, children: [_jsx("p", { class: "meta", children: "Ob ein Punkt eingetreten ist, urteilt der Faktenpr\u00FCfer, nicht der Autor." }), _jsx(Zeitleiste, { c: c, ausgabeName: ausgabeName(daten, c.ausgabe_id) })] }), _jsxs(Klapp, { titel: "Ausstieg", vorschau: [stopp != null && c.art === "kauf" ? `Stopp ${kurs(stopp)}` : "", ziel != null && c.art === "kauf" ? `Ziel ${kurs(ziel)}` : "", `bis ${datum(s?.horizont_bis || c.horizont_bis)}`].filter(Boolean).join(", "), children: [belege && _jsx(Text, { text: c.ausstieg.plan, belege: belege, oeffnen: setQuelle }), (c.ausstieg.signale || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { class: "kapital", children: "Signale f\u00FCr den Ausstieg" }), _jsx("ul", { class: "lese klein", children: c.ausstieg.signale.map((x, i) => _jsx("li", { children: x }, i)) })] }), _jsxs("ul", { class: "zeilen abstand-o", children: [_jsxs("li", { children: [_jsx("span", { children: "Ausf\u00FChrung" }), _jsxs("span", { children: [a.typ === "limit" ? "" : `${AUSF[a.typ]}: `, ausfuehrungText(a, c.waehrung)] })] }), s?.einstieg && _jsxs("li", { children: [_jsx("span", { children: "Einstieg" }), _jsxs("span", { children: [kurs(s.einstieg.kurs, c.waehrung), " am ", datum(s.einstieg.datum)] })] }), s?.ausstieg && _jsxs("li", { children: [_jsx("span", { children: "Ausstieg" }), _jsxs("span", { children: [kurs(s.ausstieg.kurs, c.waehrung), " am ", datum(s.ausstieg.datum), ": ", GRUND[s.ausstieg.grund] || s.ausstieg.grund] })] }), _jsxs("li", { children: [_jsx("span", { children: "Horizont" }), _jsx("span", { children: datum(s?.horizont_bis || c.horizont_bis) })] })] })] }), _jsx(Klapp, { titel: "Wie der Call scheitern k\u00F6nnte", vorschau: "Die Vorab-Analyse des Autors", children: belege && _jsx(Text, { text: c.scheitern, belege: belege, oeffnen: setQuelle }) }), haltungen.length > 0 && (_jsx(Klapp, { titel: "Haltungen der Redaktion", vorschau: `${haltungen.length}, zuletzt ${HALTUNG[String(haltungen[haltungen.length - 1].daten.haltung)] || ""}`, children: _jsx("ul", { class: "liste-schlicht", children: haltungen.slice().reverse().map((x) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("a", { href: `#/ausgabe/${x.ausgabe_id}`, class: "meta", children: ausgabeName(daten, String(x.ausgabe_id)) }), _jsx(Haltungsmarke, { h: String(x.daten.haltung), text: HALTUNG[String(x.daten.haltung)] || String(x.daten.haltung) })] }), belege && _jsx(Text, { text: String(x.daten.begruendung || ""), belege: belege, oeffnen: setQuelle })] }, x.id))) }) }))] }), _jsxs("div", { class: "aktionen", children: [kaufbar && _jsxs("button", { class: "knopf", onClick: () => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: a.typ === "limit" ? a.limit : null }), children: [_jsx(Zeichen, { n: "order" }), "Order vorbereiten"] }), _jsxs("button", { class: "knopf leise", onClick: () => chat({ art: "call", id: c.id, titel: c.name }), children: [_jsx(Zeichen, { n: "frage" }), "Frage stellen"] })] }), quelle && _jsx(Quellen, { belege: alleBelege, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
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
