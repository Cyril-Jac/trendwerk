import { ohneMarken } from "./text.js";
const ABK = /(?:\b(?:Mrd|Mio|Tsd|Bio|Nr|bzw|ca|vgl|inkl|exkl|Dr|Prof|St|Abs|Art|Jan|Feb|Apr|Aug|Sept|Okt|Nov|Dez|resp|evtl|[zdu]|z\.\s?B|d\.\s?h|u\.\s?a)\.)$/;
export function saetze(t) {
    const teile = ohneMarken(t).replace(/[ \t]{2,}/g, " ").replace(/([.!?])\s+(?=[A-ZÄÖÜ«"„0-9])/g, "$1\u0001").split("\u0001");
    const aus = [];
    for (const x of teile) {
        const v = aus[aus.length - 1];
        if (v && (ABK.test(v) || /(?:^|\s)\d{1,2}\.$/.test(v)))
            aus[aus.length - 1] += " " + x;
        else
            aus.push(x);
    }
    return aus.map((s) => s.trim()).filter(Boolean);
}
export function kuerzen(s, max) { return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s; }
export function vorschau(t, max = 150) { return kuerzen(saetze(t)[0] || "", max); }
export function lesezeit(t) { return Math.max(1, Math.round(ohneMarken(t).split(/\s+/).filter(Boolean).length / 200)); }
export function hatEntscheide(a, neueCalls) {
    return (a.haltungen || []).length > 0 || !!a.bester_kandidat || a.diesmal_nichts || neueCalls > 0;
}
export function entscheidTexte(a) {
    return [...(a.haltungen || []).map((h) => h.begruendung), a.bester_kandidat?.begruendung || ""].filter(Boolean);
}
export function kapitelVon(a, neueCalls) {
    const k = a.inhalt.abschnitte.map((s, i) => ({ titel: s.titel || (i === 0 ? "Einstieg" : `Teil ${i + 1}`), text: s.text, art: "text" }));
    if (hatEntscheide(a, neueCalls))
        k.push({ titel: "Haltungen und Entscheide", text: entscheidTexte(a).join("\n\n"), art: "entscheide" });
    return k;
}
export function kernsaetze(a) {
    const k = a.kennzahlen?.kurz;
    if (Array.isArray(k) && k.length)
        return k.slice(0, 3).map((x) => ohneMarken(String(x)));
    return saetze(a.lead || "").slice(0, 3).map((s) => kuerzen(s, 180));
}
export function kandidatenVon(a) {
    const k = a.kennzahlen?.kandidaten;
    return Array.isArray(k) && k.length ? k : null;
}
export function kandidatenKapitel(k) {
    const i = k.findIndex((x) => /kandidaten/i.test(x.titel));
    return i >= 0 ? i : k.findIndex((x) => x.art === "entscheide");
}
const SPEICHER = "tw-gelesen";
function lesen() { try {
    return JSON.parse(localStorage.getItem(SPEICHER) || "{}");
}
catch {
    return {};
} }
export function gelesen(id) { return new Set(lesen()[id] || []); }
export function alsGelesen(id, n) {
    try {
        const j = lesen();
        j[id] = [...new Set([...(j[id] || []), n])];
        const ids = Object.keys(j);
        if (ids.length > 40)
            delete j[ids[0]];
        localStorage.setItem(SPEICHER, JSON.stringify(j));
    }
    catch { }
}
