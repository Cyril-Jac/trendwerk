import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
// Betrieb: Läufe mit Modellen und gemessenen Tokens, Statut (in Kraft, Vorschläge mit Ja/Nein), Datenqualität, Einstellungen.
import { useState } from "preact/hooks";
import { useApp } from "../kontext.js";
import { einstellungSetzen, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import { chf, datum, wann } from "../format.js";
import { Blatt, Hinweis } from "../ui.js";
const LAUF = { ausgabe: "Redaktion: Ausgabe", eilmeldung: "Redaktion: Eilmeldung", quartal: "Ombudsmann", these: "Redaktion: These",
    auskunft: "Auskunft", "werk-alles": "Werk: Kurse, Bewertung, Depot", "werk-markt": "Werk: Kurse und Bewertung", "werk-depot": "Werk: Depot", "werk-daten": "Werk: Datenfakten" };
const STATUS = { ok: "erledigt", teilweise: "teilweise", fehler: "Fehler", nichts: "nichts zu tun", laeuft: "läuft" };
const QUELLE = {
    ok: "läuft", nicht_gebraucht: "heute nicht gebraucht", schluessel_fehlt: "ohne Schlüssel, Stooq verlangt seit 2026 einen",
    schluessel_abgelehnt: "Schlüssel abgelehnt", tageslimit: "Tageslimit erreicht", keine_antwort: "keine Antwort", leer: "ohne Daten",
};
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
    return (_jsxs("div", { class: "spalte", children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Betrieb" }), _jsx("button", { class: "knopf leise", onClick: () => neuLaden(), children: "Neu laden" })] }), vorschlaege.map((s) => (_jsx("div", { style: "margin-bottom:16px", children: _jsxs(Hinweis, { achtung: true, children: ["Der Ombudsmann schl\u00E4gt Statut ", s.version, " vor: ", s.begruendung, _jsx("div", { class: "knopfreihe", style: "margin-top:8px", children: _jsx("button", { class: "knopf", onClick: () => setStatut(s), children: "Vorschlag lesen und entscheiden" }) })] }) }, s.version))), _jsxs("section", { "aria-labelledby": "laeufe", children: [_jsx("h2", { id: "laeufe", style: "font-size:var(--t-h3);margin-bottom:6px", children: "L\u00E4ufe" }), _jsx("p", { class: "meta", style: "margin-top:0", children: "Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an B\u00F6rsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-B\u00F6rsenschluss." }), _jsxs("ul", { class: "liste-schlicht", children: [daten.laeufe.map((l) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("strong", { style: "font-weight:500", children: LAUF[l.art] || l.art }), _jsx("span", { class: "marke", children: STATUS[l.status] || l.status })] }), _jsxs("div", { class: "meta", children: [wann(l.start_at), l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : "", l.text ? `; ${l.text}` : ""] }), tokensSumme(l.tokens) > 0 && _jsxs("div", { class: "meta", children: ["Gemessene Tokens: ", Object.entries(l.tokens).map(([r, t]) => `${r} ${Number(t).toLocaleString("de-CH")}`).join(", ")] })] }, l.id))), !daten.laeufe.length && _jsx("li", { class: "meta", children: "Noch keine L\u00E4ufe." })] })] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "statut", children: [_jsx("h2", { id: "statut", style: "font-size:var(--t-h3)", children: "Statut" }), inKraft ? _jsxs("p", { children: ["In Kraft: Fassung ", inKraft.version, inKraft.version.startsWith("0.") ? " (Probebetrieb)" : "", ", seit ", datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at), ". ", _jsx("button", { class: "knopf leise", style: "min-height:36px", onClick: () => setStatut(inKraft), children: "Lesen" })] }) : _jsx("p", { class: "meta", children: "Kein Statut in Kraft." })] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "dq", children: [_jsx("h2", { id: "dq", style: "font-size:var(--t-h3)", children: "Datenqualit\u00E4t" }), dq ? _jsxs("p", { children: ["Stand ", datum(dq.stand), ": ", dq.reihen, " Kursreihen, ", dq.gegengeprueft, " mit Zweitquelle gepr\u00FCft, ", dq.abweichung_ueber_2_prozent, " mit Abweichung \u00FCber 2 %, ", dq.ohne_yahoo, " ohne Antwort von Yahoo."] }) : _jsx("p", { class: "meta", children: "Noch kein Werk-Lauf." }), dq?.quellen ? _jsxs("p", { class: "meta", children: ["Zweitquellen: Devisen gegen die Referenzkurse der EZB (", quelleText(dq.quellen.ezb_devisen), "), Aktien und ETF gegen Stooq (", quelleText(dq.quellen.stooq_aktien), ")."] }) : null] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { "aria-labelledby": "einst", children: [_jsx("h2", { id: "einst", style: "font-size:var(--t-h3)", children: "Einsatz in der Ordermaske" }), _jsx("p", { class: "meta", style: "margin-top:4px", children: "Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschl\u00E4gt." }), _jsxs("form", { onSubmit: speichern, style: "display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-items:end", children: [["klein", "normal", "gross"].map((k) => (_jsxs("label", { class: "feld", children: [k, " (CHF)", _jsx("input", { inputMode: "numeric", value: e[k], onInput: (x) => setE({ ...e, [k]: x.target.value }) })] }, k))), _jsx("button", { class: "knopf", type: "submit", style: "grid-column:1/-1;justify-self:start", children: "Speichern" })] }), meldung && _jsx("p", { class: "meta", role: "status", children: meldung }), _jsxs("p", { class: "meta", children: ["Aktuell: klein ", chf(einsatz.klein), ", normal ", chf(einsatz.normal), ", gross ", chf(einsatz.gross), "."] })] }), _jsx("hr", { class: "trenner" }), _jsxs("section", { children: [_jsxs("p", { class: "meta", children: ["Daten geladen ", wann(daten.geladen), ". Trendwerk 3."] }), !TEST && _jsx("button", { class: "knopf leise", onClick: async () => { try {
                            await client().auth.signOut();
                        }
                        catch { /* offline */ } vergessen(); location.reload(); }, children: "Abmelden" })] }), statut && _jsx(StatutBlatt, { s: statut, zu: () => setStatut(null) })] }));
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
    return (_jsxs(Blatt, { titel: `Statut ${s.version}`, zu: zu, children: [s.status === "vorgeschlagen" && _jsx(Hinweis, { achtung: true, children: "Vorschlag des Ombudsmanns. Er tritt nur mit deinem Ja in Kraft und gilt ab der n\u00E4chsten Ausgabe." }), _jsx("div", { class: "statut-text", style: "margin-top:12px", children: s.text }), s.status === "vorgeschlagen" && (_jsxs("div", { class: "knopfreihe", children: [_jsx("button", { class: "knopf", onClick: () => entscheiden(true), children: "Ja, in Kraft setzen" }), _jsx("button", { class: "knopf leise", onClick: () => entscheiden(false), children: "Ablehnen" })] })), meldung && _jsx("p", { class: "meta", role: "status", children: meldung })] }));
}
