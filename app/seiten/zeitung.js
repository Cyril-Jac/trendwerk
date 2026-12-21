import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ausgabeName, ausgabeVon, call as callVon, depot as depotVon, offen, useApp } from "../kontext.js";
import { anteil, chfDiff, datum, datumLang, HALTUNG, kurs, kurzName, laenge, pct, quellen, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Blatt, CallZeile, Haltungsmarke, Leer, Veraenderung, Zeichen } from "../ui.js";
import { Betrag, useDepotZeilen } from "./depot.js";
import { depotTag } from "../depotrechnen.js";
import { erwaehnungen } from "../erwaehnung.js";
import { abstandZumLimit, ausgabeGesehen } from "../lage.js";
import { alsGelesen, entscheidTexte, gelesen, kandidatenKapitel, kandidatenVon, kapitelVon, kernsaetze, lesezeit } from "../kapitel.js";
const ART = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
const nameVon = (a) => ART[a.art] + (a.art === "ausgabe" || a.art === "quartal" ? ` Nr. ${a.nummer}` : "");
const titelzeile = (a) => `${nameVon(a)}, ${datumLang(a.veroeffentlicht_at)}`;
const uebersicht = (d, a) => d.ausgaben[0]?.id === a.id ? "#/" : `#/ausgabe/${a.id}`;
const STUFE = { A: "Primärquelle oder amtlich", B: "Marktpreis mit Geld dahinter (bis Statut 0.9: etabliertes Medium)",
    C: "Journalismus oder Fachdienst (bis Statut 0.9: übrige Quelle)", D: "Aufmerksamkeit, kein Beleg für eine Tatsache" };
export function Zeitung() {
    const { daten } = useApp();
    const [erste, ...rest] = daten.ausgaben;
    useEffect(() => { if (erste)
        ausgabeGesehen(erste.id); }, [erste?.id]);
    if (!erste) {
        return _jsx(Leer, { titel: "Die erste Ausgabe erscheint am n\u00E4chsten Montag, Mittwoch oder Freitag um 7 Uhr.", children: "Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie ver\u00F6ffentlicht hat, steht die Ausgabe hier." });
    }
    return (_jsxs("div", { class: "briefing", children: [_jsxs("div", { class: "b-rechts", children: [_jsx(FuerDich, {}), rest.length > 0 && (_jsxs("section", { class: "archiv", "aria-labelledby": "archiv-titel", children: [_jsx("h2", { id: "archiv-titel", class: "abschnitt-titel", children: "Fr\u00FChere Ausgaben" }), _jsx("ul", { class: "liste-schlicht", children: rest.slice(0, 4).map((a) => (_jsx("li", { children: _jsxs("a", { class: "block", href: `#/ausgabe/${a.id}`, children: [_jsx("div", { class: "meta", children: titelzeile(a) }), _jsx("h3", { children: a.titel })] }) }, a.id))) })] }))] }), _jsx(AusgabeKopf, { a: erste }), _jsx(Inhalt, { a: erste })] }));
}
function AusgabeKopf({ a }) {
    return (_jsxs("header", { class: "ausgabe-kopf b-kopf", children: [_jsx("p", { class: "ausgabe-zeile schlicht", children: titelzeile(a) }), _jsx("h1", { id: `t-${a.id}`, class: "ausgabe-titel", children: a.titel }), _jsx("ul", { class: "kernsaetze", children: kernsaetze(a).map((s, i) => _jsx("li", { children: s.replace(/([;:,])(?=\p{L})/gu, "$1 ") }, i)) })] }));
}
function Inhalt({ a }) {
    const { daten } = useApp();
    const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
    const g = gelesen(a.id);
    const min = k.reduce((s, x) => s + lesezeit(x.text), 0);
    return (_jsxs("section", { class: "inhalt", "aria-labelledby": `i-${a.id}`, children: [_jsxs("div", { class: "zeile", children: [_jsx("h2", { id: `i-${a.id}`, children: "Kapitel" }), _jsx("span", { class: "meta", children: g.size ? `${g.size} von ${k.length} gelesen` : `${min} Min.` })] }), _jsx("ol", { class: "kapitel-liste", children: k.map((x, i) => (_jsx("li", { children: _jsxs("a", { href: `#/ausgabe/${a.id}/${i + 1}`, class: g.has(i + 1) ? "gelesen" : "", children: [_jsx("span", { class: "kap-nr", "aria-label": g.has(i + 1) ? "gelesen" : undefined, children: g.has(i + 1) ? _jsx(Zeichen, { n: "haken" }) : i + 1 }), _jsx("span", { class: "kap-text", children: _jsx("b", { children: x.titel }) }), lesezeit(x.text) > 1 && _jsxs("span", { class: "meta kap-zeit", children: [lesezeit(x.text), " Min."] })] }) }, i))) }), _jsx("a", { class: "ganz-lesen meta", href: `#/ausgabe/${a.id}/ganz`, children: "Ganze Ausgabe am St\u00FCck lesen" })] }));
}
const name = (d, id) => kurzName(callVon(d, id)?.name) || id;
export function entscheid(d) {
    const bis = d.ausgaben.findIndex((a) => a.art === "ausgabe");
    const neu = d.ausgaben.slice(0, bis < 0 ? 1 : bis + 1);
    const haupt = neu.find((a) => a.art === "ausgabe") || neu[0];
    const ids = new Set(neu.map((a) => a.id));
    const kaeufe = d.calls.filter((c) => ids.has(c.ausgabe_id) && c.art === "kauf" && offen(c));
    const gesehen = new Set();
    const haltungen = neu.flatMap((a) => a.haltungen || []).filter((h) => !gesehen.has(h.call) && !!gesehen.add(h.call));
    const istKauf = (id) => callVon(d, id)?.art !== "warnung";
    const rausCalls = haltungen.filter((h) => h.haltung === "raus" && istKauf(h.call)).map((h) => callVon(d, h.call)).filter((c) => !!c);
    const satz = kaeufe.length ? `Neuer Kauf: ${kaeufe.map((c) => c.name).join(", ")}`
        : rausCalls.length ? `Verkaufen: ${rausCalls.map((c) => c.name).join(", ")}`
            : haupt?.bester_kandidat?.kaufen ? `Kaufen: ${haupt.bester_kandidat.name}` : "Heute nichts zu tun";
    const WAS = {
        bedingung_faellt: "Kauf abgesagt, die Bedingung ist nicht erfüllt", bedingung_erfuellt: "Bedingung erfüllt, der Kauf gilt",
        aendert: "Call angepasst", raus: "Warnung zurückgenommen",
    };
    const gruende = haltungen.filter((h) => h.haltung !== "bleibt" && !(h.haltung === "raus" && istKauf(h.call)))
        .map((h) => ({ id: h.call, text: `${name(d, h.call)}: ${WAS[h.haltung] || HALTUNG[h.haltung] || h.haltung}` }));
    const bleiben = haltungen.filter((h) => h.haltung === "bleibt").length;
    return { satz, kaeufe, rausCalls, gruende, bleiben };
}
function FuerDich() {
    const { daten, order } = useApp();
    const e = entscheid(daten);
    const offene = daten.calls.filter(offen);
    const orders = offene.filter((c) => c.stand?.zustand === "order_offen" && !e.kaeufe.includes(c));
    const vorschlag = daten.statut.find((s) => s.status === "vorgeschlagen");
    const d = depotVon(daten);
    const zeilen = useDepotZeilen(d);
    const t = zeilen ? depotTag(zeilen) : null;
    const a = daten.ausgaben[0];
    const erw = a && d ? erwaehnungen(a, d.positionen, daten.calls.filter((c) => c.ausgabe_id === a.id).length) : [];
    const schritte = e.kaeufe.length > 0 || e.rausCalls.length > 0 || orders.length > 0 || !!vorschlag || e.gruende.length > 0;
    return (_jsxs("section", { class: "heute", "aria-labelledby": "heute-titel", children: [_jsx("h2", { id: "heute-titel", class: "unsichtbar", children: "F\u00FCr dich heute" }), _jsx("p", { class: "heute-entscheid", children: e.satz }), schritte && (_jsxs("ul", { class: "heute-schritte", children: [e.kaeufe.map((c) => (_jsxs("li", { children: [_jsxs("a", { href: `#/call/${c.id}`, children: ["Kauf ", _jsx("b", { children: c.name })] }), _jsxs("button", { class: "knopf klein", onClick: () => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: c.ausfuehrung.typ === "limit" ? c.ausfuehrung.limit : null }), children: [_jsx(Zeichen, { n: "order" }), "Order"] })] }, c.id))), e.rausCalls.map((c) => _jsx("li", { children: _jsxs("a", { href: `#/call/${c.id}`, children: ["Verkaufen ", _jsx("b", { children: c.name })] }) }, c.id)), orders.map((c) => {
                        const x = abstandZumLimit(c);
                        return (_jsx("li", { children: _jsxs("a", { href: `#/call/${c.id}`, children: ["Order offen ", _jsx("b", { children: c.name }), _jsx("span", { class: "meta", children: [c.ausfuehrung.typ === "limit" ? `Limit ${kurs(c.ausfuehrung.limit, c.waehrung)}` : "", x != null && x > 0 ? `Kurs noch ${anteil(x)} darüber` : "",
                                            c.ausfuehrung.gueltig_bis ? `gilt bis ${datum(c.ausfuehrung.gueltig_bis, false)}` : ""].filter(Boolean).join(", ") })] }) }, c.id));
                    }), e.gruende.map((g) => _jsx("li", { children: _jsx("a", { href: `#/call/${g.id}`, children: g.text }) }, g.id)), vorschlag && _jsx("li", { children: _jsxs("a", { href: "#/betrieb", children: ["Statut ", vorschlag.version, " ", _jsx("b", { children: "wartet auf dein Ja" })] }) })] })), d && _jsxs("a", { class: "heute-depot", href: "#/depot", children: [_jsxs("span", { class: "kapital", children: ["Dein Depot", t ? ` am ${datumLang(t.datum).replace(/ \d{4}$/, "")}` : ""] }), t ? _jsxs("span", { class: "heute-depot-zahl", children: [_jsx(Betrag, { x: t.chf }), " ", _jsx(Veraenderung, { x: t.pct })] }) : _jsx("span", { class: "meta", children: "Kurse laden \u2026" }), t && (t.hoch || t.tief) && _jsx("span", { class: "meta", children: [t.hoch && `${kurzName(t.hoch.p.name)} ${chfDiff(t.hoch.tag.chf)}`, t.tief && `${kurzName(t.tief.p.name)} ${chfDiff(t.tief.tag.chf)}`].filter(Boolean).join(", ") })] }), erw.length > 0 && a && (_jsxs("p", { class: "heute-erwaehnt", children: [_jsx("span", { class: "kapital", children: "Deine Titel in dieser Ausgabe" }), erw.map((x, i) => _jsxs("span", { children: [i ? ", " : "", _jsx("a", { href: `#/ausgabe/${a.id}/${x.kapitel}`, children: kurzName(x.p.name) })] }, x.p.saxo))] }))] }));
}
export function AusgabeSeite({ id, ganz }) {
    const { daten } = useApp();
    const a = ausgabeVon(daten, id);
    const start = useRef(null);
    if (!a)
        return _jsxs(Leer, { titel: "Diese Ausgabe gibt es nicht.", children: ["Vielleicht ist der Link alt. ", _jsx("a", { href: "#/", children: "Zur neuesten Ausgabe" })] });
    const i = daten.ausgaben.indexOf(a);
    const neuer = i < 0 ? undefined : daten.ausgaben[i - 1], aelter = i < 0 ? undefined : daten.ausgaben[i + 1];
    const wischen = (e) => {
        const s = start.current, t = e.changedTouches[0];
        start.current = null;
        if (e.target.closest?.(".blatt"))
            return;
        if (!s || !t || Math.abs(t.clientY - s.y) > 50)
            return;
        const ziel = t.clientX - s.x > 80 ? neuer : t.clientX - s.x < -80 ? aelter : null;
        if (ziel)
            location.hash = uebersicht(daten, ziel);
    };
    return (_jsxs("div", { class: "spalte", onTouchStart: (e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }, onTouchEnd: ganz ? undefined : wischen, children: [_jsx("p", { children: _jsx("a", { href: ganz ? uebersicht(daten, a) : "#/", class: "meta", children: ganz ? "← Übersicht dieser Ausgabe" : "← Zur neuesten Ausgabe" }) }), a.ersetzt_durch && _jsxs("p", { class: "lese klein", children: ["Diese Ausgabe gilt nicht mehr. Ersetzt durch ", _jsx("a", { href: `#/ausgabe/${a.ersetzt_durch}`, children: ausgabeName(daten, a.ersetzt_durch) }), "."] }), ganz ? _jsx(AusgabeAnsicht, { a: a }) : _jsxs(_Fragment, { children: [_jsx(AusgabeKopf, { a: a }), _jsx(Inhalt, { a: a }), (neuer || aelter) && (_jsxs("nav", { class: "blaettern", "aria-label": "Weitere Ausgaben", children: [neuer && _jsxs("a", { class: "neuer", href: uebersicht(daten, neuer), children: [_jsx("span", { class: "kapital", children: "Neuere Ausgabe" }), _jsx("b", { children: neuer.titel })] }), aelter && _jsxs("a", { class: "frueher", href: `#/ausgabe/${aelter.id}`, children: [_jsx("span", { class: "kapital", children: "Fr\u00FChere Ausgabe" }), _jsx("b", { children: aelter.titel })] })] }))] })] }));
}
export function KapitelSeite({ id, n }) {
    const { daten, chat } = useApp();
    const a = ausgabeVon(daten, id);
    const neue = a ? daten.calls.filter((c) => c.ausgabe_id === a.id) : [];
    const k = a ? kapitelVon(a, neue.length) : [];
    const i = Math.min(Math.max(1, n || 1), Math.max(1, k.length)) - 1;
    const x = k[i];
    const [quelle, setQuelle] = useState(null);
    const [faktKarte, setFaktKarte] = useState(new Map());
    const belege = useMemo(() => belegliste(!x ? [] : x.art === "entscheide" ? entscheidTexte(a) : [x.text]), [id, i]);
    const start = useRef(null);
    useEffect(() => {
        if (!a || !x)
            return;
        alsGelesen(a.id, i + 1);
        setQuelle(null);
        faktenLaden(belege.reihenfolge.filter((b) => b.startsWith("F-")), a.id).then(setFaktKarte).catch(() => { });
    }, [id, i]);
    if (!a || !x)
        return _jsxs(Leer, { titel: "Dieses Kapitel gibt es nicht.", children: ["Vielleicht ist der Link alt. ", _jsx("a", { href: "#/", children: "Zur neuesten Ausgabe" })] });
    const hin = (j) => `#/ausgabe/${a.id}/${j + 1}`;
    const kand = kandidatenVon(a);
    const mitListe = kand && kandidatenKapitel(k) === i;
    const wischen = (e) => {
        const s = start.current, t = e.changedTouches[0];
        start.current = null;
        if (e.target.closest?.(".blatt"))
            return;
        if (!s || !t || Math.abs(t.clientY - s.y) > 50)
            return;
        if (t.clientX - s.x < -80 && i + 1 < k.length)
            location.hash = hin(i + 1);
        else if (t.clientX - s.x > 80 && i > 0)
            location.hash = hin(i - 1);
    };
    return (_jsxs("div", { class: "spalte kapitel-seite", onTouchStart: (e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }, onTouchEnd: wischen, children: [_jsx("p", { children: _jsxs("a", { href: uebersicht(daten, a), class: "meta", children: ["\u2190 ", nameVon(a)] }) }), _jsx("nav", { class: "fortschritt", "aria-label": "Kapitel dieser Ausgabe", children: k.map((y, j) => _jsx("a", { href: hin(j), class: j <= i ? "da" : "", "aria-current": j === i ? "page" : undefined, "aria-label": `Kapitel ${j + 1}: ${y.titel}` }, j)) }), _jsxs("p", { class: "meta", children: ["Kapitel ", i + 1, " von ", k.length, lesezeit(x.text) > 1 ? `, ${lesezeit(x.text)} Min.` : ""] }), _jsx("h1", { class: `kapitel-titel ${laenge(x.titel)}`, children: x.titel }), mitListe && _jsx(Kandidatenliste, { k: kand }), x.art === "text" && (mitListe
                ? _jsxs("details", { class: "mehr", children: [_jsx("summary", { children: "Ganze Pr\u00FCfung lesen" }), _jsx(Text, { text: x.text, belege: belege, oeffnen: setQuelle })] })
                : _jsx(Text, { text: x.text, belege: belege, oeffnen: setQuelle })), x.art === "entscheide" && _jsxs(_Fragment, { children: [_jsx(Entscheide, { a: a, belege: belege, oeffnen: setQuelle }), _jsx(Entstehung, { a: a })] }), _jsxs("div", { class: "knopfreihe", children: [_jsxs("button", { class: "knopf leise", onClick: () => chat({ art: "ausgabe", id: a.id, titel: a.titel }), children: [_jsx(Zeichen, { n: "frage" }), "Frage zu dieser Ausgabe"] }), belege.reihenfolge.length > 0 && _jsx("button", { class: "knopf leise", onClick: () => setQuelle(belege.reihenfolge[0]), children: quellen(belege.reihenfolge.length) })] }), _jsx("nav", { class: "blaettern", "aria-label": "Weitere Kapitel", children: i + 1 < k.length ? _jsxs("a", { class: "frueher weiter", href: hin(i + 1), children: [_jsxs("span", { class: "kapital", children: ["Weiter mit Kapitel ", i + 2] }), _jsx("b", { children: k[i + 1].titel })] })
                    : _jsxs("a", { class: "frueher weiter", href: uebersicht(daten, a), children: [_jsx("span", { class: "kapital", children: "Fertig" }), _jsx("b", { children: "Zur\u00FCck zur Ausgabe" })] }) }), quelle && _jsx(Quellen, { belege: belege.reihenfolge, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
}
const URTEIL = { ja: "Ja", nein: "Nein", bedingt: "Bedingt" };
function Kandidatenliste({ k }) {
    return (_jsx("ul", { class: "kandidaten", children: k.map((x, j) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsxs("b", { children: [x.name, x.symbol ? _jsxs("span", { class: "meta", children: [" ", x.symbol] }) : null] }), _jsx("span", { class: `urteil ${x.urteil}`, children: URTEIL[x.urteil] || x.urteil })] }), _jsx("p", { class: "meta", children: x.grund.replace(/\s*\[[^\]]+\]/g, "") })] }, j))) }));
}
function Entscheide({ a, belege, oeffnen }) {
    const { daten } = useApp();
    const neue = daten.calls.filter((c) => c.ausgabe_id === a.id);
    return _jsxs(_Fragment, { children: [a.bester_kandidat && (_jsxs("aside", { class: "kasten", "aria-label": "Bester Kandidat", children: [_jsx("h3", { children: "Bester gepr\u00FCfter Kandidat" }), _jsxs("div", { class: "entscheid", children: [_jsx("span", { class: `entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : ""}`, children: a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt" }), _jsxs("span", { class: "meta", children: [a.bester_kandidat.name, " (", a.bester_kandidat.symbol, ")"] })] }), _jsx(Text, { text: a.bester_kandidat.begruendung, belege: belege, oeffnen: oeffnen }), gekippt(a) && _jsxs("p", { class: "meta", children: ["Urspr\u00FCnglich \u00ABJa, kaufen\u00BB, nach der Gegenlesung verworfen", a.bester_kandidat.gekippt_weil
                                ? `: ${a.bester_kandidat.gekippt_weil}` : ". Die Einwände stehen unter «So entstand diese Ausgabe»."] }), !a.bester_kandidat.kaufen && a.diesmal_nichts && _jsx(VerzichtStand, { a: a })] })), a.diesmal_nichts && _jsxs("aside", { class: "kasten", "aria-label": "Diesmal nichts", children: [_jsx("h3", { children: "Diesmal nichts" }), _jsx("p", { class: "lese", children: "Die Redaktion kauft in dieser Ausgabe nichts Neues." })] }), (a.haltungen || []).length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `h-${a.id}`, children: [_jsx("h2", { id: `h-${a.id}`, children: "Haltung zu den offenen Calls" }), _jsx("ul", { class: "liste-schlicht", children: a.haltungen.map((h) => {
                            const c = callVon(daten, h.call);
                            return (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("a", { href: `#/call/${h.call}`, class: "call-link", children: c?.name || h.call }), _jsx(Haltungsmarke, { h: h.haltung, text: HALTUNG[h.haltung] || h.haltung })] }), _jsx(Text, { text: h.begruendung, belege: belege, oeffnen: oeffnen }), h.aenderung && Object.keys(h.aenderung).length > 0 && (_jsxs("p", { class: "meta", children: ["Neu: ", Object.entries(h.aenderung).map(([k2, v]) => `${k2 === "horizont_bis" ? "Horizont" : k2 === "kursziel" ? "Ziel" : k2 === "stopp" ? "Stopp" : "Plan"} ${typeof v === "number" ? kurs(v) : k2 === "horizont_bis" ? datum(String(v)) : String(v)}`).join(", ")] }))] }, h.call));
                        }) })] })), neue.length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `n-${a.id}`, children: [_jsx("h2", { id: `n-${a.id}`, children: neue.length === 1 ? "Neuer Call" : "Neue Calls" }), _jsx("ul", { class: "call-liste", children: neue.map((c) => _jsx("li", { children: _jsx(CallZeile, { c: c }) }, c.id)) })] }))] });
}
export function gekippt(a) {
    const bk = a.bester_kandidat;
    if (!bk || bk.kaufen)
        return false;
    if (bk.urteil_vorher === "kauf")
        return true;
    return (a.gegenlesung || []).some((g) => g.geaendert && /\bCall\b[^.]*\bentf(ä|ae)llt\b/i.test(g.antwort || ""));
}
function VerzichtStand({ a }) {
    const { daten } = useApp();
    const st = daten.verzicht_stand?.[`V-${a.id}`];
    const e = st?.ergebnis;
    if (!st)
        return _jsx("p", { class: "meta", children: "Der Verzicht wird gemessen: drei Monate ab der n\u00E4chsten Er\u00F6ffnung gegen die Welt." });
    if (!st.einstieg || !e || e.relativ_welt == null)
        return _jsx("p", { class: "meta", children: "Der Verzicht wird ab der n\u00E4chsten Er\u00F6ffnung gemessen." });
    return (_jsxs("p", { class: "meta", children: ["Verzicht gemessen seit ", datum(st.einstieg.datum), ": ", a.bester_kandidat.name, " ", pct(e.brutto_chf ?? null), " in Franken,", " ", pct(-e.relativ_welt), " gegen die Welt. ", e.relativ_welt >= 0 ? "Der Verzicht war bisher richtig." : "Der Verzicht war bisher zu vorsichtig."] }));
}
function Entstehung({ a }) {
    const k = a.kennzahlen || {};
    return (_jsxs("details", { class: "mehr abstand-o", children: [_jsx("summary", { children: "So entstand diese Ausgabe" }), _jsxs("div", { class: "lese klein", children: [_jsxs("p", { children: ["Statut ", a.statut_version, ". Faktenpr\u00FCfung: ", String(k.aussagen_geprueft ?? a.faktenpruefung?.geprueft ?? "–"), " Aussagen gepr\u00FCft, ", String(k.aussagen_gestrichen ?? (a.faktenpruefung?.gestrichen || []).length), " beanstandet und gestrichen oder neu belegt."] }), (a.faktenpruefung?.gestrichen || []).length > 0 && _jsx("ul", { children: a.faktenpruefung.gestrichen.map((g, j) => _jsxs("li", { children: [_jsx("s", { children: g.satz }), g.grund ? ` – ${g.grund}` : ""] }, j)) }), (a.gegenlesung || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { children: _jsx("strong", { children: "Einw\u00E4nde des Gegenlesers und Antworten des Autors" }) }), a.gegenlesung.map((g, j) => _jsxs("p", { children: [j + 1, ". ", g.einwand, _jsx("br", {}), _jsx("em", { children: "Antwort:" }), " ", g.antwort, g.geaendert ? " (geändert)" : ""] }, j))] })] })] }));
}
function AusgabeAnsicht({ a }) {
    const { chat } = useApp();
    const [quelle, setQuelle] = useState(null);
    const [faktKarte, setFaktKarte] = useState(new Map());
    const texte = useMemo(() => [a.lead || "", ...a.inhalt.abschnitte.map((x) => x.text), ...entscheidTexte(a)], [a.id]);
    const belege = useMemo(() => belegliste(texte), [a.id]);
    useEffect(() => {
        faktenLaden(belege.reihenfolge.filter((x) => x.startsWith("F-")), a.id).then(setFaktKarte).catch(() => { });
    }, [a.id]);
    return (_jsxs("article", { "aria-labelledby": `t-${a.id}`, children: [_jsxs("header", { class: "ausgabe-kopf", children: [_jsxs("div", { class: "ausgabe-zeile", children: [(a.art === "ausgabe" || a.art === "quartal") ? _jsxs("span", { class: "ausgabe-nr", children: ["Nr. ", a.nummer] }) : _jsx("span", { class: "marke achtung", children: ART[a.art] }), _jsxs("span", { children: [datumLang(a.veroeffentlicht_at), ", ", zeit(a.veroeffentlicht_at), " Uhr"] })] }), a.dachzeile && a.dachzeile !== ART[a.art] && _jsx("p", { class: "dachzeile", children: a.dachzeile }), _jsx("h1", { id: `t-${a.id}`, class: "ausgabe-titel", children: a.titel }), a.lead && _jsx(Text, { text: a.lead, belege: belege, oeffnen: setQuelle, klasse: "lead" })] }), a.inhalt.abschnitte.map((s, j) => (_jsxs("section", { class: "abschnitt", children: [s.titel && _jsx("h2", { children: s.titel }), _jsx(Text, { text: s.text, belege: belege, oeffnen: setQuelle })] }, j))), _jsx(Entscheide, { a: a, belege: belege, oeffnen: setQuelle }), _jsxs("div", { class: "knopfreihe", children: [_jsxs("button", { class: "knopf leise", onClick: () => chat({ art: "ausgabe", id: a.id, titel: a.titel }), children: [_jsx(Zeichen, { n: "frage" }), "Frage zu dieser Ausgabe"] }), belege.reihenfolge.length > 0 && _jsx("button", { class: "knopf leise", onClick: () => setQuelle(belege.reihenfolge[0]), children: quellen(belege.reihenfolge.length) })] }), _jsx(Entstehung, { a: a }), quelle && _jsx(Quellen, { belege: belege.reihenfolge, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
}
export function Quellen({ belege, aktiv, fakten, zu }) {
    useEffect(() => { document.getElementById(`q-${aktiv}`)?.scrollIntoView({ block: "center" }); }, [aktiv]);
    return (_jsx(Blatt, { titel: "Quellen", zu: zu, children: _jsx("ol", { class: "quellen", children: belege.map((id, i) => {
                const f = fakten.get(id);
                const d = id.startsWith("D:") ? id.split(":") : null;
                return (_jsxs("li", { id: `q-${id}`, class: id === aktiv ? "aktiv" : "", children: [_jsx("span", { class: "nr", children: i + 1 }), _jsx("div", { children: d ? _jsxs("div", { class: "aussage", children: [d[1] === "KURS" ? `Kurs von ${d[2]} am ${datum(d[3])}` : `Datenreihe ${d[2]} (${d[1]}) am ${datum(d[3])}`, ", aus dem Kursarchiv gerechnet."] })
                                : f ? _jsxs(_Fragment, { children: [_jsx("div", { class: "aussage", children: f.aussage }), f.original && _jsxs("p", { class: "meta", children: ["Original: \u00AB", f.original, "\u00BB", f.uebersetzung ? ` – ${f.uebersetzung}` : ""] }), _jsxs("div", { class: "meta zeile", children: [_jsxs("span", { class: `stufe ${f.stufe}`, title: STUFE[f.stufe] || "Quelle", children: ["Stufe ", f.stufe] }), _jsx("a", { href: f.quelle_url, target: "_blank", rel: "noopener noreferrer", children: f.quelle_titel || new URL(f.quelle_url).hostname }), _jsx("span", { children: datum(f.quelle_datum) })] })] }) : _jsxs("div", { class: "meta", children: ["Beleg ", id, " wird geladen."] }) })] }, id));
            }) }) }));
}
