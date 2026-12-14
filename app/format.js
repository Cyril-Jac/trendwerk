const zahl = (st, max = st) => new Intl.NumberFormat("de-CH", { minimumFractionDigits: st, maximumFractionDigits: max });
const Z0 = zahl(0), Z1 = zahl(1), Z2 = zahl(2);
export function chf(x, stellen = 0) {
    if (x == null || !isFinite(x))
        return "–";
    return `${x < 0 ? "−" : ""}${(stellen === 2 ? Z2 : Z0).format(Math.abs(x))} CHF`;
}
export function quellen(n) { return n === 1 ? "Die Quelle" : `Alle ${n} Quellen`; }
export function chfDiff(x, stellen = 0) {
    if (x == null || !isFinite(x))
        return "–";
    const g = stellen === 2 ? 0.005 : 0.5;
    return `${x > g ? "+" : x < -g ? "−" : "±"}${(stellen === 2 ? Z2 : Z0).format(Math.abs(x))} CHF`;
}
export function betrag(x, w, stellen = 2) {
    if (x == null || !isFinite(x))
        return "–";
    const f = Math.abs(x) >= 1000 ? Z0 : stellen === 2 ? Z2 : zahl(0, 4);
    return `${f.format(x)}${w ? " " + w : ""}`;
}
export function kurs(x, w) {
    if (x == null || !isFinite(x))
        return "–";
    const st = Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 10 ? 2 : 3;
    return `${zahl(st, st).format(x)}${w ? " " + w : ""}`;
}
export function pct(x, vorzeichen = true) {
    if (x == null || !isFinite(x))
        return "–";
    const s = Z1.format(Math.abs(x * 100));
    const v = !vorzeichen ? (x < 0 ? "−" : "") : x > 0.0005 ? "+" : x < -0.0005 ? "−" : "±";
    return `${v}${s} %`;
}
export function anteil(x) {
    if (x == null || !isFinite(x))
        return "–";
    return `${Z1.format(x * 100)} %`;
}
export function richtung(x) {
    if (x == null || !isFinite(x) || Math.abs(x) < 0.0005)
        return "";
    return x > 0 ? "plus" : "minus";
}
export function ganz(x) {
    return x == null ? "–" : Z0.format(x);
}
let uhr = () => new Date();
export function setzeJetzt(d) { uhr = d ? () => new Date(d.getTime()) : () => new Date(); }
export function jetzt() { return uhr(); }
const MONATE = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
function zh(iso) { return new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso); }
function teile(d) {
    const f = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false });
    const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
    return { j: +p.year, m: +p.month, t: +p.day, h: p.hour, min: p.minute };
}
export function datum(iso, jahr = true) {
    if (!iso)
        return "–";
    const p = teile(zh(iso));
    return `${p.t}. ${MONATE[p.m - 1]}${jahr ? " " + p.j : ""}`;
}
export function datumLang(iso) {
    const d = zh(iso);
    const wt = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", weekday: "long" }).format(d);
    return `${wt}, ${datum(iso)}`;
}
export function zeit(iso) {
    if (!iso)
        return "–";
    const p = teile(zh(iso));
    return `${p.h}:${p.min}`;
}
export function wann(iso) {
    if (!iso)
        return "–";
    const d = zh(iso), j = uhr();
    const heute = teile(j), t = teile(d);
    const gestern = teile(new Date(j.getTime() - 86400000));
    if (t.j === heute.j && t.m === heute.m && t.t === heute.t)
        return `heute, ${t.h}:${t.min}`;
    if (t.j === gestern.j && t.m === gestern.m && t.t === gestern.t)
        return `gestern, ${t.h}:${t.min}`;
    return `${datum(iso, t.j !== heute.j)}, ${t.h}:${t.min}`;
}
export function heuteIso() {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(uhr());
}
export const ZUSTAND = {
    wartet: "wartet auf die Eröffnung", order_offen: "Order offen", nicht_ausgefuehrt: "nicht ausgeführt", zurueckgezogen: "zurückgezogen",
    verfallen: "verfallen", laufend: "läuft", faellig: "fällig", geschlossen: "abgeschlossen",
};
export const HALTUNG = {
    bleibt: "bleibt", aendert: "ändert", raus: "raus", bedingung_erfuellt: "Bedingung erfüllt", bedingung_faellt: "Bedingung fällt",
};
export const GRUND = {
    stopp: "Stopp erreicht", stopp_luecke: "Kurslücke durch den Stopp", ziel: "Ziel erreicht", ziel_luecke: "Kurslücke über das Ziel",
    stopp_und_ziel_gleicher_tag: "Stopp und Ziel am selben Tag (schlechterer Fall)", redaktion: "Ausstieg der Redaktion", horizont: "Horizont erreicht",
};
export const URTEIL = {
    eingetreten: "eingetreten", teilweise: "teilweise", nicht_eingetreten: "nicht eingetreten", offen: "offen", faellig: "fällig, noch ohne Urteil",
};
export const AUSF = { markt: "Markt", limit: "Limit", kurs_bedingung: "Kursbedingung", ereignis_bedingung: "Ereignisbedingung" };
export function ausfuehrungText(a, w) {
    if (a.typ === "markt")
        return "zur nächsten Eröffnung";
    if (a.typ === "limit")
        return `Limit ${kurs(a.limit, w)}, gültig bis ${datum(a.gueltig_bis)}`;
    if (a.typ === "kurs_bedingung")
        return `wenn der Kurs ${a.richtung === "unter" ? "unter" : "über"} ${kurs(a.kurs, w)} geht, bis ${datum(a.gueltig_bis)}`;
    return `wenn eintritt: ${a.ereignis ?? ""} (bis ${datum(a.gueltig_bis)})`;
}
const ZUSATZ = /\b(?:UCITS|ETF|ETC|Acc|Dist|1C|USD|EUR|CHF|Inc|Corp|Corporation|Holdings?|AG|SE|SA|S\.A|N\.?V|plc|Ltd|Limited|Company|Co|Class [A-C]|Namenaktien|Inhaberaktien|A\/S)\b\.?/gi;
export function kurzName(name, symbol) {
    if (!name)
        return symbol || "";
    let k = name.replace(/\((?:EUR|USD|CHF|GBP|Acc|Dist)\)/gi, " ").replace(ZUSATZ, " ").replace(/\s{2,}/g, " ").replace(/[\s,.–-]+$/, "").trim();
    if (/\bLeveraged\b/i.test(k))
        k = `${k.replace(/\b(?:Leveraged|Daily)\b/gi, " ").replace(/\s{2,}/g, " ").trim()} 2×`;
    k = k.replace(/\b(Usa|Uk|Emu|Acwi)\b/g, (x) => x.toUpperCase()).replace(/\s[A-C]$/, "").trim();
    return k.length >= 2 ? k : name;
}
const MARKT = {
    "^GSPC": "S&P 500", "^NDX": "Nasdaq-100", "^STOXX50E": "Euro Stoxx 50", "^SSMI": "SMI", "^GDAXI": "DAX", "^VIX": "Volatilität (VIX)",
    "^TNX": "US-Zins 10 J.", "GC=F": "Gold", "CL=F": "Öl (WTI)", "EURCHF=X": "EUR/CHF", "USDCHF=X": "USD/CHF",
    "IUSQ.DE": "Welt (ACWI)", "CL2.PA": "USA 2× (MSCI USA)",
};
export function marktName(symbol, name) { return MARKT[symbol] || kurzName(name, symbol); }
export function laenge(name) { const n = (name || "").length; return n > 40 ? "sehr-lang" : n > 24 ? "lang" : ""; }
