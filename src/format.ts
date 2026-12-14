// Zahlen und Daten im Schweizer Format (12'885.70, +3.4 %, 9. Dez. 2026). Vorzeichen immer sichtbar bei Veränderungen.

const zahl = (st: number, max = st) => new Intl.NumberFormat("de-CH", { minimumFractionDigits: st, maximumFractionDigits: max });
const Z0 = zahl(0), Z1 = zahl(1), Z2 = zahl(2);

export function chf(x: number | null | undefined, stellen = 0): string {
  if (x == null || !isFinite(x)) return "–";
  return `${x < 0 ? "−" : ""}${(stellen === 2 ? Z2 : Z0).format(Math.abs(x))} CHF`;
}
export function quellen(n: number): string { return n === 1 ? "Die Quelle" : `Alle ${n} Quellen`; }
export function chfDiff(x: number | null | undefined, stellen = 0): string {
  if (x == null || !isFinite(x)) return "–";
  const g = stellen === 2 ? 0.005 : 0.5;
  return `${x > g ? "+" : x < -g ? "−" : "±"}${(stellen === 2 ? Z2 : Z0).format(Math.abs(x))} CHF`;
}
export function betrag(x: number | null | undefined, w?: string | null, stellen = 2): string {
  if (x == null || !isFinite(x)) return "–";
  const f = Math.abs(x) >= 1000 ? Z0 : stellen === 2 ? Z2 : zahl(0, 4);
  return `${f.format(x)}${w ? " " + w : ""}`;
}
export function kurs(x: number | null | undefined, w?: string | null): string {
  if (x == null || !isFinite(x)) return "–";
  const st = Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 10 ? 2 : 3;
  return `${zahl(st, st).format(x)}${w ? " " + w : ""}`;
}
export function pct(x: number | null | undefined, vorzeichen = true): string {
  if (x == null || !isFinite(x)) return "–";
  const s = Z1.format(Math.abs(x * 100));
  const v = !vorzeichen ? (x < 0 ? "−" : "") : x > 0.0005 ? "+" : x < -0.0005 ? "−" : "±";
  return `${v}${s} %`;
}
export function anteil(x: number | null | undefined): string {
  if (x == null || !isFinite(x)) return "–";
  return `${Z1.format(x * 100)} %`;
}
export function richtung(x: number | null | undefined): "plus" | "minus" | "" {
  if (x == null || !isFinite(x) || Math.abs(x) < 0.0005) return "";
  return x > 0 ? "plus" : "minus";
}
export function ganz(x: number | null | undefined): string {
  return x == null ? "–" : Z0.format(x);
}

// «Jetzt» ist im Testmodus fest (erfundene Daten haben ein festes Datum), sonst die Uhr.
let uhr: () => Date = () => new Date();
export function setzeJetzt(d: Date | null) { uhr = d ? () => new Date(d.getTime()) : () => new Date(); }
export function jetzt(): Date { return uhr(); }

const MONATE = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sept.", "Okt.", "Nov.", "Dez."];
function zh(iso: string): Date { return new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso); }
function teile(d: Date) {
  const f = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { j: +p.year, m: +p.month, t: +p.day, h: p.hour, min: p.minute };
}
export function datum(iso?: string | null, jahr = true): string {
  if (!iso) return "–";
  const p = teile(zh(iso));
  return `${p.t}. ${MONATE[p.m - 1]}${jahr ? " " + p.j : ""}`;
}
export function datumLang(iso: string): string {
  const d = zh(iso);
  const wt = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", weekday: "long" }).format(d);
  return `${wt}, ${datum(iso)}`;
}
export function zeit(iso?: string | null): string {
  if (!iso) return "–";
  const p = teile(zh(iso));
  return `${p.h}:${p.min}`;
}
export function wann(iso?: string | null): string {
  if (!iso) return "–";
  const d = zh(iso), j = uhr();
  const heute = teile(j), t = teile(d);
  const gestern = teile(new Date(j.getTime() - 86400000));
  if (t.j === heute.j && t.m === heute.m && t.t === heute.t) return `heute, ${t.h}:${t.min}`;
  if (t.j === gestern.j && t.m === gestern.m && t.t === gestern.t) return `gestern, ${t.h}:${t.min}`;
  return `${datum(iso, t.j !== heute.j)}, ${t.h}:${t.min}`;
}
export function heuteIso(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(uhr());
}

export const ZUSTAND: Record<string, string> = {
  wartet: "wartet auf die Eröffnung", order_offen: "Order offen", nicht_ausgefuehrt: "nicht ausgeführt", zurueckgezogen: "zurückgezogen",
  verfallen: "verfallen", laufend: "läuft", faellig: "fällig", geschlossen: "abgeschlossen",
};
export const HALTUNG: Record<string, string> = {
  bleibt: "bleibt", aendert: "ändert", raus: "raus", bedingung_erfuellt: "Bedingung erfüllt", bedingung_faellt: "Bedingung fällt",
};
export const GRUND: Record<string, string> = {
  stopp: "Stopp erreicht", stopp_luecke: "Kurslücke durch den Stopp", ziel: "Ziel erreicht", ziel_luecke: "Kurslücke über das Ziel",
  stopp_und_ziel_gleicher_tag: "Stopp und Ziel am selben Tag (schlechterer Fall)", redaktion: "Ausstieg der Redaktion", horizont: "Horizont erreicht",
};
export const URTEIL: Record<string, string> = {
  eingetreten: "eingetreten", teilweise: "teilweise", nicht_eingetreten: "nicht eingetreten", offen: "offen", faellig: "fällig, noch ohne Urteil",
};
export const AUSF: Record<string, string> = { markt: "Markt", limit: "Limit", kurs_bedingung: "Kursbedingung", ereignis_bedingung: "Ereignisbedingung" };

export function ausfuehrungText(a: { typ: string; limit?: number; richtung?: string; kurs?: number; ereignis?: string; gueltig_bis?: string }, w?: string | null): string {
  if (a.typ === "markt") return "zur nächsten Eröffnung";
  if (a.typ === "limit") return `Limit ${kurs(a.limit, w)}, gültig bis ${datum(a.gueltig_bis)}`;
  if (a.typ === "kurs_bedingung") return `wenn der Kurs ${a.richtung === "unter" ? "unter" : "über"} ${kurs(a.kurs, w)} geht, bis ${datum(a.gueltig_bis)}`;
  return `wenn eintritt: ${a.ereignis ?? ""} (bis ${datum(a.gueltig_bis)})`;
}

// Lange Fondsnamen und Firmenzusätze für knappe Stellen kürzen (Kacheln, Märkte, Legenden). Der volle Name steht
// weiter im Detail und im title-Attribut. «iShares MSCI All Country World UCITS ETF USD Acc» → «iShares MSCI All Country World».
const ZUSATZ = /\b(?:UCITS|ETF|ETC|Acc|Dist|1C|USD|EUR|CHF|Inc|Corp|Corporation|Holdings?|AG|SE|SA|S\.A|N\.?V|plc|Ltd|Limited|Company|Co|Class [A-C]|Namenaktien|Inhaberaktien|A\/S)\b\.?/gi;
export function kurzName(name: string | null | undefined, symbol?: string | null): string {
  if (!name) return symbol || "";
  let k = name.replace(/\((?:EUR|USD|CHF|GBP|Acc|Dist)\)/gi, " ").replace(ZUSATZ, " ").replace(/\s{2,}/g, " ").replace(/[\s,.–-]+$/, "").trim();
  // Hebel-ETF: «Leveraged … Daily» → «… 2×»; Länderkürzel gross; Aktienklasse am Ende («Novo Nordisk B») weg
  if (/\bLeveraged\b/i.test(k)) k = `${k.replace(/\b(?:Leveraged|Daily)\b/gi, " ").replace(/\s{2,}/g, " ").trim()} 2×`;
  k = k.replace(/\b(Usa|Uk|Emu|Acwi)\b/g, (x) => x.toUpperCase()).replace(/\s[A-C]$/, "").trim();
  return k.length >= 2 ? k : name;
}
const MARKT: Record<string, string> = {
  "^GSPC": "S&P 500", "^NDX": "Nasdaq-100", "^STOXX50E": "Euro Stoxx 50", "^SSMI": "SMI", "^GDAXI": "DAX", "^VIX": "Volatilität (VIX)",
  "^TNX": "US-Zins 10 J.", "GC=F": "Gold", "CL=F": "Öl (WTI)", "EURCHF=X": "EUR/CHF", "USDCHF=X": "USD/CHF",
  "IUSQ.DE": "Welt (ACWI)", "CL2.PA": "USA 2× (MSCI USA)",
};
export function marktName(symbol: string, name?: string | null): string { return MARKT[symbol] || kurzName(name, symbol); }
/** Längenklasse für Überschriften mit Titelnamen: kleinere Schrift statt vier Zeilen. */
export function laenge(name: string | null | undefined): string { const n = (name || "").length; return n > 40 ? "sehr-lang" : n > 24 ? "lang" : ""; }
