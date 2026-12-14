import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from "preact/hooks";
import { useApp } from "../kontext.js";
import { einstellungSetzen, quellenSchluesselSetzen, quellenSchluesselStand, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import { chf, datum, wann } from "../format.js";
import { Blatt, Hinweis } from "../ui.js";
const LAUF = { ausgabe: "Redaktion: Ausgabe", eilmeldung: "Redaktion: Eilmeldung", quartal: "Ombudsmann", these: "Redaktion: These",
    auskunft: "Auskunft", "werk-alles": "Werk: Kurse, Bewertung, Depot", "werk-markt": "Werk: Kurse und Bewertung", "werk-depot": "Werk: Depot", "werk-daten": "Werk: Datenfakten" };
const STATUS = { ok: "erledigt", teilweise: "teilweise", fehler: "Fehler", nichts: "nichts zu tun", laeuft: "läuft" };
const QUELLE = {
    ok: "läuft", nicht_gebraucht: "heute nicht gebraucht", schluessel_fehlt: "ohne Schlüssel",
    schluessel_abgelehnt: "Schlüssel abgelehnt", tageslimit: "Tageslimit erreicht", keine_antwort: "keine Antwort", leer: "ohne Daten",
};
const QUELLEN = [["ezb_devisen", "EZB (Devisen)"], ["six", "SIX (Schweiz)"], ["cboe", "Cboe (S&P 500, VIX, US-Zins)"],
    ["stoxx", "STOXX (Euro Stoxx 50)"], ["fred", "FRED (Nasdaq-100)"], ["massive", "Massive (US-Aktien)"], ["eodhd", "EODHD (Europa, Kanada)"],
    ["stooq", "Stooq"], ["stooq_aktien", "Stooq"]];
function quelleText(q) {
    if (!q)
        return "kein Stand";
    const s = QUELLE[q.status || ""] || q.status || "kein Stand";
    return q.status === "ok" ? `${q.geprueft ?? 0} Reihen geprüft` : s;
}
export function Betrieb() {
    const { daten, neuLaden } = useApp();
    const [statut, setStatut] = useState(null);
    const inKraft = daten.statut.find((s) => s.status === "in_kraft");
    const vorschlaege = daten.statut.filter((s) => s.status === "vorgeschlagen");
    const dq = daten.stand.datenqualitaet;
    const einsatz = daten.einstellungen.einsatz_chf || {};
    const [e, setE] = useState({ klein: String(einsatz.klein ?? ""), normal: String(einsatz.normal ?? ""), gross: String(einsatz.gross ?? "") });
    const [meldung, setMeldung] = useState("");
    const speichern = async (ev) => {
        ev.preventDefault();
        const w = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Number(v) || 0]));
        try {
            await einstellungSetzen("einsatz_chf", w);
            setMeldung("Gespeichert.");
            await neuLaden();
        }
        catch (x) {
            setMeldung(`Nicht gespeichert: ${x.message}`);
        }
    };
    const tokensSumme = (t) => Object.values(t || {}).reduce((a, b) => a + (Number(b) || 0), 0);
    return (_jsxs("div", { class: "spalte", children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Betrieb" }), _jsx("button", { class: "knopf leise", onClick: () => neuLaden(), children: "Neu laden" })] }), vorschlaege.map((s) => (_jsx("div", { class: "abschnitt", children: _jsxs(Hinweis, { achtung: true, children: ["Der Ombudsmann schl\u00E4gt Statut ", s.version, " vor: ", s.begruendung, _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf", onClick: () => setStatut(s), children: "Vorschlag lesen und entscheiden" }) })] }) }, s.version))), _jsxs("section", { "aria-labelledby": "laeufe", children: [_jsx("h2", { id: "laeufe", class: "abschnitt-titel", children: "L\u00E4ufe" }), _jsx("p", { class: "meta", children: "Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an B\u00F6rsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-B\u00F6rsenschluss." }), _jsxs("ul", { class: "liste-schlicht", children: [daten.laeufe.map((l) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("strong", { children: LAUF[l.art] || l.art }), _jsx("span", { class: `marke${l.status === "fehler" ? " verlust" : l.status === "teilweise" ? " achtung" : ""}`, children: STATUS[l.status] || l.status })] }), _jsxs("div", { class: "meta", children: [wann(l.start_at), l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : "", l.text ? `; ${l.text}` : ""] }), tokensSumme(l.tokens) > 0 && _jsxs("div", { class: "meta", children: ["Gemessene Tokens: ", Object.entries(l.tokens).map(([r, t]) => `${r} ${Number(t).toLocaleString("de-CH")}`).join(", ")] })] }, l.id))), !daten.laeufe.length && _jsx("li", { class: "meta", children: "Noch keine L\u00E4ufe." })] })] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "statut", children: [_jsx("h2", { id: "statut", class: "abschnitt-titel", children: "Statut" }), inKraft ? _jsxs("p", { children: ["In Kraft: Fassung ", inKraft.version, inKraft.version.startsWith("0.") ? " (Probebetrieb)" : "", ", seit ", datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at), ". ", _jsx("button", { class: "knopf leise klein", onClick: () => setStatut(inKraft), children: "Lesen" })] }) : _jsx("p", { class: "meta", children: "Kein Statut in Kraft." })] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "dq", children: [_jsx("h2", { id: "dq", class: "abschnitt-titel", children: "Datenqualit\u00E4t" }), dq ? _jsxs("p", { children: ["Stand ", datum(dq.stand), ": ", dq.reihen, " Kursreihen, ", dq.gegengeprueft, " mit Zweitquelle gepr\u00FCft, ", dq.abweichung_ueber_2_prozent, " mit Abweichung \u00FCber 2 %, ", dq.ohne_yahoo, " ohne Antwort von Yahoo."] }) : _jsx("p", { class: "meta", children: "Noch kein Werk-Lauf." }), dq?.quellen ? _jsx("ul", { class: "zeilen abstand-o", children: QUELLEN.filter(([k]) => dq.quellen[k]).map(([k, n]) => _jsxs("li", { children: [_jsx("span", { children: n }), _jsx("span", { children: quelleText(dq.quellen[k]) })] }, k)) }) : null, dq?.auffaellig?.length ? _jsxs(_Fragment, { children: [_jsx("h3", { children: "Abweichungen \u00FCber 0.5 %" }), _jsx("ul", { class: "zeilen", children: dq.auffaellig.map((a) => _jsxs("li", { children: [_jsxs("span", { children: [a.symbol, " \u00B7 ", datum(a.datum), " \u00B7 ", a.quelle] }), _jsxs("span", { children: [a.abw > 0 ? "+" : "", a.abw.toFixed(2), " %"] })] }, a.symbol + a.datum)) })] }) : dq?.quellen ? _jsx("p", { class: "meta", children: "Keine Abweichung \u00FCber 0.5 % zwischen Yahoo und den Zweitquellen." }) : null] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "einst", children: [_jsx("h2", { id: "einst", class: "abschnitt-titel", children: "Einsatz in der Ordermaske" }), _jsx("p", { class: "meta", children: "Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschl\u00E4gt." }), _jsxs("form", { onSubmit: speichern, class: "felder drei", children: [["klein", "normal", "gross"].map((k) => (_jsxs("label", { class: "feld", children: [k, " (CHF)", _jsx("input", { inputMode: "numeric", value: e[k], onInput: (x) => setE({ ...e, [k]: x.target.value }) })] }, k))), _jsx("button", { class: "knopf", type: "submit", children: "Speichern" })] }), meldung && _jsx("p", { class: "meta", role: "status", children: meldung }), _jsxs("p", { class: "meta", children: ["Aktuell: klein ", chf(einsatz.klein), ", normal ", chf(einsatz.normal), ", gross ", chf(einsatz.gross), "."] })] }), _jsx("hr", { class: "trenner" }), _jsx(QuellenSchluessel, {}), _jsx("hr", { class: "trenner" }), _jsxs("section", { children: [_jsxs("p", { class: "meta", children: ["Daten geladen ", wann(daten.geladen), ". Trendwerk 3.4."] }), !TEST && _jsx("button", { class: "knopf leise", onClick: async () => { try {
                            await client().auth.signOut();
                        }
                        catch { } vergessen(); location.reload(); }, children: "Abmelden" })] }), statut && _jsx(StatutBlatt, { s: statut, zu: () => setStatut(null) })] }));
}
function StatutBlatt({ s, zu }) {
    const { neuLaden } = useApp();
    const [meldung, setMeldung] = useState("");
    const entscheiden = async (ja) => {
        try {
            await statutEntscheiden(s.version, ja);
            setMeldung(ja ? `Statut ${s.version} ist in Kraft.` : "Abgelehnt.");
            await neuLaden();
        }
        catch (e) {
            setMeldung(`Nicht gespeichert: ${e.message}`);
        }
    };
    return (_jsxs(Blatt, { titel: `Statut ${s.version}`, zu: zu, children: [s.status === "vorgeschlagen" && _jsx(Hinweis, { achtung: true, children: "Vorschlag des Ombudsmanns. Er tritt nur mit deinem Ja in Kraft und gilt ab der n\u00E4chsten Ausgabe." }), _jsx("div", { class: "statut-text", children: s.text }), s.status === "vorgeschlagen" && (_jsxs("div", { class: "knopfreihe", children: [_jsx("button", { class: "knopf", onClick: () => entscheiden(true), children: "Ja, in Kraft setzen" }), _jsx("button", { class: "knopf leise", onClick: () => entscheiden(false), children: "Ablehnen" })] })), meldung && _jsx("p", { class: "meta", role: "status", children: meldung })] }));
}
const SCHLUESSEL = [
    { n: "massive_apikey", k: "massive", name: "Massive (US-Aktien)", wo: "Dashboard → Keys → «Copy to Clipboard»", url: "https://massive.com/dashboard/keys" },
    { n: "eodhd_apikey", k: "eodhd", name: "EODHD (Europa, Kanada, SMI)", wo: "Dashboard → «API token» markieren und kopieren", url: "https://eodhd.com/cp/dashboard" },
    { n: "sec_kontakt", k: "sec", name: "SEC-Kontakt", wo: "deine E-Mail; die SEC verlangt einen Absender", url: "https://www.sec.gov/os/accessing-edgar-data" },
];
function QuellenSchluessel() {
    const [stand, setStand] = useState(null);
    const [wert, setWert] = useState({});
    const [meldung, setMeldung] = useState("");
    useEffect(() => { quellenSchluesselStand().then(setStand).catch(() => setStand({})); }, []);
    const speichern = async (ev, n) => {
        ev.preventDefault();
        try {
            await quellenSchluesselSetzen(n, wert[n] || "");
            setWert({ ...wert, [n]: "" });
            setStand(await quellenSchluesselStand());
            setMeldung("Gespeichert.");
        }
        catch (e) {
            setMeldung(e.message);
        }
    };
    return (_jsxs("section", { "aria-labelledby": "qs", children: [_jsx("h2", { id: "qs", class: "abschnitt-titel", children: "Schl\u00FCssel f\u00FCr Datenquellen" }), _jsx("p", { class: "meta", children: "Zweitquellen f\u00FCr die Kurse und der Absender f\u00FCr die SEC; nie angezeigt." }), SCHLUESSEL.map((s) => (_jsxs("form", { class: "felder abstand-o", onSubmit: (e) => speichern(e, s.n), children: [_jsxs("label", { class: "feld", children: [s.name, ": ", stand?.[s.k] ? `hinterlegt seit ${datum(stand[s.k])}` : "fehlt", _jsx("input", { type: s.k === "sec" ? "email" : "password", autoComplete: "off", spellcheck: false, placeholder: s.k === "sec" ? "E-Mail-Adresse" : "Schlüssel einfügen", value: wert[s.n] || "", onInput: (x) => setWert({ ...wert, [s.n]: x.target.value }) })] }), _jsxs("p", { class: "meta", children: ["Wo: ", _jsx("a", { href: s.url, target: "_blank", rel: "noopener noreferrer", children: s.wo })] }), _jsx("button", { class: "knopf", type: "submit", disabled: !(wert[s.n] || "").trim(), children: "Speichern" })] }, s.n))), meldung && _jsx("p", { class: "meta", role: "status", children: meldung })] }));
}
