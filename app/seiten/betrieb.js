import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from "preact/hooks";
import { useApp, zeugnis as zeugnisVon } from "../kontext.js";
import { einstellungSetzen, quellenSchluesselSetzen, quellenSchluesselStand, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import { anteil, chf, datum, wann } from "../format.js";
import { Blatt, Hinweis, Klapp } from "../ui.js";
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
    const n = q.geprueft ?? 0;
    return q.status === "ok" ? `${n} ${n === 1 ? "Reihe" : "Reihen"} geprüft` : s;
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
    const letzte = [];
    for (const l of daten.laeufe)
        if (!letzte.some((x) => x.art === l.art))
            letzte.push(l);
    const woche = Date.now() - 7 * 864e5;
    const fehler = daten.laeufe.filter((l) => l.status === "fehler" && !letzte.includes(l) && Date.parse(l.start_at) > woche);
    const za = zeugnisVon(daten), q = za?.probe.qualitaet || za?.offiziell.qualitaet;
    const familie = (a) => a.split("-")[0];
    const behoben = (l) => daten.laeufe.some((x) => familie(x.art) === familie(l.art) && x.status === "ok" && x.start_at > l.start_at);
    return (_jsxs("div", { class: "spalte", children: [_jsxs("div", { class: "seitentitel", children: [_jsx("h1", { children: "Betrieb" }), _jsx("button", { class: "knopf leise klein", onClick: () => neuLaden(), children: "Neu laden" })] }), vorschlaege.map((s) => (_jsx("div", { class: "abschnitt", children: _jsxs(Hinweis, { achtung: true, children: ["Der Ombudsmann schl\u00E4gt Statut ", s.version, " vor: ", s.begruendung, _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf", onClick: () => setStatut(s), children: "Vorschlag lesen und entscheiden" }) })] }) }, s.version))), !einsatz.klein && !einsatz.normal && !einsatz.gross && (_jsx("div", { class: "abschnitt", children: _jsxs(Hinweis, { children: ["Die Einsatzbetr\u00E4ge fehlen. Ohne sie schl\u00E4gt die Ordermaske keinen Betrag vor.", _jsx("div", { class: "knopfreihe", children: _jsx("button", { class: "knopf leise klein", onClick: () => document.getElementById("einst")?.scrollIntoView({ block: "start" }), children: "Betr\u00E4ge festlegen" }) })] }) })), _jsxs("section", { "aria-labelledby": "laeufe", children: [_jsx("h2", { id: "laeufe", class: "abschnitt-titel", children: "Letzte L\u00E4ufe" }), _jsxs("ul", { class: "liste-schlicht", children: [[...letzte, ...fehler].map((l) => (_jsxs("li", { children: [_jsxs("div", { class: "zeile", children: [_jsx("strong", { children: LAUF[l.art] || l.art }), _jsx("span", { class: `marke${l.status === "fehler" ? " verlust" : l.status === "teilweise" ? " achtung" : ""}`, children: STATUS[l.status] || l.status })] }), _jsxs("div", { class: "meta", children: [wann(l.start_at), l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : "", l.status === "fehler" ? `; ${behoben(l) ? "der nächste Lauf lief wieder durch" : "läuft beim nächsten Mal erneut"}` : l.text ? `; ${l.text}` : ""] }), l.status === "fehler" && l.text && _jsxs("details", { class: "mehr", children: [_jsx("summary", { children: "Technische Meldung" }), _jsx("pre", { class: "fehler-text", children: l.text })] })] }, l.id))), !daten.laeufe.length && _jsx("li", { class: "meta", children: "Noch keine L\u00E4ufe." })] }), _jsx("p", { class: "meta", children: "Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an B\u00F6rsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-B\u00F6rsenschluss." })] }), _jsxs("div", { class: "klapp-liste abstand-gross", children: [_jsxs(Klapp, { titel: "Datenqualit\u00E4t", vorschau: dq ? `${dq.gegengeprueft} von ${dq.reihen} Kursreihen mit Zweitquelle geprüft, ${dq.abweichung_ueber_2_prozent ? `${dq.abweichung_ueber_2_prozent} mit Abweichung über 2 %` : "keine Abweichung über 2 %"}` : "Noch kein Werk-Lauf", children: [dq && _jsxs("p", { class: "meta", children: ["Stand ", datum(dq.stand), "; ", dq.ohne_yahoo, " Reihen ohne Antwort von Yahoo", dq.luecken_gefuellt ? `; ${dq.luecken_gefuellt} fehlende Schlusskurse aus Zweitquellen ergänzt` : "", "."] }), dq?.quellen ? _jsx("ul", { class: "zeilen abstand-o", children: QUELLEN.filter(([k]) => dq.quellen[k]).map(([k, n]) => _jsxs("li", { children: [_jsx("span", { children: n }), _jsx("span", { children: quelleText(dq.quellen[k]) })] }, k)) }) : null, dq?.auffaellig?.length ? _jsxs(_Fragment, { children: [_jsx("h3", { class: "abstand-o", children: "Abweichungen \u00FCber 0.5 %" }), _jsx("ul", { class: "zeilen", children: dq.auffaellig.map((a) => _jsxs("li", { children: [_jsxs("span", { children: [a.symbol, ", ", datum(a.datum), ", ", a.quelle] }), _jsxs("span", { children: [a.abw > 0 ? "+" : "", a.abw.toFixed(2), " %"] })] }, a.symbol + a.datum)) })] }) : null, dq?.luecken?.length ? _jsxs(_Fragment, { children: [_jsx("h3", { class: "abstand-o", children: "Fehlende Schlusskurse" }), _jsx("p", { class: "meta", children: "Holt der n\u00E4chste Werk-Lauf nach, sobald Yahoo den Tag liefert." }), _jsx("ul", { class: "zeilen", children: dq.luecken.map((l) => _jsxs("li", { children: [_jsxs("span", { children: [l.symbol, ", ", datum(l.datum)] }), _jsx("span", { children: l.grund })] }, l.symbol + l.datum)) })] }) : null] }), q && _jsx(Klapp, { titel: "Qualit\u00E4t der Redaktion", vorschau: `${anteil(q.halluzinationsrate)} der Aussagen beanstandet, ${q.haltungen_fehlend ? `${q.haltungen_fehlend} Haltungen fehlen` : "keine Haltung fehlt"}`, children: _jsxs("ul", { class: "zeilen", children: [_jsxs("li", { children: [_jsx("span", { children: "Beanstandete Aussagen" }), _jsxs("span", { children: [q.aussagen_gestrichen, " von ", q.aussagen_geprueft, " (", anteil(q.halluzinationsrate), ")"] })] }), _jsxs("li", { children: [_jsx("span", { children: "Fehlende Haltungen" }), _jsxs("span", { children: [q.haltungen_fehlend, " von ", q.haltungen_noetig, " (", anteil(q.laehmungsrate), ")"] })] }), _jsxs("li", { children: [_jsx("span", { children: "Klarer Entscheid zum besten Kandidaten" }), _jsx("span", { children: anteil(q.kandidat_klar_quote) })] }), _jsxs("li", { children: [_jsx("span", { children: "Ausgaben ohne neuen Kauf" }), _jsx("span", { children: anteil(q.diesmal_nichts_quote) })] })] }) }), _jsx(Klapp, { titel: "Statut", vorschau: inKraft ? `Fassung ${inKraft.version}${inKraft.version.startsWith("0.") ? ", Probebetrieb" : ""}, seit ${datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at)}` : "Kein Statut in Kraft", children: inKraft && _jsxs("button", { class: "knopf leise", onClick: () => setStatut(inKraft), children: ["Statut ", inKraft.version, " lesen"] }) })] }), _jsxs("section", { "aria-labelledby": "einst", class: "abstand-gross", children: [_jsx("h2", { id: "einst", class: "abschnitt-titel", children: "Einsatz in der Ordermaske" }), _jsx("p", { class: "meta", children: "Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschl\u00E4gt." }), _jsxs("form", { onSubmit: speichern, class: "felder drei", children: [["klein", "normal", "gross"].map((k) => (_jsxs("label", { class: "feld", children: [k, " (CHF)", _jsx("input", { inputMode: "numeric", value: e[k], onInput: (x) => setE({ ...e, [k]: x.target.value }) })] }, k))), _jsx("button", { class: "knopf", type: "submit", children: "Speichern" })] }), meldung && _jsx("p", { class: "meta", role: "status", children: meldung }), _jsxs("p", { class: "meta", children: ["Gespeichert: klein ", chf(einsatz.klein), ", normal ", chf(einsatz.normal), ", gross ", chf(einsatz.gross), "."] })] }), _jsx(QuellenSchluessel, { wirkung: {
                    massive: dq?.quellen?.massive?.status === "ok" ? `heute ${dq.quellen.massive.geprueft} Kursreihen gegengeprüft` : dq?.quellen?.massive ? quelleText(dq.quellen.massive) : null,
                    eodhd: dq?.quellen?.eodhd?.status === "ok" ? `heute ${dq.quellen.eodhd.geprueft} Kursreihen gegengeprüft (Gratis-Limit)` : dq?.quellen?.eodhd ? quelleText(dq.quellen.eodhd) : null,
                    sec: Object.keys(daten.insider || {}).length ? `Insider-Geschäfte für ${Object.keys(daten.insider).length} US-Titel` : "Insider-Daten ab dem nächsten Abendlauf",
                } }), _jsx("hr", { class: "trenner" }), _jsxs("section", { children: [_jsxs("p", { class: "meta", children: ["Daten geladen ", wann(daten.geladen), ". Trendwerk 4.0."] }), !TEST && _jsx("button", { class: "knopf leise", onClick: async () => { try {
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
    { n: "sec_kontakt", k: "sec", name: "Kontakt für die SEC", wo: "Regeln der SEC: Abrufe brauchen eine Absenderadresse, eine Wegwerfadresse genügt", url: "https://www.sec.gov/os/accessing-edgar-data" },
];
function QuellenSchluessel({ wirkung }) {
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
    return (_jsxs("section", { "aria-labelledby": "qs", class: "abstand-gross", children: [_jsx("h2", { id: "qs", class: "abschnitt-titel", children: "Schl\u00FCssel f\u00FCr Datenquellen" }), _jsx("p", { class: "meta", children: "Massive und EODHD pr\u00FCfen die Kurse still gegen eine zweite Quelle. Mit der SEC-Adresse holt der Abendlauf Insider-Gesch\u00E4fte deiner US-Titel; sie stehen im Positionsblatt. Gelesen werden die Schl\u00FCssel nur vom Abendlauf, angezeigt nie." }), SCHLUESSEL.map((s) => (_jsxs("form", { class: "felder abstand-o", onSubmit: (e) => speichern(e, s.n), children: [_jsxs("label", { class: "feld", children: [s.name, ": ", stand === null ? "…" : stand[s.k] ? `hinterlegt seit ${datum(stand[s.k])}${wirkung[s.k] ? `, ${wirkung[s.k]}` : ""}` : "fehlt", _jsxs("span", { class: "reihe", children: [_jsx("input", { type: s.k === "sec" ? "email" : "password", autoComplete: "off", spellcheck: false, placeholder: s.k === "sec" ? "E-Mail-Adresse" : "Schlüssel einfügen", value: wert[s.n] || "", onInput: (x) => setWert({ ...wert, [s.n]: x.target.value }) }), (wert[s.n] || "").trim() && _jsx("button", { class: "knopf", type: "submit", children: "Speichern" })] })] }), _jsx("p", { class: "meta", children: _jsx("a", { href: s.url, target: "_blank", rel: "noopener noreferrer", children: s.wo }) })] }, s.n))), meldung && _jsx("p", { class: "meta", role: "status", children: meldung })] }));
}
