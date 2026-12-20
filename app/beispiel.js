import { callsZusammen } from "./daten.js";
const Z = (d, h = "06:12") => `${d}T${h}:00Z`;
const SAETZE = [
    "Der Netzbetreiber im Mittleren Westen hob seine Prognose für den Spitzenbedarf bis 2030 um 18 Prozent an [F-A-2026-12-09-1], die dritte Erhöhung innert eines Jahres.",
    "Gleichzeitig melden die Hersteller Lieferzeiten für Grosstransformatoren von mehr als drei Jahren [F-A-2026-12-09-2], während der Welt-ETF in der Woche 0,4 Prozent zulegte [D:KURS:IUSQ.DE:2026-12-08].",
    "Ich halte diese Kombination für den wichtigsten Befund der Woche: Nachfrage, die schneller wächst als die Kapazität, ist der Stoff, aus dem Preissetzungsmacht entsteht.",
    "Nicht belegt ist bisher, wie viel davon in den Margen ankommt; die Quartalszahlen im Januar werden es zeigen [F-A-2026-10-12-2].",
    "Bei Helvetia Robotik stieg die operative Marge in drei Quartalen von 9 auf 14 Prozent [F-A-2026-12-09-4], die Bewertung liegt unter dem Branchenschnitt [F-A-2026-12-09-5].",
    "Die Filialumsätze von Lumen Retail fielen im November um 4,1 Prozent [F-A-2026-12-09-3], und die Kostenbasis sinkt langsamer als der Umsatz.",
];
function lang(n) {
    let s = "", i = 0;
    while (s.length < n) {
        s += SAETZE[i % SAETZE.length] + (i % 3 === 2 ? "\n\n" : " ");
        i++;
    }
    return s.trim();
}
function ausgaben() {
    const basis = { gegenlesung: [], faktenpruefung: { geprueft: 0, gestrichen: [] }, kennzahlen: {}, statut_version: "0.9",
        modelle: { autor: "claude-opus-5-5", rechercheur: "claude-sonnet-5-5", gegenleser: "claude-opus-5-5", faktenpruefer: "claude-sonnet-5-5" },
        tokens: { autor: 182400, rechercheur: 241900, gegenleser: 61200, faktenpruefer: 98400 }, probe: true, haltungen: [], diesmal_nichts: false };
    return [
        { ...basis, id: "A-2026-12-09", art: "ausgabe", nummer: 4, dachzeile: "Energie und Netze",
            titel: "Der Engpass wandert vom Chip zur Steckdose, und Helvetia Robotik muss noch auf ihren grössten Kunden warten",
            lead: "Rechenzentren bestellen Strom schneller, als Netze wachsen: Der grösste Netzbetreiber im Mittleren Westen hob seine Prognose für den Spitzenbedarf bis 2030 um 18 Prozent an [F-A-2026-12-09-1], und Grosstransformatoren haben Lieferzeiten von mehr als drei Jahren [F-A-2026-12-09-2]. Unser Call auf Pacific Gridworks läuft, die Warnung zu Lumen Retail bleibt [F-A-2026-12-09-3]. Beim besten Kandidaten, Helvetia Robotik, steigt die Marge [F-A-2026-12-09-4], doch ein einziger Kunde steht für 38 Prozent des Umsatzes [F-A-2026-12-09-6]: Diesmal kaufe ich nicht.",
            inhalt: { abschnitte: [
                    { titel: "Was sich seit Montag geändert hat", text: lang(3300) },
                    { titel: "Unsere offenen Calls: Pacific Gridworks läuft, Lumen Retail bleibt eine Warnung", text: "Pacific Gridworks schloss gestern bei 64.20 USD [D:KURS:PGW:2026-12-08], rund 9 Prozent über unserem Einstieg. Die These hält: Der Auftragsbestand stieg im letzten Quartal auf 11.4 Mrd. USD [F-A-2026-10-12-2]. Der Stopp bleibt, das Ziel auch.\n\nZur Warnung auf Lumen Retail: Die Filialumsätze fielen im November erneut [F-A-2026-12-09-3]. Wir bleiben dabei.\n\nDie Order auf Nordlicht Halbleiter ist noch nicht ausgeführt [C-0003]. Das Limit bleibt; ein höherer Preis wäre der Lage nicht angemessen.\n\n" + lang(2600) },
                    { titel: "Was diese Woche zählt", text: lang(2100) },
                    { titel: "Die Kandidaten", text: lang(3500) },
                    { titel: "Der beste Kandidat: Helvetia Robotik, heute nein", text: "Helvetia Robotik baut Antriebe für Lagerroboter und hat ihre Marge in drei Quartalen von 9 auf 14 Prozent gesteigert [F-A-2026-12-09-4]. Die Bewertung liegt mit dem 21-Fachen des erwarteten Gewinns unter dem Durchschnitt der Branche [F-A-2026-12-09-5].\n\nTrotzdem kaufen wir heute nicht. Der grösste Kunde macht 38 Prozent des Umsatzes aus [F-A-2026-12-09-6], und dessen Investitionsplan für 2027 ist noch offen. Erscheint er im Januar mit einem höheren Budget, ändert sich das Urteil.\n\n" + lang(2900) },
                    { titel: "Warum diesmal nichts", text: lang(980) },
                ] },
            bester_kandidat: { symbol: "HRB.SW", name: "Helvetia Robotik", kaufen: false, begruendung: "Marge und Bewertung sprechen dafür, die Abhängigkeit vom grössten Kunden dagegen. Erst dessen Budget für 2027 entscheidet; bis dahin ist der Einsatz nicht gerechtfertigt." },
            haltungen: [
                { call: "C-0001", haltung: "bleibt", begruendung: "Auftragsbestand und Netzprognosen stützen die These; der Kurs liegt über dem Einstieg, Stopp und Ziel bleiben unverändert." },
                { call: "C-0002", haltung: "bleibt", begruendung: "Die Filialumsätze fallen weiter, die Kostenbasis sinkt langsamer als der Umsatz. Kein Grund, die Warnung zurückzunehmen." },
                { call: "C-0003", haltung: "bleibt", begruendung: "Das Limit spiegelt den Preis, ab dem das Chance-Risiko-Verhältnis stimmt. Ein Marktkauf wäre Ungeduld, keine Analyse." },
            ],
            gegenlesung: [
                { einwand: "Die These zu Pacific Gridworks ignoriert, dass Zollerhöhungen auf Stahl die Marge drücken könnten.", antwort: "Berechtigt. Der Abschnitt nennt das Risiko jetzt; die Verträge enthalten laut Bericht Preisgleitklauseln, darum bleibt der Call.", geaendert: true },
                { einwand: "Helvetia Robotik: Warum nicht ein kleiner Einsatz mit Ereignisbedingung?", antwort: "Erwogen. Das Ereignis ist im Januar binär und gut sichtbar; ein bedingter Call kommt, wenn das Budget veröffentlicht wird.", geaendert: false },
            ],
            faktenpruefung: { geprueft: 21, gestrichen: [{ satz: "Die Branche wächst seit zehn Jahren zweistellig.", grund: "ohne Beleg" }] },
            kennzahlen: { aussagen_geprueft: 21, aussagen_gestrichen: 1, haltungen_noetig: 4, haltungen_fehlend: 0, kandidat_klar: true,
                kurz: ["Rechenzentren bestellen Strom schneller, als Netze wachsen: Der Spitzenbedarf bis 2030 steigt um 18 Prozent [F-A-2026-12-09-1], Transformatoren haben über drei Jahre Lieferzeit [F-A-2026-12-09-2].",
                    "Pacific Gridworks liegt 9 Prozent über dem Einstieg [D:KURS:PGW:2026-12-08]; alle drei offenen Calls bleiben, wie sie sind.",
                    "Bester Kandidat ist Helvetia Robotik [F-A-2026-12-09-4], doch ein Kunde steht für 38 Prozent des Umsatzes [F-A-2026-12-09-6]: nein, erst nach dessen Budget im Januar."],
                kandidaten: [{ name: "Helvetia Robotik", symbol: "HRB.SW", urteil: "bedingt", grund: "Marge steigt, aber zu abhängig vom grössten Kunden." },
                    { name: "Erfundene Kabelwerke", symbol: "EKW.DE", urteil: "nein", grund: "Bewertung schon über dem Branchenschnitt." }] },
            veroeffentlicht_at: Z("2026-12-09") },
        { ...basis, id: "E-2026-12-08", art: "eilmeldung", nummer: 3, dachzeile: "Eilmeldung", titel: "Ostwind Logistik: Stopp erreicht, wir sind draussen",
            lead: "Nach der Gewinnwarnung fiel der Kurs durch unseren Stopp. Der Call ist abgeschlossen; die Lehre steht im Text.",
            inhalt: { abschnitte: [{ text: "Ostwind Logistik senkte am Nachmittag die Prognose für das Gesamtjahr [F-E-2026-12-08-1]. Der Kurs öffnete heute unter unserem Stopp; ausgeführt wurde zur Eröffnung, also schlechter als der Stopp selbst.\n\nDie Vorab-Analyse des Scheiterns hatte genau dieses Risiko genannt: die Abhängigkeit von Frachtraten. Wir haben es unterschätzt." }] },
            haltungen: [{ call: "C-0004", haltung: "raus", begruendung: "Der Stopp ist durch eine Kurslücke ausgelöst; die These ist mit der Prognosesenkung gebrochen." }],
            kennzahlen: { aussagen_geprueft: 6, aussagen_gestrichen: 0 }, veroeffentlicht_at: Z("2026-12-08", "21:40") },
        { ...basis, id: "A-2026-12-07", art: "ausgabe", nummer: 2, titel: "Warum wir bei Nordlicht Halbleiter auf einen tieferen Preis warten", dachzeile: "Halbleiter",
            lead: "Die Nachfrage ist da, der Preis noch nicht. Wir legen ein Limit und begründen, warum Geduld hier Teil der These ist.",
            inhalt: { abschnitte: [{ text: "Nordlicht Halbleiter hat die Kapazität für Leistungshalbleiter verdoppelt [F-A-2026-12-07-1]. Wir kaufen, aber nur mit Limit." }] },
            diesmal_nichts: false, kennzahlen: { aussagen_geprueft: 14, aussagen_gestrichen: 0, haltungen_noetig: 3, haltungen_fehlend: 0, kandidat_klar: true },
            bester_kandidat: { symbol: "NLH.DE", name: "Nordlicht Halbleiter", kaufen: true, begruendung: "Kapazität verdoppelt, Bewertung nach dem Rückgang vertretbar; Kauf mit Limit, weil der Kurs noch nicht dort ist, wo das Verhältnis von Chance und Risiko stimmt." },
            veroeffentlicht_at: Z("2026-12-07") },
        { ...basis, id: "A-2026-10-12", art: "ausgabe", nummer: 1, titel: "Erste Ausgabe: Netze, Läden und ein Logistiker", dachzeile: "Zum Start",
            lead: "Drei Calls zum Auftakt: ein Kauf, eine Warnung, ein Logistiker mit engem Stopp.", inhalt: { abschnitte: [{ text: "Die erste Ausgabe im Probebetrieb [F-A-2026-10-12-1]." }] },
            kennzahlen: { aussagen_geprueft: 18, aussagen_gestrichen: 2, haltungen_noetig: 1, haltungen_fehlend: 0, kandidat_klar: true },
            bester_kandidat: { symbol: "PGW", name: "Pacific Gridworks", kaufen: true, begruendung: "Auftragsbestand auf Rekordhoch, Preissetzungsmacht durch knappe Kapazität." }, veroeffentlicht_at: Z("2026-10-12") },
    ];
}
function calls() {
    const b = { probe: true, benchmark_welt: "IUSQ.DE", erstellt_at: Z("2026-10-12") };
    return [
        { ...b, id: "C-0001", ausgabe_id: "A-2026-10-12", art: "kauf", symbol: "PGW", name: "Pacific Gridworks", waehrung: "USD", ausfuehrung: { typ: "markt" },
            these: "Rechenzentren und Elektrifizierung treiben die Nachfrage nach Netzausrüstung schneller, als die Branche Kapazität aufbauen kann. Pacific Gridworks hat einen Auftragsbestand von 11.4 Mrd. USD [F-A-2026-10-12-2] und verhandelt neue Verträge mit Preisgleitklauseln.\n\nDie Bewertung ist nicht billig, aber der Gewinn sollte schneller wachsen als der Markt erwartet.",
            fahrplan: [{ ereignis: "Auftragseingang im 4. Quartal über Vorjahr", erwartet_bis: "2027-01-29", pruefung: "Quartalsbericht, Auftragseingang in Mrd. USD" },
                { ereignis: "Bruttomarge über 31 Prozent", erwartet_bis: "2027-04-30", pruefung: "Quartalsbericht" }, { ereignis: "Neues Werk in Betrieb", erwartet_bis: "2027-06-30", pruefung: "Medienmitteilung" }],
            outperformance_ab: "2027-03-31", horizont_bis: "2027-09-30", ausstieg: { plan: "Raus, wenn der Auftragseingang zwei Quartale in Folge sinkt oder der Stopp fällt.", kursziel: 82, stopp: 52, signale: ["Auftragseingang zwei Quartale rückläufig", "Marge unter 28 Prozent"] },
            scheitern: "Am wahrscheinlichsten scheitert der Call an Stahlpreisen und Zöllen, die die Marge drücken, bevor die höheren Preise wirken.", einsatz: "normal", ueberzeugung: "hoch", faktenlage: "belegt", benchmark_thema: "GRDX", fakten: ["F-A-2026-10-12-2"] },
        { ...b, id: "C-0002", ausgabe_id: "A-2026-10-12", art: "warnung", symbol: "LMR", name: "Lumen Retail", waehrung: "USD", ausfuehrung: { typ: "markt" },
            these: "Die Filialumsätze fallen, die Kostenbasis sinkt langsamer. Die Verschuldung lässt wenig Spielraum.", fahrplan: [{ ereignis: "Weihnachtsumsatz unter Vorjahr", erwartet_bis: "2027-01-15", pruefung: "Umsatzmeldung Januar" }],
            outperformance_ab: "2027-02-28", horizont_bis: "2027-06-30", ausstieg: { plan: "Warnung zurück, wenn der Umsatz zwei Monate wächst." }, scheitern: "Eine Übernahme zu einem Aufpreis würde die Warnung zunichtemachen.",
            einsatz: "klein", ueberzeugung: "mittel", faktenlage: "teilweise", benchmark_thema: "XRT", fakten: [] },
        { ...b, id: "C-0003", ausgabe_id: "A-2026-12-07", art: "kauf", symbol: "NLH.DE", name: "Nordlicht Halbleiter", waehrung: "EUR", ausfuehrung: { typ: "limit", limit: 41.5, gueltig_bis: "2026-12-23" },
            these: "Leistungshalbleiter für Netze und Fahrzeuge; Kapazität verdoppelt [F-A-2026-12-07-1].", fahrplan: [{ ereignis: "Auslastung über 80 Prozent", erwartet_bis: "2027-03-31", pruefung: "Investorentag" }],
            outperformance_ab: "2027-06-30", horizont_bis: "2027-12-31", ausstieg: { plan: "Raus unter 35 EUR oder bei Auslastung unter 70 Prozent.", kursziel: 58, stopp: 35, signale: ["Auslastung unter 70 Prozent"] },
            scheitern: "Preisdruck aus Asien bei Siliziumkarbid.", einsatz: "klein", ueberzeugung: "mittel", faktenlage: "belegt", benchmark_thema: "SMH", fakten: ["F-A-2026-12-07-1"] },
        { ...b, id: "C-0004", ausgabe_id: "A-2026-10-12", art: "kauf", symbol: "OWL.DE", name: "Ostwind Logistik", waehrung: "EUR", ausfuehrung: { typ: "markt" },
            these: "Erholung der Frachtraten.", fahrplan: [{ ereignis: "Frachtraten stabil", erwartet_bis: "2026-12-07", pruefung: "Index der Frachtraten" }],
            outperformance_ab: "2027-01-31", horizont_bis: "2027-03-31", ausstieg: { plan: "Stopp bei 18 EUR.", stopp: 18, kursziel: 26, signale: [] },
            scheitern: "Frachtraten fallen weiter.", einsatz: "klein", ueberzeugung: "niedrig", faktenlage: "spekulation", benchmark_thema: "IYT", fakten: [] },
    ];
}
const STAND = {
    "C-0001": { zustand: "laufend", einstieg: { datum: "2026-10-12", kurs: 58.9, art: "eroeffnung" }, letzter: { datum: "2026-12-08", kurs: 64.2 }, waehrung: "USD", messbetrag_chf: 5000,
        ergebnis: { art: "laufend", von: "2026-10-12", bis: "2026-12-08", tage: 57, brutto_chf: 0.087, netto_chf: 0.079, welt_netto_chf: 0.004, thema_netto_chf: 0.031, relativ_welt: 0.075, relativ_thema: 0.048 },
        horizonte: [{ h: "1M", bis: "2026-11-12", offen: false, instrument: 0.061, welt: 0.012, thema: 0.034, relativ_welt: 0.049, relativ_thema: 0.027 }, { h: "3M", bis: "2027-01-12", offen: true }, { h: "6M", bis: "2027-04-12", offen: true }, { h: "12M", bis: "2027-10-12", offen: true }],
        fahrplan: [{ punkt: 0, ereignis: "Auftragseingang im 4. Quartal über Vorjahr", erwartet_bis: "2027-01-29", urteil: "offen" }, { punkt: 1, ereignis: "Bruttomarge über 31 Prozent", erwartet_bis: "2027-04-30", urteil: "offen" }, { punkt: 2, ereignis: "Neues Werk in Betrieb", erwartet_bis: "2027-06-30", urteil: "offen" }],
        stopp: 52, ziel: 82, horizont_bis: "2027-09-30", hinweise: [] },
    "C-0002": { zustand: "laufend", einstieg: { datum: "2026-10-12", kurs: 23.1, art: "eroeffnung" }, letzter: { datum: "2026-12-08", kurs: 21.9 }, waehrung: "USD", messbetrag_chf: 2500,
        ergebnis: { art: "laufend", von: "2026-10-12", bis: "2026-12-08", tage: 57, brutto_chf: -0.052, netto_chf: null, welt_netto_chf: 0.004, thema_netto_chf: -0.01, relativ_welt: 0.058, relativ_thema: 0.042 },
        horizonte: [{ h: "1M", bis: "2027-01-04", offen: true }], fahrplan: [{ punkt: 0, ereignis: "Weihnachtsumsatz unter Vorjahr", erwartet_bis: "2027-01-15", urteil: "offen" }], horizont_bis: "2027-06-30", hinweise: [] },
    "C-0003": { zustand: "order_offen", hypothese: { datum: "2026-12-07", kurs: 44.2 }, waehrung: "EUR", messbetrag_chf: 2500, horizonte: [],
        verpasst: { von: "2026-12-07", bis: "2026-12-08", instrument: 0.012, welt: 0.002, relativ_welt: 0.01 },
        fahrplan: [{ punkt: 0, ereignis: "Auslastung über 80 Prozent", erwartet_bis: "2027-03-31", urteil: "offen" }], horizont_bis: "2027-12-31", hinweise: [] },
    "C-0004": { zustand: "geschlossen", einstieg: { datum: "2026-10-12", kurs: 21.4, art: "eroeffnung" }, ausstieg: { datum: "2026-12-09", kurs: 17.2, grund: "stopp_luecke", zur_eroeffnung: true },
        letzter: { datum: "2026-12-08", kurs: 19.1 }, waehrung: "EUR", messbetrag_chf: 2500,
        ergebnis: { art: "realisiert", von: "2026-10-12", bis: "2026-12-09", tage: 58, brutto_chf: -0.196, netto_chf: -0.205, welt_netto_chf: 0.001, thema_netto_chf: -0.02, relativ_welt: -0.206, relativ_thema: -0.185 },
        horizonte: [], vierfeld: { kurs: "falsch", begruendung: "falsch", feld: "fehler", fahrplan_quote: 0 },
        fahrplan: [{ punkt: 0, ereignis: "Frachtraten stabil", erwartet_bis: "2026-12-07", urteil: "nicht_eingetreten", begruendung: "Index fiel um 6 Prozent.", ausgabe: "A-2026-12-09" }], hinweise: [] },
};
function ereignisse() {
    return [
        { id: 1, call_id: "C-0001", art: "ausgefuehrt", datum: "2026-10-12", kurs: 58.9, daten: { art: "eroeffnung" }, quelle: "werk", erfasst_at: Z("2026-12-05", "22:10") },
        { id: 2, call_id: "C-0001", art: "haltung", ausgabe_id: "A-2026-12-07", daten: { haltung: "bleibt", begruendung: "Unverändert gute Auftragslage." }, quelle: "ausgabe", erfasst_at: Z("2026-12-07") },
        { id: 3, call_id: "C-0001", art: "haltung", ausgabe_id: "A-2026-12-09", daten: { haltung: "bleibt", begruendung: "Auftragsbestand und Netzprognosen stützen die These." }, quelle: "ausgabe", erfasst_at: Z("2026-12-09") },
        { id: 4, call_id: "C-0004", art: "haltung", ausgabe_id: "E-2026-12-08", daten: { haltung: "raus", begruendung: "These gebrochen." }, quelle: "ausgabe", erfasst_at: Z("2026-12-08", "21:40") },
        { id: 5, call_id: "C-0004", art: "ausgestiegen", datum: "2026-12-09", kurs: 17.2, daten: { grund: "stopp_luecke" }, quelle: "werk", erfasst_at: Z("2026-12-09", "22:10") },
    ];
}
export function beispielFakten() {
    const f = (id, aussage, stufe, titel, datum, extra = {}) => ({ id, ausgabe_id: id.split("-").slice(1, 5).join("-"), aussage, typ: "zahl", quelle_url: "https://beispiel.invalid/quelle", quelle_titel: titel, quelle_datum: datum, stufe, symbole: [], ...extra });
    return [
        f("F-A-2026-12-09-1", "Der Netzbetreiber hob die Prognose für den Spitzenbedarf bis 2030 um 18 Prozent an.", "A", "Erfundener Netzbetreiber: Kapazitätsbericht", "2026-12-08"),
        f("F-A-2026-12-09-2", "Lieferzeiten für Grosstransformatoren liegen bei über drei Jahren.", "B", "Erfundene Fachzeitschrift Energie", "2026-12-05"),
        f("F-A-2026-12-09-3", "Die Filialumsätze von Lumen Retail fielen im November um 4,1 Prozent.", "A", "Lumen Retail: Umsatzmeldung November", "2026-12-08"),
        f("F-A-2026-12-09-4", "Die operative Marge stieg in drei Quartalen von 9 auf 14 Prozent.", "A", "Helvetia Robotik: Zwischenbericht", "2026-11-12"),
        f("F-A-2026-12-09-5", "Die Aktie wird mit dem 21-Fachen des erwarteten Gewinns bewertet; der Branchendurchschnitt liegt beim 26-Fachen.", "B", "Erfundener Datenanbieter", "2026-12-08"),
        f("F-A-2026-12-09-6", "Der grösste Kunde steht für 38 Prozent des Umsatzes.", "A", "Helvetia Robotik: Geschäftsbericht", "2026-03-20", { typ: "zitat", original: "Our largest customer accounted for 38% of net sales.", uebersetzung: "Unser grösster Kunde stand für 38 % des Nettoumsatzes." }),
        f("F-A-2026-10-12-1", "Erste Ausgabe im Probebetrieb.", "C", "Redaktion", "2026-10-12"),
        f("F-A-2026-10-12-2", "Der Auftragsbestand stieg auf 11.4 Mrd. USD.", "A", "Pacific Gridworks: Quartalsbericht", "2026-11-05"),
        f("F-A-2026-12-07-1", "Die Kapazität für Leistungshalbleiter wurde verdoppelt.", "A", "Nordlicht Halbleiter: Medienmitteilung", "2026-11-28"),
        f("F-E-2026-12-08-1", "Ostwind Logistik senkte die Prognose für das Gesamtjahr.", "A", "Ostwind Logistik: Ad-hoc-Mitteilung", "2026-12-08"),
    ];
}
function rauschen(start, n, saat, trend = 0) {
    let x = saat, k = start;
    const aus = [];
    for (let i = 0; i < n; i++) {
        x = (x * 9301 + 49297) % 233280;
        k *= 1 + trend + ((x / 233280) - 0.5) * 0.03;
        aus.push(Math.round(k * 100) / 100);
    }
    return aus;
}
export function beispielKurse(symbole, seit) {
    const tage = [];
    const d = new Date(seit + "T12:00:00Z");
    while (d.toISOString().slice(0, 10) <= "2026-12-08") {
        if (d.getUTCDay() % 6 !== 0)
            tage.push(d.toISOString().slice(0, 10));
        d.setUTCDate(d.getUTCDate() + 1);
    }
    const basis = {
        PGW: [58.9, 11, 0.0016, "USD"], LMR: [23.1, 7, -0.0012, "USD"], "NLH.DE": [44.2, 5, 0.0004, "EUR"], "OWL.DE": [21.4, 3, -0.004, "EUR"],
        "IUSQ.DE": [100, 13, 0.0003, "EUR"], GRDX: [40, 17, 0.0008, "USD"], XRT: [70, 19, -0.0002, "USD"], SMH: [250, 23, 0.0005, "USD"],
        IYT: [60, 29, -0.0003, "USD"], "EURCHF=X": [0.94, 31, 0, "CHF"], "USDCHF=X": [0.8, 37, 0, "CHF"], "CL2.PA": [30, 41, 0.0006, "EUR"], "HRB.SW": [88, 43, 0.0004, "CHF"],
        "WLT.SW": [40, 47, 0.0009, "CHF"], "NRD.CO": [700, 53, -0.0035, "DKK"], "SLR.DE": [55, 59, -0.001, "EUR"], "DKKCHF=X": [0.126, 61, 0, "CHF"],
    };
    const aus = [];
    for (const s of symbole) {
        const [st, saat, tr, w] = basis[s] || [50, s.length * 7, 0, "USD"];
        const r = s.endsWith("=X") ? tage.map(() => st) : rauschen(st, tage.length, saat, tr);
        tage.forEach((t, i) => aus.push({ symbol: s, datum: t, eroeffnung: r[i] * 0.998, hoch: r[i] * 1.01, tief: r[i] * 0.99, schluss: r[i], dividende: 0, waehrung: w }));
    }
    return aus;
}
export function beispiel() {
    const a = ausgaben();
    const st = Object.entries(STAND).map(([id, daten]) => ({ id, daten }));
    const zeugnis = { stand: "2026-12-09", n_calls: 4, zustaende: { laufend: 2, order_offen: 1, geschlossen: 1 }, ausgefuehrt: 3,
        geschlossen: { n: 1, trefferquote: 0, mittel_relativ_welt: -0.206, median_relativ_welt: -0.206, mittel_relativ_thema: -0.185, einsatzgewichtet_relativ_welt: -0.206 },
        laufend: { n: 2, trefferquote: 1, mittel_relativ_welt: 0.0665, mittel_relativ_thema: 0.045 },
        alle: { n: 3, trefferquote: 0.6667, mittel_relativ_welt: -0.0243, median_relativ_welt: 0.058, mittel_relativ_thema: -0.0317, einsatzgewichtet_relativ_welt: 0.0102 },
        horizonte: { "1M": { n: 0, trefferquote: null, mittel_relativ_welt: null }, "3M": { n: 0, trefferquote: null, mittel_relativ_welt: null }, "6M": { n: 0, trefferquote: null, mittel_relativ_welt: null }, "12M": { n: 0, trefferquote: null, mittel_relativ_welt: null } },
        nach_ueberzeugung: { hoch: { n: 1, trefferquote: 1, mittel_relativ_welt: 0.075 }, mittel: { n: 1, trefferquote: 1, mittel_relativ_welt: 0.058 }, niedrig: { n: 1, trefferquote: 0, mittel_relativ_welt: -0.206 } },
        nach_faktenlage: { belegt: { n: 1, trefferquote: 1, mittel_relativ_welt: 0.075 }, teilweise: { n: 1, trefferquote: 1, mittel_relativ_welt: 0.058 }, spekulation: { n: 1, trefferquote: 0, mittel_relativ_welt: -0.206 } },
        nach_art: { kauf: { n: 2, trefferquote: 0.5, mittel_relativ_welt: -0.0655 }, warnung: { n: 1, trefferquote: 1, mittel_relativ_welt: 0.058 } },
        vierfeld: { treffer: 0, glueck: 0, pech: 0, fehler: 1, ohne_urteil: 0 }, nicht_ausgefuehrt: { n: 0, mittel_verpasst_relativ_welt: null },
        qualitaet: { ausgaben: 4, aussagen_geprueft: 59, aussagen_gestrichen: 3, halluzinationsrate: 0.0508, haltungen_noetig: 8, haltungen_fehlend: 0, laehmungsrate: 0, kandidat_klar_quote: 1, diesmal_nichts_quote: 0 },
        zwischenstand: true, seit: "2026-10-12", tage: 58, schwelle: { geschlossen: 10, tage: 90 },
        text: "4 Calls seit 2026-10-12, 3 ausgeführt, 1 abgeschlossen. Zwischenstand." };
    const leerZ = { ...zeugnis, n_calls: 0, ausgefuehrt: 0, text: "Noch keine Calls." };
    const pos = [
        { saxo: "WLT:xswx", yahoo: "WLT.SW", name: "Erfundener Welt-ETF", art: "ETF", topf: "kern", waehrung: "CHF", menge: 120, kurs: 41.2, wert_chf: 4944, engagement_chf: 4944, hebel: 1, gewicht: 0.412, einstand_chf: 4500, gv_chf: 444, gv_pct: 0.09867, thema: "Welt-Aktien", region: "Welt",
            zerlegung: { art: "kasse", kurs_chf: 444, waehrung_chf: 0, kosten_chf: 9, finanzierung_chf: null, total_chf: 435, investiert_chf: 4509, pct: 0.09647, vollstaendig: true, einstandskurs: 37.5, kauf_von: "2025-03-05", kauf_bis: "2025-06-05", fx_kauf: 1, fx_jetzt: 1, saxo_gv_chf: 444 },
            bilanz: { von: "2025-03-05", offen_chf: 4944, kurs_und_waehrung_chf: 441.6, kurs_chf: null, waehrung_chf: null, gebuehren_chf: -9, dividenden_chf: 38.4, finanzierung_chf: 0, uebrige_chf: 0,
                total_chf: 471, eingesetzt_chf: 4502.4, pct: 0.10461, finanzierung_30t_chf: null, fruehere_verkaeufe: false,
                typen: { "Share Amount": -4502.4, Commission: -6, "Swiss Stamp Duty Foreign": -3, "Corporate Actions - Cash Dividends": 38.4 } } },
        { saxo: "PGW:xnas", yahoo: "PGW", name: "Pacific Gridworks", art: "Aktie", topf: "trading", waehrung: "USD", menge: 30, kurs: 64.2, wert_chf: 1541, engagement_chf: 1541, hebel: 1, gewicht: 0.128, einstand_chf: 1420, gv_chf: 121, gv_pct: 0.08521, thema: "Netze und Energie", region: "USA", benchmark: "GRDX", seit: "2026-10-12", welt_seit_kauf: 0.004, thema_seit_kauf: 0.031,
            zerlegung: { art: "kasse", kurs_chf: 121, waehrung_chf: -76.84, kosten_chf: 6.2, finanzierung_chf: null, total_chf: 37.96, investiert_chf: 1503.04, pct: 0.02526, vollstaendig: true, einstandskurs: 58.9, kauf_von: "2026-10-12", kauf_bis: "2026-10-12", fx_kauf: 0.84, fx_jetzt: 0.8001, saxo_gv_chf: 121 },
            bilanz: { von: "2026-10-12", offen_chf: 1541, kurs_und_waehrung_chf: 41.9, kurs_chf: 121, waehrung_chf: -79.1, gebuehren_chf: -3.3, dividenden_chf: 4.08, finanzierung_chf: 0, uebrige_chf: 0,
                total_chf: 42.68, eingesetzt_chf: 1499.1, pct: 0.02847, finanzierung_30t_chf: null, fruehere_verkaeufe: false,
                typen: { "Share Amount": -1499.1, Commission: -1, "Swiss Stamp Duty Foreign": -2.3, "Corporate Actions - Cash Dividends": 5.8, "Corporate Actions - Withholding Tax": -0.86, "Additional Swiss Withholding Tax USA": -0.86 } } },
        { saxo: "HRB:xswx", yahoo: "HRB.SW", name: "Helvetia Robotik", art: "Aktie", topf: "trading", waehrung: "CHF", menge: 14, kurs: 88.4, wert_chf: 1238, engagement_chf: 1238, hebel: 1, gewicht: 0.103, einstand_chf: 1310, gv_chf: -72, gv_pct: -0.05496, thema: "Robotik", region: "Schweiz",
            zerlegung: { art: "kasse", kurs_chf: -72, waehrung_chf: 0, kosten_chf: 7.1, finanzierung_chf: null, total_chf: -79.1, investiert_chf: 1317.1, pct: -0.06006, vollstaendig: true, einstandskurs: 93.6, kauf_von: "2026-02-10", kauf_bis: "2026-02-10", fx_kauf: 1, fx_jetzt: 1, saxo_gv_chf: -72 },
            bilanz: { von: "2026-02-10", offen_chf: 1238, kurs_und_waehrung_chf: -72, kurs_chf: -72, waehrung_chf: 0, gebuehren_chf: -7.1, dividenden_chf: 12.35, finanzierung_chf: 0, uebrige_chf: 0,
                total_chf: -66.75, eingesetzt_chf: 1310, pct: -0.05095, finanzierung_30t_chf: null, fruehere_verkaeufe: false,
                typen: { "Share Amount": -1310, Commission: -6.12, "Swiss Stamp Duty": -0.98, "Corporate Actions - Cash Dividends": 19, "Corporate Actions - Withholding Tax": -6.65 } } },
        { saxo: "NRD:xcse", yahoo: "NRD.CO", name: "Erfundene Nordic Pharma", art: "Aktie", topf: "trading", waehrung: "DKK", menge: 9, kurs: 610, wert_chf: 702, engagement_chf: 702, hebel: 1, gewicht: 0.0585, einstand_chf: 980, gv_chf: -278, gv_pct: -0.28367, thema: "Gesundheit", region: "Europa",
            zerlegung: { art: "kasse", kurs_chf: -278, waehrung_chf: 32.22, kosten_chf: 5.4, finanzierung_chf: null, total_chf: -251.18, investiert_chf: 953.18, pct: -0.26352, vollstaendig: true, kauf_von: "2025-12-29", kauf_bis: "2025-12-29", fx_kauf: 0.122, fx_jetzt: 0.12787, saxo_gv_chf: -278 },
            bilanz: { von: "2025-12-29", offen_chf: 702, kurs_und_waehrung_chf: -246.1, kurs_chf: -278, waehrung_chf: 31.9, gebuehren_chf: -5.4, dividenden_chf: 17.59, finanzierung_chf: 0, uebrige_chf: 0,
                total_chf: -233.91, eingesetzt_chf: 948.1, pct: -0.24672, finanzierung_30t_chf: null, fruehere_verkaeufe: false,
                typen: { "Share Amount": -948.1, Commission: -4, "Swiss Stamp Duty Foreign": -1.4, "Corporate Actions - Cash Dividends": 24.1, "Corporate Actions - Withholding Tax": -6.51 } } },
        { saxo: "SLR:xetr", yahoo: "SLR.DE", name: "Erfundene Solar CFD", art: "CFD", topf: "trading", waehrung: "EUR", menge: 20, kurs: 52, wert_chf: -40, engagement_chf: 980, hebel: 1, gewicht: 0.0817, einstand_chf: 0, gv_chf: -40, gv_pct: null, thema: "Netze und Energie", region: "Europa",
            zerlegung: { art: "cfd", kurs_chf: -40, waehrung_chf: null, kosten_chf: 15, finanzierung_chf: null, total_chf: -55, investiert_chf: null, pct: null, vollstaendig: true, kauf_von: "2026-11-02" },
            bilanz: { von: "2026-11-02", offen_chf: -40, kurs_und_waehrung_chf: -40, kurs_chf: null, waehrung_chf: null, gebuehren_chf: -15, dividenden_chf: 0, finanzierung_chf: -6.84, uebrige_chf: 0,
                total_chf: -61.84, eingesetzt_chf: null, pct: null, finanzierung_30t_chf: -5.21, fruehere_verkaeufe: false,
                typen: { Commission: -15, "Client CFD Finance": -6.84 } } },
    ];
    const mehr = [
        ["Erfundener Hang Seng Biotech Index ETF", "ETF", "HKD", "Gesundheit", 412, -61], ["Erfundener MSCI USA Daily Leveraged UCITS ETF", "ETF", "EUR", "Welt-Aktien", 2380, 318],
        ["Lithografie Systeme Holding NV", "Aktie", "EUR", "Halbleiter", 1210, 145], ["Orbit Mobilfunk Satelliten Inc.", "Aktie", "USD", "Raumfahrt", 640, 212],
        ["Kernbrennstoff Kanada Corporation", "CFD", "USD", "Energie", 15, -88], ["Erfundene Energietechnik AG", "CFD", "EUR", "Netze und Energie", 22, 131],
        ["Suchmaschinen Holding Inc. Class A", "Aktie", "USD", "Software", 1490, 96], ["Erfundener MSCI China Accumulating UCITS ETF", "ETF", "USD", "China", 530, -142],
        ["Seltene Erden Materialien Inc.", "Aktie", "CAD", "Rohstoffe", 380, -54],
    ];
    mehr.forEach(([name, art, w, thema, wert, gv], i) => pos.push({ ...pos[1], saxo: `X${i}:xnas`, yahoo: `X${i}.TEST`, name, art, waehrung: w, thema, region: "Welt",
        topf: "trading", wert_chf: wert, engagement_chf: art === "CFD" ? 600 + 90 * i : wert, gv_chf: gv, gv_pct: gv / Math.max(1, wert - gv), benchmark: undefined, seit: undefined,
        zerlegung: { art: art === "CFD" ? "cfd" : "kasse", kurs_chf: gv + 6, waehrung_chf: art === "CFD" ? null : 0, kosten_chf: 6, finanzierung_chf: null, total_chf: gv,
            investiert_chf: art === "CFD" ? null : wert - gv, pct: art === "CFD" ? null : gv / (wert - gv), vollstaendig: true, kauf_von: "2026-03-02" },
        bilanz: { von: "2026-03-02", offen_chf: art === "CFD" ? gv : wert, kurs_und_waehrung_chf: gv + 6, kurs_chf: null, waehrung_chf: null, gebuehren_chf: -6, dividenden_chf: 0,
            finanzierung_chf: art === "CFD" ? -48 - 7 * i : 0, uebrige_chf: 0, total_chf: art === "CFD" ? gv - 48 - 7 * i : gv, eingesetzt_chf: art === "CFD" ? null : wert - gv - 6,
            pct: art === "CFD" ? null : gv / (wert - gv - 6), finanzierung_30t_chf: art === "CFD" ? -6.1 : null, fruehere_verkaeufe: false,
            typen: art === "CFD" ? { Commission: -6, "Client CFD Finance": -48 - 7 * i } : { "Share Amount": -(wert - gv - 6), Commission: -6 } } }));
    const summe = pos.reduce((s, p) => s + p.wert_chf, 0) + 3615;
    for (const p of pos)
        p.gewicht = Math.round((p.engagement_chf / summe) * 1e4) / 1e4;
    const depot = { stand: "2026-12-08", berechnet: "2026-12-08", depotwert_chf: summe, cash_chf: 3615, cash_quote: Math.round((3615 / summe) * 1e4) / 1e4, engagement_chf: 9405, hebel: 0.78, positionen: pos, anzahl: pos.length, top5_gewicht: 0.78,
        nach: { thema: [{ name: "Welt-Aktien", chf: 4944, gewicht: 0.412 }, { name: "Netze und Energie", chf: 2521, gewicht: 0.21 }, { name: "Robotik", chf: 1238, gewicht: 0.103 }, { name: "Gesundheit", chf: 702, gewicht: 0.0585 }],
            region: [{ name: "Welt", chf: 4944, gewicht: 0.412 }, { name: "USA", chf: 1541, gewicht: 0.128 }, { name: "Europa", chf: 1682, gewicht: 0.14 }, { name: "Schweiz", chf: 1238, gewicht: 0.103 }],
            waehrung: [{ name: "CHF", chf: 6182, gewicht: 0.515 }, { name: "USD", chf: 1541, gewicht: 0.128 }, { name: "EUR", chf: 980, gewicht: 0.082 }, { name: "DKK", chf: 702, gewicht: 0.0585 }],
            art: [{ name: "ETF", chf: 4944, gewicht: 0.412 }, { name: "Aktie", chf: 3481, gewicht: 0.29 }, { name: "CFD", chf: 980, gewicht: 0.082 }],
            topf: [{ name: "kern", chf: 4944, gewicht: 0.412 }, { name: "trading", chf: 4461, gewicht: 0.372 }] },
        verlauf: (() => {
            const tage = [];
            for (const t = new Date("2025-02-03T12:00:00Z"); t.toISOString().slice(0, 10) <= "2026-12-08"; t.setUTCDate(t.getUTCDate() + 1))
                if (t.getUTCDay() % 6 !== 0)
                    tage.push(t.toISOString().slice(0, 10));
            const r = (saat, trend, breite) => { let x = saat; return tage.map(() => { x = (x * 9301 + 49297) % 233280; return trend + ((x / 233280) - 0.5) * breite; }); };
            const rd = r(71, 0.0006, 0.022), rw = r(73, 0.0004, 0.012), rk = r(79, 0.0007, 0.026);
            const fluss = (d) => (d === "2026-11-02" ? 1000 : d === "2025-09-01" ? 3500 : 0);
            let wd = 6000, ww = 6000, wk = 6000, idx = 100;
            const depot = [], welt = [], kern = [];
            tage.forEach((d, i) => {
                if (i) {
                    idx *= 1 + rd[i];
                    wd = wd * (1 + rd[i]) + fluss(d);
                    ww = ww * (1 + rw[i]) + fluss(d);
                    wk = wk * (1 + rk[i]) + fluss(d);
                }
                depot.push({ datum: d, index: Math.round(idx * 1e4) / 1e4, wert: Math.round(wd * 100) / 100 });
                welt.push({ datum: d, wert: Math.round(ww * 100) / 100 });
                kern.push({ datum: d, wert: Math.round(wk * 100) / 100 });
            });
            const z = (x) => Math.round((x[x.length - 1].wert) * 100) / 100;
            return { depot, welt, kern, rendite: { depot: idx / 100 - 1, welt: null, kern: null },
                differenz_chf: { welt: Math.round(z(depot) - z(welt)), kern: Math.round(z(depot) - z(kern)) }, seit: tage[0], bis: tage[tage.length - 1] };
        })() };
    const offen = Math.round(pos.reduce((x, p) => x + (p.bilanz?.total_chf || 0), 0) * 100) / 100;
    const abg = [
        { symbol: "OLD1:xswx", name: "Erfundener Schweizer Dividenden-ETF", cfd: false, asset: "Etf", von: "2025-02-10", bis: "2026-06-15", total_chf: 184.2, kurs_chf: 197, gebuehren_chf: -12.8, dividenden_chf: 0, finanzierung_chf: 0, uebrige_chf: 0, eingesetzt_chf: 1240, pct: 0.14855 },
        { symbol: "OLD2:xnys", name: "Erfundene Windpark Holding", cfd: true, asset: "CfdOnStock", von: "2025-06-02", bis: "2025-09-30", total_chf: 96.4, kurs_chf: 131, gebuehren_chf: -22.1, dividenden_chf: 0, finanzierung_chf: -12.5, uebrige_chf: 0, eingesetzt_chf: null, pct: null },
        { symbol: "OLD3:xeur", name: "Erfundene Logistik Call Jun2026", cfd: false, asset: "StockOption", von: "2025-11-03", bis: "2025-11-03", total_chf: -151.3, kurs_chf: -148, gebuehren_chf: -3.3, dividenden_chf: 0, finanzierung_chf: 0, uebrige_chf: 0, eingesetzt_chf: 148, pct: -1.0223 },
    ];
    const abgS = Math.round(abg.reduce((x, a) => x + a.total_chf, 0) * 100) / 100;
    const einz = Math.round((summe - (offen + abgS - 12.4 - 0.25 - 18.3)) * 100) / 100, gewinn = Math.round((summe - einz) * 100) / 100;
    depot.kontowert_chf = summe;
    depot.rueckschau = { vollstaendig: true, seit: "2025-02-03", einzahlungen_chf: einz, wert_chf: summe, gewinn_chf: gewinn, pct_auf_einzahlungen: gewinn / einz,
        offen_chf: offen, abgeschlossen_chf: abgS, zinsen_chf: -12.4, kontogebuehren_chf: -0.25, rest_chf: Math.round((gewinn - offen - abgS + 12.4 + 0.25) * 100) / 100,
        gebuehren_chf: -142.5, dividenden_chf: 76.0, finanzierung_chf: -170.8, abgeschlossen: abg, positionen_ohne_buchungen: 0 };
    const vergleich = { seit: "2026-10-12", stand: "2026-12-08", eigene_ideen: { n: 3, mittel_relativ_welt: -0.071, trefferquote: 0.3333 },
        gefolgt: { n: 1, mittel_relativ_welt: 0.074, trefferquote: 1, autor_dieselben_calls: { n: 1, mittel_relativ_welt: 0.075, trefferquote: 1 } },
        ignoriert: { n: 1, mittel_relativ_welt: -0.206, trefferquote: 0 }, autor_alle: { n: 3, mittel_relativ_welt: -0.0243, trefferquote: 0.6667 },
        lose: [{ trade_id: "t1", symbol: "PGW:xnas", name: "Pacific Gridworks", datum: "2026-10-12", art: "gefolgt", call_id: "C-0001", rendite: 0.078, welt: 0.004, relativ_welt: 0.074 },
            { trade_id: "t2", symbol: "HRB:xswx", name: "Helvetia Robotik", datum: "2026-12-05", art: "eigene_idee", call_id: null, rendite: -0.055, welt: 0.003, relativ_welt: -0.058 }],
        ignorierte_calls: [{ call_id: "C-0004", symbol: "OWL.DE", name: "Ostwind Logistik", relativ_welt: -0.206 }], text: "" };
    const kostenmodell = { version: "saxo-ch-2026-12", kommission: 0.0008, min: { CHF: 3, EUR: 3, USD: 1 }, min_sonst_chf: 5, stempel_inland: 0.00075, stempel_ausland: 0.0015, fx: 0.0025,
        kurse_fx: { "USDCHF=X": 0.8, "EURCHF=X": 0.94, "DKKCHF=X": 0.126, "GBPCHF=X": 1.08 }, messbetrag: { klein: 2500, normal: 5000, gross: 10000 }, stand: "2026-12-08" };
    const markt = { stand: "2026-12-08", werte: [
            { symbol: "IUSQ.DE", name: "Welt (MSCI ACWI)", datum: "2026-12-08", schluss: 104.2, d1: 0.003, w1: 0.008, m1: 0.012, ytd: 0.141 },
            { symbol: "^GSPC", name: "S&P 500", datum: "2026-12-08", schluss: 6240.5, d1: 0.004, w1: 0.01, m1: 0.02, ytd: 0.17 },
            { symbol: "^SSMI", name: "SMI", datum: "2026-12-08", schluss: 12890, d1: -0.002, w1: 0.003, m1: -0.01, ytd: 0.06 },
            { symbol: "^TNX", name: "US-Zins 10 Jahre", datum: "2026-12-08", schluss: 4.12, d1: -0.01, w1: -0.02, m1: 0.03, ytd: -0.05 },
            { symbol: "EURCHF=X", name: "EUR/CHF", datum: "2026-12-08", schluss: 0.9412, d1: 0.001, w1: 0.002, m1: -0.004, ytd: -0.01 }
        ] };
    return {
        ausgaben: a, calls: callsZusammen(calls(), a, ereignisse(), st),
        stand: { zeugnis_autor: { offiziell: leerZ, probe: zeugnis, methode: "Rendite in CHF nach Saxo-Kosten.", text: zeugnis.text, _aktualisiert_at: Z("2026-12-08", "22:12") },
            zeugnis_anfragen: { ...leerZ, n_calls: 1, ausgefuehrt: 1, text: "1 Anfrage-Analyse, Zwischenstand." }, depot_analyse: depot, vergleich, kostenmodell, markt,
            anlaesse: { stand: "2026-12-08", liste: [] }, datenqualitaet: { stand: "2026-12-08", reihen: 42, ohne_yahoo: 0, gegengeprueft: 31, abweichung_ueber_2_prozent: 0,
                quellen: { ezb_devisen: { geprueft: 5, status: "ok" }, six: { geprueft: 4, status: "ok" }, cboe: { geprueft: 3, status: "ok" },
                    stoxx: { geprueft: 1, status: "ok" }, fred: { geprueft: 1, status: "ok" }, massive: { geprueft: 0, status: "schluessel_fehlt" },
                    eodhd: { geprueft: 0, status: "schluessel_fehlt" } },
                auffaellig: [{ symbol: "HRB.SW", datum: "2026-12-05", abw: 0.62, quelle: "six" }], _aktualisiert_at: Z("2026-12-08", "22:12") } },
        fragen: [
            { id: "q1", bezug_art: "call", bezug_id: "C-0001", frage: "Wie stark hängt die These an den Rechenzentren?", status: "beantwortet", quellen: [{ titel: "Pacific Gridworks: Quartalsbericht", url: "https://beispiel.invalid/q" }],
                antwort: "Etwa ein Drittel des Auftragseingangs kommt laut Bericht von Rechenzentren. Die These trägt auch ohne sie, weil der Ersatzbedarf alter Netze den grösseren Teil ausmacht.", gestellt_at: Z("2026-12-08", "11:02"), beantwortet_at: Z("2026-12-08", "11:41") },
            { id: "q2", bezug_art: "call", bezug_id: "C-0001", frage: "Und wenn ich erst nach den Zahlen im Januar kaufe?", status: "offen", quellen: [], gestellt_at: Z("2026-12-09", "07:20") },
        ],
        anfragen: [
            { id: "a1", symbol: "HRB.SW", name: "Helvetia Robotik", status: "fertig", gestellt_at: Z("2026-12-05", "10:00"), beantwortet_at: Z("2026-12-05", "11:41"),
                ergebnis: { urteil: "kauf", kurz: "Marge steigt, Bewertung unter der Branche; Klumpenrisiko beim grössten Kunden.", these: "Erfundene These in mehreren Sätzen.", bewertung: "21-faches Gewinn-Verhältnis gegen 26 in der Branche.", risiken: "Grösster Kunde, Konjunktur.", quellen: [{ titel: "Zwischenbericht", url: "https://beispiel.invalid/z", stufe: "A" }] },
                prognose: { art: "kauf", horizont_bis: "2027-06-30", benchmark_thema: "BOTZ", einsatz: "normal", ueberzeugung: "mittel", faktenlage: "belegt" } },
            { id: "a2", symbol: "NRD.CO", name: null, status: "offen", gestellt_at: Z("2026-12-09", "07:05") },
        ],
        anfrage_stand: { a1: { zustand: "laufend", einstieg: { datum: "2026-12-05", kurs: 87.1, art: "eroeffnung" }, letzter: { datum: "2026-12-08", kurs: 88.4 }, messbetrag_chf: 5000,
                ergebnis: { art: "laufend", von: "2026-12-05", bis: "2026-12-08", tage: 3, brutto_chf: 0.015, netto_chf: 0.012, welt_netto_chf: 0.003, thema_netto_chf: 0.006, relativ_welt: 0.009, relativ_thema: 0.006 }, horizonte: [], fahrplan: [], hinweise: [] } },
        laeufe: [
            { id: 9, art: "ausgabe", status: "ok", start_at: Z("2026-12-09", "03:47"), ende_at: Z("2026-12-09", "05:12"), modelle: { autor: "claude-opus-5-5", rechercheur: "claude-sonnet-5-5" }, tokens: { autor: 182400, rechercheur: 241900, gegenleser: 61200, faktenpruefer: 98400 }, kennzahlen: {}, text: "veröffentlicht A-2026-12-09" },
            { id: 8, art: "werk-alles", status: "ok", start_at: Z("2026-12-08", "21:50"), ende_at: Z("2026-12-08", "22:12"), modelle: {}, tokens: {}, kennzahlen: {}, text: null },
            { id: 7, art: "eilmeldung", status: "ok", start_at: Z("2026-12-08", "21:13"), ende_at: Z("2026-12-08", "21:40"), modelle: {}, tokens: { autor: 40210 }, kennzahlen: {}, text: "veröffentlicht E-2026-12-08" },
            { id: 6, art: "auskunft", status: "nichts", start_at: Z("2026-12-08", "17:41"), ende_at: Z("2026-12-08", "17:42"), modelle: {}, tokens: {}, kennzahlen: {}, text: "nichts offen" },
        ],
        statut: [
            { version: "0.9", text: "# Statut der Redaktion Trendwerk\n\nFassung 0.9 · Probebetrieb (erfundener Auszug für den Testmodus).", sha: "x", status: "in_kraft", vorgeschlagen_at: Z("2026-12-07"), entschieden_at: Z("2026-12-07") },
        ],
        einstellungen: { einsatz_chf: { klein: 500, normal: 1000, gross: 2000 } }, instrumente: [], geladen: Z("2026-12-09", "06:30"),
        insider: { PGW: { datum: "2026-12-08", url: "https://www.sec.gov/", kaeufe: 1, verkaeufe: 3, kaeufer: 1, verkaeufer: 2, kauf_usd: 180000, verkauf_usd: 2400000, netto_usd: -2220000, seit: "2026-09-09" } },
    };
}
