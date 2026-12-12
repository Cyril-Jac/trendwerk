import { anteil, datum, GRUND, kurs, pct, richtung, ZUSTAND } from "./format.js";
export function abstandZumLimit(c) {
    const s = c.stand, l = c.ausfuehrung.limit;
    const k = s?.letzter?.kurs ?? s?.hypothese?.kurs;
    if (c.ausfuehrung.typ !== "limit" || l == null || !k)
        return null;
    return (k - l) / k;
}
export function hauptzahl(c) {
    const s = c.stand, e = s?.ergebnis, fertig = e?.art === "realisiert";
    if (e && c.art === "kauf") {
        const x = e.netto_chf ?? e.brutto_chf;
        return { text: pct(x), ton: richtung(x), etikett: fertig ? "Ergebnis nach Kosten" : "seit Einstieg, nach Kosten",
            zusatz: e.relativ_welt != null ? `${pct(e.relativ_welt)} gegen die Welt` : undefined };
    }
    if (e) {
        const recht = (e.relativ_welt ?? 0) >= 0;
        return { text: pct(e.brutto_chf), ton: "", etikett: fertig ? "Titel bis zum Schluss" : "Titel seit der Warnung", urteil: recht ? "richtig" : "falsch",
            zusatz: `Warnung ${fertig ? "lag" : "liegt"} ${recht ? "richtig" : "falsch"}` };
    }
    const entgangen = s?.verpasst ? `entgangen ${pct(s.verpasst.instrument)}, zählt nicht` : undefined;
    if (s?.zustand === "order_offen") {
        const a = abstandZumLimit(c);
        if (a != null)
            return { text: anteil(Math.abs(a)), ton: "", etikett: a >= 0 ? "bis zum Limit" : "Limit über dem Kurs", zusatz: entgangen };
        return { text: "", ton: "", etikett: "Order offen", zusatz: entgangen };
    }
    if (s?.verpasst)
        return { text: pct(s.verpasst.instrument), ton: "", etikett: "hätte gebracht, zählt nicht" };
    return { text: "", ton: "", etikett: s ? ZUSTAND[s.zustand] || s.zustand : "noch nicht bewertet" };
}
const HALTUNG_SATZ = {
    bleibt: "Die Redaktion bleibt dabei", aendert: "Die Redaktion hat den Call angepasst", raus: "Die Redaktion steigt aus",
    bedingung_erfuellt: "Die Bedingung ist erfüllt", bedingung_faellt: "Die Bedingung ist weggefallen",
};
export function urteilSatz(c, haltungIn) {
    const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung, w = c.waehrung || s?.waehrung || "";
    const h = letzteHaltung(c);
    const haltung = h && HALTUNG_SATZ[h.haltung] && !(e?.art === "realisiert") ? ` ${HALTUNG_SATZ[h.haltung]}${haltungIn ? ` (${haltungIn})` : ""}.` : "";
    if (e && c.art === "kauf") {
        const x = e.netto_chf ?? e.brutto_chf ?? 0, r = e.relativ_welt;
        const welt = r == null ? "" : ` und ${r >= 0 ? "vor" : "hinter"} der Welt`;
        if (e.art === "realisiert" && s?.ausstieg)
            return `Abgeschlossen am ${datum(s.ausstieg.datum)}: ${GRUND[s.ausstieg.grund] || s.ausstieg.grund}, ${x >= 0 ? "mit Gewinn" : "mit Verlust"}${welt}.`;
        return `${x >= 0 ? "Im Plus" : "Im Minus"} seit dem Einstieg${welt}.${haltung}`;
    }
    if (e) {
        const recht = (e.relativ_welt ?? 0) >= 0, fertig = e.art === "realisiert";
        return `Der Titel lief ${fertig ? "bis zum Schluss" : "seit der Warnung"} ${recht ? "schwächer" : "stärker"} als die Welt: Die Warnung ${fertig ? "lag" : "liegt"} ${recht ? "richtig" : "falsch"}.${haltung}`;
    }
    const entgangen = s?.verpasst ? ` Ein Kauf zur ersten Eröffnung hätte ${pct(s.verpasst.instrument)} gebracht; das zählt nicht.` : "";
    if (s?.zustand === "order_offen" && a.typ === "limit") {
        const d = abstandZumLimit(c);
        const lage = d == null ? "" : d >= 0 ? ", der Kurs liegt noch darüber" : ", der Kurs liegt darunter";
        return `Die Order ist noch nicht ausgeführt: Limit ${kurs(a.limit, w)}${lage}. Sie gilt bis ${datum(a.gueltig_bis)}.${haltung}`;
    }
    if (s?.zustand === "wartet" || !s)
        return "Wird zur nächsten Börseneröffnung nach der Veröffentlichung ausgeführt.";
    return `${(ZUSTAND[s.zustand] || s.zustand).replace(/^./, (x) => x.toUpperCase())}.${entgangen}`;
}
export function letzteHaltung(c) {
    const h = c.ereignisse.filter((x) => x.art === "haltung");
    const z = h[h.length - 1];
    return z ? { ausgabe: z.ausgabe_id ?? null, haltung: String(z.daten.haltung || "") } : null;
}
export function duellStand(autor, du) {
    if (autor == null || du == null)
        return { vorne: null, abstand: null };
    const r = (x) => Math.round(x * 1000) / 10;
    const a = r(autor), m = r(du);
    return { vorne: a > m ? "autor" : m > a ? "du" : null, abstand: Math.round(Math.abs(a - m) * 10) / 10 };
}
export function duellWorte(s) {
    if (s.abstand == null)
        return "noch offen";
    return s.vorne === "autor" ? "Autor vorne" : s.vorne === "du" ? "Du vorne" : "Gleichstand";
}
export function prozentpunkte(x) {
    return x == null ? "–" : `${x.toLocaleString("de-CH", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Pkt.`;
}
export function duellWarum(v) {
    const t = [];
    if (v.eigene_ideen.n && v.gefolgt.n)
        t.push(`Deine eigenen Ideen stehen bei ${pct(v.eigene_ideen.mittel_relativ_welt)}, die Calls, denen du gefolgt bist, bei ${pct(v.gefolgt.mittel_relativ_welt)}.`);
    else if (v.eigene_ideen.n)
        t.push(`Deine eigenen Ideen stehen bei ${pct(v.eigene_ideen.mittel_relativ_welt)}.`);
    else if (v.gefolgt.n)
        t.push(`Du bist ${v.gefolgt.n === 1 ? "einem Call" : `${v.gefolgt.n} Calls`} gefolgt, im Mittel ${pct(v.gefolgt.mittel_relativ_welt)}.`);
    if (v.ignoriert.n)
        t.push(`${v.ignoriert.n === 1 ? "Der Call, den du ausgelassen hast, steht" : `Die ${v.ignoriert.n} Calls, die du ausgelassen hast, stehen`} bei ${pct(v.ignoriert.mittel_relativ_welt)}.`);
    return t.join(" ");
}
const SPEICHER = "tw-gesehen";
function lesen() { try {
    return JSON.parse(localStorage.getItem(SPEICHER) || "{}");
}
catch {
    return {};
} }
function schreiben(g) { try {
    localStorage.setItem(SPEICHER, JSON.stringify(g));
}
catch { } }
export function callsGesehen(jetzt) { schreiben({ ...lesen(), calls: jetzt }); }
export function ausgabeGesehen(id) { if (lesen().a !== id)
    schreiben({ ...lesen(), a: id }); }
export function neueAusgabe(id) { return !!id && lesen().a !== id; }
export function antwortGesehen(schluessel, jetzt) { const g = lesen(); schreiben({ ...g, f: { ...(g.f || {}), [schluessel]: jetzt } }); }
export function neueAntworten(fragen) {
    const g = lesen().f || {};
    const aus = new Set();
    for (const f of fragen) {
        const k = `${f.bezug_art}:${f.bezug_id || ""}`;
        if (f.status !== "offen" && f.beantwortet_at && (!g[k] || f.beantwortet_at > g[k]))
            aus.add(k);
    }
    return aus;
}
export function neueCalls(calls) {
    const g = lesen().calls;
    return g ? calls.filter((c) => c.veroeffentlicht_at > g).length : 0;
}
