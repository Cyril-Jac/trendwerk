import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { call as callVon, depot as depotVon, duell, offen, useApp } from "../kontext.js";
import { anteil, chf, chfDiff, datum, datumLang, HALTUNG, heuteIso, kurs, laenge, marktName, quellen, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Blatt, CallZeile, fahrplanStand, Haltungsmarke, Leer, Veraenderung, Zeichen } from "../ui.js";
import { abstandZumLimit, ausgabeGesehen, duellStand, duellWorte, neueAntworten, prozentpunkte } from "../lage.js";
import { Boersenuhr } from "../boersenuhr.js";
import { alsGelesen, entscheidTexte, gelesen, kandidatenKapitel, kandidatenVon, kapitelVon, kernsaetze, lesezeit, vorschau } from "../kapitel.js";
const ART = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
const titelzeile = (a) => [ART[a.art] + (a.art === "ausgabe" || a.art === "quartal" ? ` Nr. ${a.nummer}` : ""), datumLang(a.veroeffentlicht_at)].join(" · ");
const uebersicht = (d, a) => d.ausgaben[0]?.id === a.id ? "#/" : `#/ausgabe/${a.id}`;
export function Zeitung() {
    const { daten } = useApp();
    const [erste, ...rest] = daten.ausgaben;
    useEffect(() => { if (erste)
        ausgabeGesehen(erste.id); }, [erste?.id]);
    if (!erste) {
        return _jsx(Leer, { titel: "Die erste Ausgabe erscheint am n\u00E4chsten Montag, Mittwoch oder Freitag um 7 Uhr.", children: "Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie ver\u00F6ffentlicht hat, steht die Ausgabe hier." });
    }
    return (_jsxs("div", { class: "briefing", children: [_jsxs("div", { class: "b-rechts", children: [_jsx(Heute, {}), _jsx(Lage, {}), _jsx(OffeneCalls, {}), _jsx(Nebenbei, {})] }), _jsx(AusgabeKopf, { a: erste }), _jsx(Inhalt, { a: erste }), rest.length > 0 && (_jsxs("section", { class: "archiv", "aria-labelledby": "archiv-titel", children: [_jsx("h2", { id: "archiv-titel", class: "abschnitt-titel", children: "Fr\u00FChere Ausgaben" }), _jsx("ul", { class: "liste-schlicht", children: rest.slice(0, 6).map((a) => (_jsx("li", { children: _jsxs("a", { class: "block", href: `#/ausgabe/${a.id}`, children: [_jsx("div", { class: "meta", children: titelzeile(a) }), _jsx("h3", { children: a.titel })] }) }, a.id))) })] }))] }));
}
function AusgabeKopf({ a }) {
    const { daten } = useApp();
    const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
    const min = k.reduce((s, x) => s + lesezeit(x.text), 0);
    return (_jsxs("header", { class: "ausgabe-kopf b-kopf", children: [_jsxs("div", { class: "ausgabe-zeile", children: [(a.art === "ausgabe" || a.art === "quartal") ? _jsxs("span", { class: "ausgabe-nr", children: ["Nr. ", a.nummer] }) : _jsx("span", { class: "marke achtung", children: ART[a.art] }), _jsxs("span", { children: [datumLang(a.veroeffentlicht_at), ", ", zeit(a.veroeffentlicht_at), " Uhr \u00B7 ", min, " Min."] })] }), _jsx("h1", { id: `t-${a.id}`, class: "ausgabe-titel", children: a.titel }), _jsx("ul", { class: "kernsaetze", children: kernsaetze(a).map((s, i) => _jsx("li", { children: s }, i)) })] }));
}
function Inhalt({ a }) {
    const { daten } = useApp();
    const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
    const g = gelesen(a.id);
    const min = k.reduce((s, x) => s + lesezeit(x.text), 0);
    return (_jsxs("section", { class: "inhalt", "aria-labelledby": `i-${a.id}`, children: [_jsxs("div", { class: "zeile", children: [_jsxs("h2", { id: `i-${a.id}`, class: "abschnitt-titel", children: ["Die Ausgabe in ", k.length, " Kapiteln"] }), _jsx("span", { class: "meta", children: g.size ? `${g.size} von ${k.length} gelesen` : `${min} Min.` })] }), _jsx("ol", { class: "kapitel-liste", children: k.map((x, i) => (_jsx("li", { children: _jsxs("a", { href: `#/ausgabe/${a.id}/${i + 1}`, class: g.has(i + 1) ? "gelesen" : "", children: [_jsx("span", { class: "kap-nr", "aria-label": g.has(i + 1) ? "gelesen" : undefined, children: g.has(i + 1) ? _jsx(Zeichen, { n: "haken" }) : i + 1 }), _jsxs("span", { class: "kap-text", children: [_jsx("b", { children: x.titel }), _jsx("span", { class: "meta", children: x.art === "entscheide" ? entscheidVorschau(a) : vorschau(x.text) })] }), lesezeit(x.text) > 1 && _jsxs("span", { class: "meta kap-zeit", children: [lesezeit(x.text), " Min."] })] }) }, i))) }), _jsx("p", { class: "meta abstand-o", children: _jsx("a", { href: `#/ausgabe/${a.id}/ganz`, children: "Ganze Ausgabe am St\u00FCck lesen" }) })] }));
}
function entscheidVorschau(a) {
    const t = [];
    if ((a.haltungen || []).length)
        t.push(`${a.haltungen.length} ${a.haltungen.length === 1 ? "Haltung" : "Haltungen"} zu offenen Calls`);
    if (a.bester_kandidat)
        t.push(`bester Kandidat ${a.bester_kandidat.name}: ${a.bester_kandidat.kaufen ? "kaufen" : "nicht jetzt"}`);
    if (a.diesmal_nichts)
        t.push("diesmal nichts Neues");
    return t.join(" · ") || "Neue Calls dieser Ausgabe";
}
function entscheid(d) {
    const bis = d.ausgaben.findIndex((a) => a.art === "ausgabe");
    const neu = d.ausgaben.slice(0, bis < 0 ? 1 : bis + 1);
    const haupt = neu.find((a) => a.art === "ausgabe") || neu[0];
    const ids = new Set(neu.map((a) => a.id));
    const kaeufe = d.calls.filter((c) => ids.has(c.ausgabe_id) && c.art === "kauf" && offen(c));
    const gesehen = new Set();
    const haltungen = neu.flatMap((a) => a.haltungen || []).filter((h) => !gesehen.has(h.call) && !!gesehen.add(h.call));
    const istKauf = (id) => callVon(d, id)?.art !== "warnung";
    const raus = haltungen.filter((h) => h.haltung === "raus" && istKauf(h.call)).map((h) => callVon(d, h.call)?.name || h.call);
    const zurueck = haltungen.filter((h) => h.haltung === "raus" && !istKauf(h.call)).map((h) => callVon(d, h.call)?.name || h.call);
    const anders = haltungen.filter((h) => h.haltung !== "bleibt" && h.haltung !== "raus");
    const nRaus = raus.length + zurueck.length;
    const bleibt = haltungen.filter((h) => h.haltung === "bleibt").length;
    const satz = kaeufe.length ? `Neuer Kauf: ${kaeufe.map((c) => c.name).join(", ")}`
        : raus.length ? `Verkaufen: ${raus.join(", ")}`
            : haupt?.bester_kandidat?.kaufen ? `Kaufen: ${haupt.bester_kandidat.name}` : "Kein neuer Kauf";
    const punkte = [];
    if (haltungen.length) {
        punkte.push(anders.length || nRaus
            ? `Haltungen: ${bleibt} bleiben${nRaus ? `, ${nRaus} raus` : ""}${anders.length ? `, ${anders.length} geändert` : ""}`
            : bleibt === 1 ? "Der offene Call bleibt wie er ist" : `Alle ${bleibt} offenen Calls bleiben, wie sie sind`);
    }
    if (zurueck.length)
        punkte.push(`Warnung zurückgenommen: ${zurueck.join(", ")}`);
    const k = haupt?.bester_kandidat;
    if (k && !k.kaufen)
        punkte.push(`Bester Kandidat ${k.name}: nicht jetzt`);
    if (haupt?.diesmal_nichts)
        punkte.push("Die Redaktion kauft diesmal nichts Neues");
    const rausCalls = haltungen.filter((h) => h.haltung === "raus" && istKauf(h.call)).map((h) => callVon(d, h.call)).filter((c) => !!c);
    return { satz, punkte, kaeufe, rausCalls };
}
function termine(d) {
    const heute = heuteIso();
    const t = [];
    for (const c of d.calls.filter(offen)) {
        if (c.stand?.zustand === "order_offen" && c.ausfuehrung.gueltig_bis)
            t.push({ d: c.ausfuehrung.gueltig_bis, was: `${c.name}: Order läuft ab` });
        for (const f of fahrplanStand(c))
            if (f.urteil === "offen" || f.urteil === "faellig")
                t.push({ d: f.erwartet_bis, was: `${c.name}: ${f.ereignis}` });
        t.push({ d: c.stand?.horizont_bis || c.horizont_bis, was: `${c.name}: Horizont` });
    }
    return t.filter((x) => x.d >= heute).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3);
}
function Heute() {
    const { daten, order } = useApp();
    const e = entscheid(daten);
    const orders = daten.calls.filter((c) => offen(c) && c.stand?.zustand === "order_offen");
    return (_jsxs("section", { class: "heute", "aria-labelledby": "heute-titel", children: [_jsxs("div", { class: "heute-kopf", children: [_jsx("h2", { id: "heute-titel", children: "Zu tun" }), _jsx("span", { class: "meta", children: datumLang(heuteIso()) })] }), _jsx("p", { class: "heute-entscheid", children: e.satz }), e.punkte.length > 0 && _jsx("p", { class: "heute-punkte", children: e.punkte.join(" · ") }), (e.kaeufe.length > 0 || e.rausCalls.length > 0 || orders.length > 0) && (_jsxs("ul", { class: "heute-schritte", children: [e.kaeufe.map((c) => (_jsxs("li", { children: [_jsxs("a", { href: `#/call/${c.id}`, children: ["Kauf ", _jsx("b", { children: c.name })] }), _jsxs("button", { class: "knopf klein", onClick: () => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: c.ausfuehrung.typ === "limit" ? c.ausfuehrung.limit : null }), children: [_jsx(Zeichen, { n: "order" }), "Order"] })] }, c.id))), e.rausCalls.map((c) => _jsx("li", { children: _jsxs("a", { href: `#/call/${c.id}`, children: ["Verkaufen ", _jsx("b", { children: c.name })] }) }, c.id)), orders.filter((c) => !e.kaeufe.includes(c)).map((c) => {
                        const a = abstandZumLimit(c);
                        return (_jsx("li", { children: _jsxs("a", { href: `#/call/${c.id}`, children: ["Order offen ", _jsx("b", { children: c.name }), _jsxs("span", { class: "meta", children: [c.ausfuehrung.typ === "limit" ? `Limit ${kurs(c.ausfuehrung.limit, c.waehrung)}` : "", a != null && a > 0 ? `, Kurs noch ${anteil(a)} darüber` : "", c.ausfuehrung.gueltig_bis ? `, bis ${datum(c.ausfuehrung.gueltig_bis, false)}` : ""] })] }) }, c.id));
                    })] }))] }));
}
function Lage() {
    const { daten } = useApp();
    const d = depotVon(daten), du = duell(daten), markt = daten.stand.markt;
    const welt = markt?.werte.find((m) => m.symbol === "IUSQ.DE") || markt?.werte[0];
    const st = du ? duellStand(du.autor.mittel_relativ_welt, du.du.mittel_relativ_welt) : null;
    if (!d && !du && !welt)
        return null;
    return (_jsxs("section", { class: "lage", "aria-label": "Lage in drei Zahlen", children: [d && _jsxs("a", { class: "lage-zelle", href: "#/depot", children: [_jsx("span", { class: "kapital", children: "Depot" }), _jsx("span", { class: "lage-wert", children: chf(d.depotwert_chf) }), _jsxs("span", { class: "meta", children: [chfDiff(d.verlauf.differenz_chf.welt), " gegen Welt"] })] }), du && st && du.autor.n + du.du.n > 0 && _jsxs("a", { class: "lage-zelle", href: "#/duell", children: [_jsx("span", { class: "kapital", children: "Duell" }), _jsx("span", { class: "lage-wert", children: duellWorte(st) }), _jsx("span", { class: "meta", children: st.abstand ? `um ${prozentpunkte(st.abstand)}` : "je Idee gegen die Welt" })] }), welt && _jsxs("div", { class: "lage-zelle", children: [_jsx("span", { class: "kapital", children: marktName(welt.symbol, welt.name).replace(/\s*\(.*\)/, "") }), _jsx("span", { class: "lage-wert", children: _jsx(Veraenderung, { x: welt.d1 }) }), _jsxs("span", { class: "meta", children: ["Schluss ", datum(markt.stand, false)] })] })] }));
}
function OffeneCalls() {
    const { daten } = useApp();
    const offene = daten.calls.filter(offen).slice().reverse();
    const neu = neueAntworten(daten.fragen);
    if (!offene.length)
        return null;
    return (_jsxs("section", { class: "heute-calls", "aria-labelledby": "oc-titel", children: [_jsxs("div", { class: "zeile", children: [_jsx("h3", { id: "oc-titel", children: "Offene Calls" }), _jsx("a", { class: "meta", href: "#/calls", children: "Alle Calls" })] }), _jsx("ul", { class: "call-liste", children: offene.map((c) => _jsx("li", { children: _jsx(CallZeile, { c: c, neu: neu.has(`call:${c.id}`), ohneLeiter: true }) }, c.id)) })] }));
}
function Nebenbei() {
    const { daten } = useApp();
    const tl = termine(daten);
    const markt = daten.stand.markt;
    return (_jsxs("section", { class: "nebenbei", "aria-label": "Termine, M\u00E4rkte und B\u00F6rsen", children: [tl.length > 0 && _jsxs(_Fragment, { children: [_jsx("h3", { children: "N\u00E4chste Termine" }), _jsx("ul", { class: "zeilen termine", children: tl.map((x, i) => _jsxs("li", { children: [_jsx("span", { children: datum(x.d) }), _jsx("span", { children: x.was })] }, i)) })] }), markt && markt.werte.length > 0 && _jsxs(_Fragment, { children: [_jsxs("h3", { children: ["M\u00E4rkte, Schluss ", datum(markt.stand, false)] }), _jsx("ul", { class: "zeilen maerkte", children: markt.werte.slice(0, 8).map((m) => _jsxs("li", { children: [_jsx("span", { title: m.name, children: marktName(m.symbol, m.name) }), _jsx(Veraenderung, { x: m.d1 })] }, m.symbol)) })] }), _jsx(Boersenuhr, {})] }));
}
export function AusgabeSeite({ id, ganz }) {
    const { daten } = useApp();
    const a = daten.ausgaben.find((x) => x.id === id);
    const start = useRef(null);
    if (!a)
        return _jsxs(Leer, { titel: "Diese Ausgabe gibt es nicht.", children: ["Vielleicht ist der Link alt. ", _jsx("a", { href: "#/", children: "Zur neuesten Ausgabe" })] });
    const i = daten.ausgaben.indexOf(a);
    const neuer = daten.ausgaben[i - 1], aelter = daten.ausgaben[i + 1];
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
    return (_jsxs("div", { class: "spalte", onTouchStart: (e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }, onTouchEnd: ganz ? undefined : wischen, children: [_jsx("p", { children: _jsx("a", { href: ganz ? uebersicht(daten, a) : "#/", class: "meta", children: ganz ? "← Übersicht dieser Ausgabe" : "← Zur neuesten Ausgabe" }) }), ganz ? _jsx(AusgabeAnsicht, { a: a }) : _jsxs(_Fragment, { children: [_jsx(AusgabeKopf, { a: a }), _jsx(Inhalt, { a: a }), (neuer || aelter) && (_jsxs("nav", { class: "blaettern", "aria-label": "Weitere Ausgaben", children: [neuer && _jsxs("a", { class: "neuer", href: uebersicht(daten, neuer), children: [_jsx("span", { class: "kapital", children: "\u2190 Neuer" }), _jsx("b", { children: neuer.titel })] }), aelter && _jsxs("a", { class: "frueher", href: `#/ausgabe/${aelter.id}`, children: [_jsx("span", { class: "kapital", children: "Fr\u00FCher \u2192" }), _jsx("b", { children: aelter.titel })] })] }))] })] }));
}
export function KapitelSeite({ id, n }) {
    const { daten, chat } = useApp();
    const a = daten.ausgaben.find((x) => x.id === id);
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
    return (_jsxs("div", { class: "spalte kapitel-seite", onTouchStart: (e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }, onTouchEnd: wischen, children: [_jsx("p", { children: _jsxs("a", { href: uebersicht(daten, a), class: "meta", children: ["\u2190 ", a.titel] }) }), _jsx("nav", { class: "fortschritt", "aria-label": "Kapitel dieser Ausgabe", children: k.map((y, j) => _jsx("a", { href: hin(j), class: j <= i ? "da" : "", "aria-current": j === i ? "page" : undefined, "aria-label": `Kapitel ${j + 1}: ${y.titel}` }, j)) }), _jsxs("p", { class: "meta", children: ["Kapitel ", i + 1, " von ", k.length, lesezeit(x.text) > 1 ? ` · ${lesezeit(x.text)} Min.` : ""] }), _jsx("h1", { class: `kapitel-titel ${laenge(x.titel)}`, children: x.titel }), mitListe && _jsx(Kandidatenliste, { k: kand }), x.art === "text" && (mitListe
                ? _jsxs("details", { class: "mehr", children: [_jsx("summary", { children: "Ganze Pr\u00FCfung lesen" }), _jsx(Text, { text: x.text, belege: belege, oeffnen: setQuelle })] })
                : _jsx(Text, { text: x.text, belege: belege, oeffnen: setQuelle })), x.art === "entscheide" && _jsxs(_Fragment, { children: [_jsx(Entscheide, { a: a, belege: belege, oeffnen: setQuelle }), _jsx(Entstehung, { a: a })] }), _jsxs("div", { class: "knopfreihe", children: [_jsxs("button", { class: "knopf leise", onClick: () => chat({ art: "ausgabe", id: a.id, titel: a.titel }), children: [_jsx(Zeichen, { n: "frage" }), "Frage zu dieser Ausgabe"] }), belege.reihenfolge.length > 0 && _jsx("button", { class: "knopf leise", onClick: () => setQuelle(belege.reihenfolge[0]), children: quellen(belege.reihenfolge.length) })] }), _jsxs("nav", { class: "blaettern", "aria-label": "Weitere Kapitel", children: [i > 0 && _jsxs("a", { class: "neuer", href: hin(i - 1), children: [_jsx("span", { class: "kapital", children: "\u2190 Zur\u00FCck" }), _jsx("b", { children: k[i - 1].titel })] }), i + 1 < k.length ? _jsxs("a", { class: "frueher", href: hin(i + 1), children: [_jsx("span", { class: "kapital", children: "Weiter \u2192" }), _jsx("b", { children: k[i + 1].titel })] })
                        : _jsxs("a", { class: "frueher", href: uebersicht(daten, a), children: [_jsx("span", { class: "kapital", children: "Fertig" }), _jsx("b", { children: "Zur \u00DCbersicht" })] })] }), quelle && _jsx(Quellen, { belege: belege.reihenfolge, aktiv: quelle, fakten: faktKarte, zu: () => setQuelle(null) })] }));
}
const URTEIL = { ja: "Ja", nein: "Nein", bedingt: "Bedingt" };
function Kandidatenliste({ k }) {
    return (_jsx("ul", { class: "kandidaten", children: k.map((x, j) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsxs("b", { children: [x.name, x.symbol ? _jsxs("span", { class: "meta", children: [" ", x.symbol] }) : null] }), _jsx("span", { class: `urteil ${x.urteil}`, children: URTEIL[x.urteil] || x.urteil })] }), _jsx("p", { class: "meta", children: x.grund.replace(/\s*\[[^\]]+\]/g, "") })] }, j))) }));
}
function Entscheide({ a, belege, oeffnen }) {
    const { daten } = useApp();
    const neue = daten.calls.filter((c) => c.ausgabe_id === a.id);
    return _jsxs(_Fragment, { children: [a.bester_kandidat && (_jsxs("aside", { class: "kasten", "aria-label": "Bester Kandidat", children: [_jsx("h3", { children: "Bester gepr\u00FCfter Kandidat" }), _jsxs("div", { class: "entscheid", children: [_jsx("span", { class: `entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : ""}`, children: a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt" }), _jsxs("span", { class: "meta", children: [a.bester_kandidat.name, " (", a.bester_kandidat.symbol, ")"] })] }), _jsx(Text, { text: a.bester_kandidat.begruendung, belege: belege, oeffnen: oeffnen })] })), a.diesmal_nichts && _jsxs("aside", { class: "kasten", "aria-label": "Diesmal nichts", children: [_jsx("h3", { children: "Diesmal nichts" }), _jsx("p", { class: "lese", children: "Die Redaktion kauft in dieser Ausgabe nichts Neues." })] }), (a.haltungen || []).length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `h-${a.id}`, children: [_jsx("h2", { id: `h-${a.id}`, children: "Haltung zu den offenen Calls" }), _jsx("ul", { class: "liste-schlicht", children: a.haltungen.map((h) => {
                            const c = callVon(daten, h.call);
                            return (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("a", { href: `#/call/${h.call}`, class: "call-link", children: c?.name || h.call }), _jsx(Haltungsmarke, { h: h.haltung, text: HALTUNG[h.haltung] || h.haltung })] }), _jsx(Text, { text: h.begruendung, belege: belege, oeffnen: oeffnen }), h.aenderung && Object.keys(h.aenderung).length > 0 && (_jsxs("p", { class: "meta", children: ["Neu: ", Object.entries(h.aenderung).map(([k2, v]) => `${k2 === "horizont_bis" ? "Horizont" : k2 === "kursziel" ? "Ziel" : k2 === "stopp" ? "Stopp" : "Plan"} ${typeof v === "number" ? kurs(v) : k2 === "horizont_bis" ? datum(String(v)) : String(v)}`).join(", ")] }))] }, h.call));
                        }) })] })), neue.length > 0 && (_jsxs("section", { class: "abschnitt", "aria-labelledby": `n-${a.id}`, children: [_jsx("h2", { id: `n-${a.id}`, children: neue.length === 1 ? "Neuer Call" : "Neue Calls" }), _jsx("ul", { class: "call-liste", children: neue.map((c) => _jsx("li", { children: _jsx(CallZeile, { c: c }) }, c.id)) })] }))] });
}
function Entstehung({ a }) {
    const k = a.kennzahlen || {};
    return (_jsxs("details", { class: "mehr abstand-o", children: [_jsx("summary", { children: "So entstand diese Ausgabe" }), _jsxs("div", { class: "lese klein", children: [_jsxs("p", { children: ["Statut ", a.statut_version, ". Faktenpr\u00FCfung: ", String(k.aussagen_geprueft ?? a.faktenpruefung?.geprueft ?? "–"), " Aussagen gepr\u00FCft, ", String(k.aussagen_gestrichen ?? (a.faktenpruefung?.gestrichen || []).length), " beanstandet und gestrichen oder neu belegt."] }), (a.faktenpruefung?.gestrichen || []).length > 0 && _jsx("ul", { children: a.faktenpruefung.gestrichen.map((g, j) => _jsxs("li", { children: [_jsx("s", { children: g.satz }), g.grund ? ` – ${g.grund}` : ""] }, j)) }), (a.gegenlesung || []).length > 0 && _jsxs(_Fragment, { children: [_jsx("p", { children: _jsx("strong", { children: "Einw\u00E4nde des Gegenlesers und Antworten des Autors" }) }), a.gegenlesung.map((g, j) => _jsxs("p", { children: [j + 1, ". ", g.einwand, _jsx("br", {}), _jsx("em", { children: "Antwort:" }), " ", g.antwort, g.geaendert ? " (geändert)" : ""] }, j))] }), Object.keys(a.modelle || {}).length > 0 && _jsxs("p", { class: "meta", children: ["Modelle: ", Object.entries(a.modelle).map(([r, m]) => `${r} ${m}`).join(", "), ".", Object.keys(a.tokens || {}).length > 0 && ` Gemessene Tokens: ${Object.entries(a.tokens).map(([r, t]) => `${r} ${t.toLocaleString("de-CH")}`).join(", ")}.`] })] })] }));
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
                                : f ? _jsxs(_Fragment, { children: [_jsx("div", { class: "aussage", children: f.aussage }), f.original && _jsxs("p", { class: "meta", children: ["Original: \u00AB", f.original, "\u00BB", f.uebersetzung ? ` – ${f.uebersetzung}` : ""] }), _jsxs("div", { class: "meta zeile", children: [_jsxs("span", { class: `stufe ${f.stufe}`, title: f.stufe === "A" ? "Primärquelle" : f.stufe === "B" ? "Etabliertes Medium oder Datenanbieter" : "Übrige Quelle", children: ["Stufe ", f.stufe] }), _jsx("a", { href: f.quelle_url, target: "_blank", rel: "noopener noreferrer", children: f.quelle_titel || new URL(f.quelle_url).hostname }), _jsx("span", { children: datum(f.quelle_datum) })] })] }) : _jsxs("div", { class: "meta", children: ["Beleg ", id, " wird geladen."] }) })] }, id));
            }) }) }));
}
