import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
// Zeitung: die neueste Ausgabe ganz, darunter das Archiv. Ausgabe: Artikel mit Belegen, Haltungen, bester Kandidat,
// neue Calls, und offen gelegt, was Gegenleser und Faktenprüfer beigetragen haben.
import { useEffect, useMemo, useState } from "preact/hooks";
import { useApp, call as callVon } from "../kontext.js";
import { datum, datumLang, HALTUNG, kurs, pct, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Art, Blatt, Faktenlage, Leer, Lebenslauf, Ueberzeugung, Veraenderung, Zeichen } from "../ui.js";
const ART = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
export function Zeitung() {
    const { daten } = useApp();
    const [erste, ...rest] = daten.ausgaben;
    if (!erste) {
        return _jsx(Leer, { titel: "Die erste Ausgabe erscheint am n\u00E4chsten Montag, Mittwoch oder Freitag um 7 Uhr.", children: "Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie ver\u00F6ffentlicht hat, steht die Ausgabe hier." });
    }
    return (_jsxs("div", { class: "spalte", children: [_jsx(AusgabeAnsicht, { a: erste }), rest.length > 0 && (_jsxs("section", { "aria-labelledby": "archiv-titel", children: [_jsx("hr", { class: "trenner" }), _jsx("h2", { id: "archiv-titel", style: "font-size:var(--t-h3);margin-bottom:8px", children: "Fr\u00FChere Ausgaben" }), _jsx("ul", { class: "liste-schlicht", children: rest.map((a) => (_jsx("li", { children: _jsxs("a", { href: `#/ausgabe/${a.id}`, style: "color:inherit;text-decoration:none;display:block", children: [_jsxs("div", { class: "meta", children: [ART[a.art], " ", a.art === "ausgabe" || a.art === "quartal" ? `Nr. ${a.nummer}` : "", ", ", datumLang(a.veroeffentlicht_at)] }), _jsx("h3", { style: "margin-top:4px", children: a.titel }), a.lead && _jsx("p", { class: "meta", style: "margin:4px 0 0;font-size:var(--t-ui)", children: a.lead.length > 180 ? a.lead.slice(0, 178) + "…" : a.lead })] }) }, a.id))) })] }))] }));
}
export function AusgabeSeite({ id }) {
    const { daten } = useApp();
    const a = daten.ausgaben.find((x) => x.id === id);
    if (!a)
        return _jsxs(Leer, { titel: "Diese Ausgabe gibt es nicht.", children: ["Vielleicht ist der Link alt. ", _jsx("a", { href: "#/", children: "Zur neuesten Ausgabe" })] });
    return _jsxs("div", { class: "spalte", children: [_jsx("p", { children: _jsx("a", { href: "#/", class: "meta", children: "Zur neuesten Ausgabe" }) }), _jsx(AusgabeAnsicht, { a: a })] });
}
function AusgabeAnsicht({ a }) {
    const { daten, chat } = useApp();
    const [quelle, setQuelle] = useState(null);
    const [faktKarte, setFaktKarte] = useState(new Map());
    const texte = useMemo(() => [a.lead || "", ...a.inhalt.abschnitte.map((x) => x.text), ...(a.haltungen || []).map((h) => h.begruendung), a.bester_kandidat?.begruendung || ""], [a.id]);
    const belege = useMemo(() => belegliste(texte), [a.id]);
    const neue = daten.calls.filter((c) => c.ausgabe_id === a.id);
    useEffect(() => {
        const ids = belege.reihenfolge.filter((x) => x.startsWith("F-"));
        faktenLaden(ids, a.id).then(setFaktKarte).catch(() => { });
    }, [a.id]);
    const k = a.kennzahlen || {};
    return (_jsxs("article", { "aria-labelledby": `t-${a.id}`, children: [_jsxs("header", { class: "ausgabe-kopf", children: [_jsxs("div", { class: "ausgabe-zeile", children: [(a.art === "ausgabe" || a.art === "quartal") && _jsxs("span", { class: "ausgabe-nr", children: ["Nr. ", a.nummer] }), _jsxs("span", { children: [datumLang(a.veroeffentlicht_at), ", ", zeit(a.veroeffentlicht_at), " Uhr"] }), a.art !== "ausgabe" && _jsx("span", { class: "marke", children: ART[a.art] }), a.probe && _jsx("span", { class: "marke probe", title: "Calls aus dem Probebetrieb z\u00E4hlen im Zeugnis getrennt", children: "Probebetrieb" })] }), a.dachzeile && _jsx("p", { class: "dachzeile", children: a.dachzeile }), _jsx("h1", { id: `t-${a.id}`, class: "ausgabe-titel", style: a.dachzeile ? "" : "margin-top:16px", children: a.titel }), a.lead && _jsx(Text, { text: a.lead, belege: belege, oeffnen: setQuelle, klasse: "lead" })] }), a.inhalt.abschnitte.map((s, i) => (_jsxs("section", { class: "abschnitt", children: [s.titel && _jsx("h2", { children: s.titel }), _jsx(Text, { text: s.text, belege: belege, oeffnen: setQuelle })] }, i))), a.bester_kandidat && (_jsxs("aside", { class: "kasten", "aria-label": "Bester Kandidat", children: [_jsx("h3", { children: "Bester gepr\u00FCfter Kandidat" }), _jsxs("div", { class: "entscheid", children: [_jsx("span", { class: `entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : "nein"}`, children: a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt" }), _jsxs("span", { class: "meta", children: [a.bester_kandidat.name, " (", a.bester_kandidat.symbol, ")"] })] }), _jsx(Text, { text: a.bester_kandidat.begruendung, belege: belege, oeffnen: setQuelle })] })), a.diesmal_nichts && _jsxs("aside", { class: "kasten", "aria-label": "Diesmal nichts", children: [_jsx("h3", { children: "Diesmal nichts" }), _jsx("p", { class: "lese", style: "margin:0", children: "Die Redaktion kauft in dieser Ausgabe nichts Neues." })] }), (a.haltungen || []).length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `h-${a.id}`, children: [_jsx("h2", { id: `h-${a.id}`, children: "Haltung zu den offenen Calls" }), _jsx("ul", { class: "liste-schlicht", children: a.haltungen.map((h) => {
                            const c = callVon(daten, h.call);
                            return (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("a", { href: `#/call/${h.call}`, class: "call-name", style: "color:inherit", children: c?.name || h.call }), _jsx("span", { class: "marke", children: HALTUNG[h.haltung] || h.haltung })] }), _jsx(Text, { text: h.begruendung, belege: belege, oeffnen: setQuelle }), h.aenderung && Object.keys(h.aenderung).length > 0 && (_jsxs("p", { class: "meta", children: ["Neu: ", Object.entries(h.aenderung).map(([k2, v]) => `${k2 === "horizont_bis" ? "Horizont" : k2 === "kursziel" ? "Ziel" : k2 === "stopp" ? "Stopp" : "Plan"} ${typeof v === "number" ? kurs(v) : k2 === "horizont_bis" ? datum(String(v)) : String(v)}`).join(", ")] }))] }, h.call));
                        }) })] })), neue.length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `n-${a.id}`, children: [_jsx("h2", { id: `n-${a.id}`, children: neue.length === 1 ? "Neuer Call" : "Neue Calls" }), neue.map((c) => _jsx(CallKarte, { c: c }, c.id))] })), _jsx("section", { class: "abschnitt", "aria-label": "So entstand diese Ausgabe", children: _jsxs("details", { class: "mehr", children: [_jsx("summary", { children: "So entstand diese Ausgabe" }), _jsxs("div", { class: "lese", style: "font-size:1rem", children: [_jsxs("p", { children: ["Statut ", a.statut_version, ". Faktenpr\u00FCfung: ", String(k.aussagen_geprueft ?? a.faktenpruefung?.geprueft ?? "–"), " Aussagen gepr\u00FCft, ", String(k.aussagen_gestrichen ?? (a.faktenpruefung?.gestrichen || []).length), " beanstandet und gestrichen oder neu belegt."] }), (a.faktenpruefung?.gestrichen || []).length > 0 && _jsx("ul", { children: a.faktenpruefung.gestrichen.map((g, i) => _jsxs("li", { children: [_jsx("s", { children: g.satz }), g.grund ? ` – ${g.grund}` : ""] }, i)) }), (a.gegenlesung || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { children: _jsx("strong", { children: "Einw\u00E4nde des Gegenlesers und Antworten des Autors" }) }), a.gegenlesung.map((g, i) => _jsxs("p", { children: [i + 1, ". ", g.einwand, _jsx("br", {}), _jsx("em", { children: "Antwort:" }), " ", g.antwort, g.geaendert ? " (geändert)" : ""] }, i))] }), Object.keys(a.modelle || {}).length > 0 && _jsxs("p", { class: "meta", children: ["Modelle: ", Object.entries(a.modelle).map(([r, m]) => `${r} ${m}`).join(", "), ".", Object.keys(a.tokens || {}).length > 0 && ` Gemessene Tokens: ${Object.entries(a.tokens).map(([r, t]) => `${r} ${t.toLocaleString("de-CH")}`).join(", ")}.`] })] })] }) }), _jsxs("div", { class: "knopfreihe", children: [_jsxs("button", { class: "knopf leise", onClick: () => chat({ art: "ausgabe", id: a.id, titel: a.titel }), children: [_jsx(Zeichen, { n: "frage" }), "Frage zu dieser Ausgabe"] }), belege.reihenfolge.length > 0 && _jsxs("button", { class: "knopf leise", onClick: () => setQuelle(belege.reihenfolge[0]), children: ["Alle ", belege.reihenfolge.length, " Quellen"] })] }), quelle && _jsx(Quellen, { belege: belege.reihenfolge, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
}
export function Quellen({ belege, aktiv, fakten, zu }) {
    useEffect(() => { document.getElementById(`q-${aktiv}`)?.scrollIntoView({ block: "center" }); }, [aktiv]);
    return (_jsx(Blatt, { titel: "Quellen", zu: zu, children: _jsx("ol", { class: "quellen", children: belege.map((id, i) => {
                const f = fakten.get(id);
                const d = id.startsWith("D:") ? id.split(":") : null;
                return (_jsxs("li", { id: `q-${id}`, class: id === aktiv ? "aktiv" : "", children: [_jsx("span", { class: "nr", children: i + 1 }), _jsx("div", { children: d ? _jsxs("div", { class: "aussage", children: [d[1] === "KURS" ? `Kurs von ${d[2]} am ${datum(d[3])}` : `Datenreihe ${d[2]} (${d[1]}) am ${datum(d[3])}`, ", aus dem Kursarchiv gerechnet."] })
                                : f ? _jsxs(_Fragment, { children: [_jsx("div", { class: "aussage", children: f.aussage }), f.original && _jsxs("p", { class: "meta", style: "margin:4px 0", children: ["Original: \u00AB", f.original, "\u00BB", f.uebersetzung ? ` – ${f.uebersetzung}` : ""] }), _jsxs("div", { class: "meta", style: "display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px", children: [_jsxs("span", { class: `stufe ${f.stufe}`, title: f.stufe === "A" ? "Primärquelle" : f.stufe === "B" ? "Etabliertes Medium oder Datenanbieter" : "Übrige Quelle", children: ["Stufe ", f.stufe] }), _jsx("a", { href: f.quelle_url, target: "_blank", rel: "noopener noreferrer", children: f.quelle_titel || new URL(f.quelle_url).hostname }), _jsx("span", { children: datum(f.quelle_datum) })] })] }) : _jsxs("div", { class: "meta", children: ["Beleg ", id, " wird geladen."] }) })] }, id));
            }) }) }));
}
export function CallKarte({ c }) {
    const s = c.stand, e = s?.ergebnis;
    return (_jsxs("a", { class: "karte", href: `#/call/${c.id}`, children: [_jsxs("div", { class: "karte-kopf", children: [_jsxs("div", { children: [_jsx("div", { class: "call-name", children: c.name }), _jsxs("div", { class: "call-symbol", children: [c.symbol, ", ", c.id] })] }), _jsx("div", { class: "call-ergebnis", children: e ? _jsxs(_Fragment, { children: [_jsx("div", { class: "wert", children: _jsx(Veraenderung, { x: e.relativ_welt }) }), _jsx("div", { class: "meta", children: "gegen die Welt" })] })
                            : s?.verpasst ? _jsxs(_Fragment, { children: [_jsx("div", { class: "wert", children: _jsx(Veraenderung, { x: s.verpasst.relativ_welt }) }), _jsx("div", { class: "meta", children: "verpasst" })] })
                                : _jsx("div", { class: "meta", children: s ? zustandKurz(s.zustand) : "noch nicht bewertet" }) })] }), _jsxs("div", { class: "call-zeile", children: [_jsx(Art, { art: c.art }), _jsx(Ueberzeugung, { w: c.ueberzeugung }), _jsx(Faktenlage, { w: c.faktenlage })] }), _jsx(Lebenslauf, { c: c }), e && _jsxs("p", { class: "meta", style: "margin:10px 0 0", children: ["Ergebnis nach Kosten ", pct(e.netto_chf), ", Welt ", pct(e.welt_netto_chf), ", Thema ", pct(e.thema_netto_chf), "; ", e.art === "realisiert" ? "abgeschlossen" : `Stand ${datum(s?.letzter?.datum)}`] })] }));
}
export function zustandKurz(z) {
    return { wartet: "wartet auf die Eröffnung", order_offen: "Order offen", nicht_ausgefuehrt: "nicht ausgeführt", zurueckgezogen: "zurückgezogen",
        verfallen: "verfallen", laufend: "läuft", faellig: "fällig", geschlossen: "abgeschlossen" }[z] || z;
}
