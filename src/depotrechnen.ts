// Depot wie in Broker-Apps (Trade Republic, Saxo, Parqet): Veränderung am letzten Tag, Zeiträume mit Vergleich zur Welt,
// Tagesveränderung je Position aus dem Kursarchiv, Gewinner und Verlierer. Ohne Preact, damit die Einheitstests es laden.
//
// Ein- und Auszahlungen: Das Werk liefert den zeitgewichteten Index des Depots und seinen Wert. Daraus ergibt sich der
// Zahlungsfluss je Tag (Wert minus Wert des Vortags mal Indexschritt). Das Schattendepot Welt hat dieselben Flüsse;
// zieht man sie ab, entsteht auch für die Welt eine zeitgewichtete Rendite. Der Vorsprung in Franken über einen
// Zeitraum ist die Differenz der beiden Wertveränderungen, weil sich die Flüsse dort aufheben.
import type { DepotAnalyse, Kurszeile, Position } from "./typen.js";

export type Zeitraum = "1W" | "1M" | "3M" | "YTD" | "MAX";
export const ZEITRAEUME: [Zeitraum, string][] = [["1W", "1W"], ["1M", "1M"], ["3M", "3M"], ["YTD", "YTD"], ["MAX", "Max"]];

type Verlauf = DepotAnalyse["verlauf"];

/** Erster Tag des Zeitraums (ISO); der Ausgangswert ist der letzte Schluss an oder vor diesem Tag. */
export function zeitraumAb(z: Zeitraum, bis: string, erster: string): string {
  const d = new Date(bis + "T12:00:00Z");
  if (z === "1W") d.setUTCDate(d.getUTCDate() - 7);
  else if (z === "1M") d.setUTCMonth(d.getUTCMonth() - 1);
  else if (z === "3M") d.setUTCMonth(d.getUTCMonth() - 3);
  else if (z === "YTD") return `${Number(bis.slice(0, 4)) - 1}-12-31` < erster ? erster : `${Number(bis.slice(0, 4)) - 1}-12-31`;
  else return erster;
  const ab = d.toISOString().slice(0, 10);
  return ab < erster ? erster : ab;
}

/** Index des Ausgangspunkts: letzter Punkt an oder vor «ab», sonst der erste. */
function start(daten: string[], ab: string): number {
  let i = 0;
  for (let j = 0; j < daten.length; j++) if (daten[j] <= ab) i = j;
  return i;
}

export interface Bereich {
  ab: string; bis: string;
  depot: { d: string; v: number }[]; welt: { d: string; v: number }[]; kern: { d: string; v: number }[];
  rendite: { depot: number | null; welt: number | null; kern: number | null };
  /** Rendite pro Jahr (geometrisch), erst ab einem Jahr Dauer, sonst null. */
  proJahr: { depot: number | null; welt: number | null; kern: number | null };
  /** Wertveränderung ohne Ein- und Auszahlungen. */
  gewinnChf: number | null;
  /** Vorsprung gegen das Schattendepot Welt in Franken über den Zeitraum. */
  vorsprungChf: number | null;
}

/** Zeitgewichtete Reihe eines Schattendepots: Flüsse des Depots abziehen, dann verketten. */
function schattenIndex(v: Verlauf, schatten: { datum: string; wert: number }[]): Map<string, number> {
  const fluss = new Map<string, number>();
  for (let i = 1; i < v.depot.length; i++) {
    const a = v.depot[i - 1], b = v.depot[i];
    fluss.set(b.datum, b.wert - a.wert * (b.index / a.index));
  }
  const aus = new Map<string, number>();
  let idx = 1;
  schatten.forEach((p, i) => {
    if (i > 0) { const vor = schatten[i - 1]; idx *= vor.wert ? (p.wert - (fluss.get(p.datum) ?? 0)) / vor.wert : 1; }
    aus.set(p.datum, idx);
  });
  return aus;
}

export function bereich(v: Verlauf, z: Zeitraum): Bereich | null {
  const dep = v.depot;
  if (dep.length < 2) return null;
  const bis = dep[dep.length - 1].datum;
  const ab = zeitraumAb(z, bis, dep[0].datum);
  const i0 = start(dep.map((p) => p.datum), ab);
  const teil = dep.slice(i0);
  const welt = schattenIndex(v, v.welt), kern = schattenIndex(v, v.kern);
  const reihe = (m: Map<string, number>) => {
    const basis = m.get(teil[0].datum);
    return basis ? teil.filter((p) => m.has(p.datum)).map((p) => ({ d: p.datum, v: m.get(p.datum)! / basis - 1 })) : [];
  };
  const depot = teil.map((p) => ({ d: p.datum, v: p.index / teil[0].index - 1 }));
  let gewinn = 0;
  for (let i = 1; i < teil.length; i++) gewinn += teil[i - 1].wert * (teil[i].index / teil[i - 1].index - 1);
  const w = reihe(welt), k = reihe(kern);
  const wertAm = (r: { datum: string; wert: number }[], d: string) => r.find((x) => x.datum === d)?.wert;
  const w0 = wertAm(v.welt, teil[0].datum), w1 = wertAm(v.welt, bis);
  const vorsprung = w0 != null && w1 != null ? (teil[teil.length - 1].wert - teil[0].wert) - (w1 - w0) : null;
  const rendite = { depot: depot[depot.length - 1].v, welt: w.length > 1 ? w[w.length - 1].v : null, kern: k.length > 1 ? k[k.length - 1].v : null };
  const jahre = (Date.parse(bis) - Date.parse(teil[0].datum)) / (365.25 * 864e5);
  const pa = (r: number | null) => (r == null || jahre < 0.999 || r <= -1 ? null : Math.pow(1 + r, 1 / jahre) - 1);
  return {
    ab: teil[0].datum, bis, depot, welt: w, kern: k, rendite,
    proJahr: { depot: pa(rendite.depot), welt: pa(rendite.welt), kern: pa(rendite.kern) },
    gewinnChf: Math.round(gewinn * 100) / 100, vorsprungChf: vorsprung == null ? null : Math.round(vorsprung * 100) / 100,
  };
}

/** Veränderung des Depots am letzten Tag (aus dem Verlauf, ohne Ein- und Auszahlungen). */
export function letzterTag(v: Verlauf): { datum: string; chf: number; pct: number } | null {
  const d = v.depot;
  if (d.length < 2) return null;
  const a = d[d.length - 2], b = d[d.length - 1];
  const r = b.index / a.index - 1;
  return { datum: b.datum, chf: Math.round(a.wert * r * 100) / 100, pct: r };
}

/** Die Basis, auf der sich eine Position täglich bewegt: bei CFD das Engagement, sonst der Wert. */
export function basisChf(p: Position): number { return p.art === "CFD" ? p.engagement_chf : p.wert_chf; }

export interface Tag { datum: string; pct: number; chf: number }
/** Tagesveränderung einer Position in Franken: letzte zwei Schlusskurse bis zum Saxo-Stand, mit Wechselkurs. */
export function tagPosition(p: Position, zeilen: Kurszeile[], fx: Kurszeile[] | null, bis: string | null): Tag | null {
  const z = zeilen.filter((x) => !bis || x.datum <= bis);
  if (z.length < 2) return null;
  const a = z[z.length - 2], b = z[z.length - 1];
  const fxAm = (d: string) => { if (!fx) return 1; let k: number | null = null; for (const x of fx) if (x.datum <= d) k = x.schluss; return k ?? fx[0]?.schluss ?? 1; };
  if (!a.schluss || !fxAm(a.datum)) return null;
  const pct = (b.schluss * fxAm(b.datum)) / (a.schluss * fxAm(a.datum)) - 1;
  const heute = basisChf(p);
  return { datum: b.datum, pct, chf: Math.round((heute - heute / (1 + pct)) * 100) / 100 };
}

/** Gewinner und Verlierer des Tages nach Franken, je höchstens zwei. */
export function beweger<T extends { tag: Tag | null }>(zeilen: T[]): { hoch: T[]; tief: T[] } {
  const mit = zeilen.filter((z) => z.tag && Math.abs(z.tag.chf) >= 0.5);
  return {
    hoch: mit.filter((z) => z.tag!.chf > 0).sort((a, b) => b.tag!.chf - a.tag!.chf).slice(0, 2),
    tief: mit.filter((z) => z.tag!.chf < 0).sort((a, b) => a.tag!.chf - b.tag!.chf).slice(0, 2),
  };
}

/** Teil der Aufteilung mit Farbklasse (k0–k4 je eine geprüfte Farbe, kw grau, kc Cash schraffiert). */
export interface Anteil { name: string; g: number; k: string; weitere?: true }
/** Aufteilung für Band und Legende: die fünf grössten Teile, ein Rest ab zwei Teilen als «Weitere», Cash zuletzt.
 *  Teile ohne positives Gewicht (Short) erscheinen nicht im Band. */
export function aufteilung(teile: { name: string; gewicht: number | null }[], cash: number | null): { liste: Anteil[]; rest: { name: string; gewicht: number }[] } {
  const sortiert = teile.filter((t) => (t.gewicht || 0) > 0).map((t) => ({ name: t.name, gewicht: t.gewicht as number }))
    .sort((a, b) => b.gewicht - a.gewicht);
  const n = sortiert.length <= 6 ? sortiert.length : 5;    // ein einzelner sechster Teil braucht kein «Weitere»
  const haupt = sortiert.slice(0, n), rest = sortiert.slice(n), c = Math.max(0, cash || 0);
  const liste: Anteil[] = haupt.map((t, i) => ({ name: t.name, g: t.gewicht, k: i < 5 ? `k${i}` : "kw" }));
  if (rest.length) liste.push({ name: "Weitere", g: rest.reduce((s, t) => s + t.gewicht, 0), k: "kw", weitere: true });
  if (c > 0) liste.push({ name: "Cash", g: c, k: "kc" });
  return { liste, rest };
}

/** G/V seit Kauf einer Position in Franken: zuerst die Bilanz aus den Saxo-Buchungen (Wert plus alle Buchungen: Kauf,
 *  Courtage, Stempel, Dividende netto, CFD-Finanzierung), dann die Zerlegung des Werks (heutiger Wert − bezahlte Franken),
 *  sonst Saxos Zahl (nur der Kurs). Prozent immer als Bruch aus Franken, nie aus Saxos Prozentfeld. */
export function gvVon(p: Position): { chf: number; pct: number | null; zerlegt: boolean } {
  if (p.bilanz) return { chf: p.bilanz.total_chf, pct: p.bilanz.pct, zerlegt: true };
  const z = p.zerlegung;
  if (z) return { chf: z.total_chf, pct: z.pct, zerlegt: z.vollstaendig };
  const gv = p.gv_chf || 0;
  return { chf: gv, pct: p.einstand_chf > 0 ? gv / p.einstand_chf : null, zerlegt: false };
}

export interface GvSumme {
  /** kurs + waehrung = Kurs und Währung; kosten, finanzierung positiv = bezahlt; dividenden netto (mit übrigen Buchungen) */
  total: number; kurs: number; waehrung: number; kosten: number; dividenden: number; finanzierung: number;
  kasse: { total: number; investiert: number; pct: number | null }; cfd: { total: number; kurs: number; kosten: number; finanzierung: number; n: number };
  /** alle Positionen vollständig zerlegt (Bilanz oder Zerlegung) */
  zerlegt: boolean;
  /** alle Positionen mit Bilanz aus den Saxo-Buchungen (Dividenden und Finanzierung sind enthalten) */
  bilanz: boolean;
}
/** Summe über das Depot: Kurs und Währung, Kosten, Dividenden, Finanzierung und Total; Aktien und ETF mit Prozent auf die
 *  eingesetzten Franken, CFD getrennt (kein eingesetztes Kapital). */
export function gvSumme(ps: Position[]): GvSumme {
  const s: GvSumme = { total: 0, kurs: 0, waehrung: 0, kosten: 0, dividenden: 0, finanzierung: 0, kasse: { total: 0, investiert: 0, pct: null },
    cfd: { total: 0, kurs: 0, kosten: 0, finanzierung: 0, n: 0 }, zerlegt: ps.length > 0, bilanz: ps.length > 0 };
  for (const p of ps) {
    const z = p.zerlegung, b = p.bilanz, g = gvVon(p);
    const cfd = b ? p.art === "CFD" : z?.art === "cfd" || (!z && p.art === "CFD");
    s.total += g.chf;
    if (!g.zerlegt) s.zerlegt = false;
    if (!b) s.bilanz = false;
    const kurs = b ? b.kurs_chf ?? b.kurs_und_waehrung_chf : z ? z.kurs_chf : p.gv_chf || 0;
    const kosten = b ? -b.gebuehren_chf : z?.kosten_chf || 0;
    s.kurs += kurs;
    s.waehrung += b ? (b.kurs_chf != null ? b.waehrung_chf || 0 : 0) : z?.waehrung_chf || 0;
    s.kosten += kosten;
    if (b) { s.dividenden += b.dividenden_chf + b.uebrige_chf; s.finanzierung += -b.finanzierung_chf; }
    if (cfd) {
      s.cfd.n += 1; s.cfd.total += g.chf; s.cfd.kurs += kurs; s.cfd.kosten += kosten; s.cfd.finanzierung += b ? -b.finanzierung_chf : 0;
    } else {
      s.kasse.total += g.chf;
      s.kasse.investiert += b ? b.eingesetzt_chf || 0 : z ? z.investiert_chf || 0 : Math.max(0, p.einstand_chf || 0);
    }
  }
  s.kasse.pct = s.kasse.investiert > 0 ? s.kasse.total / s.kasse.investiert : null;
  return s;
}

/** Das Depot am letzten Handelstag: Summe der Tagesveränderungen aller Positionen (nicht der Saxo-Verlauf, dessen
 *  Stände auch während des Handels gezogen sein können), dazu grösster Gewinner und Verlierer in Franken. */
export function depotTag<T extends { p: Position; tag: Tag | null }>(zeilen: T[]): { datum: string; chf: number; pct: number | null; hoch: T | null; tief: T | null; n: number } | null {
  const mit = zeilen.filter((z) => z.tag);
  if (!mit.length) return null;
  const datum = mit.map((z) => z.tag!.datum).sort().pop()!;
  const chf = Math.round(mit.reduce((s, z) => s + z.tag!.chf, 0) * 100) / 100;
  const vorher = mit.reduce((s, z) => s + z.p.wert_chf, 0) - chf;
  const sortiert = mit.slice().sort((a, b) => b.tag!.chf - a.tag!.chf);
  const hoch = sortiert[0].tag!.chf >= 0.5 ? sortiert[0] : null, tief = sortiert[sortiert.length - 1].tag!.chf <= -0.5 ? sortiert[sortiert.length - 1] : null;
  return { datum, chf, pct: vorher > 0 ? chf / vorher : null, hoch, tief, n: mit.length };
}

/** Anteil einer Position am Depotwert (mit Cash). CFD haben keinen: ihr «Wert» bei Saxo ist der offene Gewinn oder Verlust. */
export function anteilAmDepot(p: Position, depotwert: number): number | null { return p.art === "CFD" || depotwert <= 0 ? null : p.wert_chf / depotwert; }

/** Aufteilung des Marktengagements (Hebel-ETF und CFD mit dem vollen Betrag, den sie bewegen) samt Cash, zusammen 100 %. */
export function anteileNach(ps: Position[], cash: number, sicht: "thema" | "region" | "waehrung" | "art"): { teile: { name: string; gewicht: number | null }[]; cash: number | null } {
  const m = new Map<string, number>();
  let summe = Math.max(0, cash);
  for (const p of ps) {
    const k = (sicht === "thema" ? p.thema : sicht === "region" ? p.region : sicht === "waehrung" ? (p.waehrung || "CHF").toUpperCase() : p.art) || "ohne Zuordnung";
    const e = Math.abs(p.engagement_chf || p.wert_chf || 0);
    m.set(k, (m.get(k) || 0) + e); summe += e;
  }
  return { teile: [...m].map(([name, w]) => ({ name, gewicht: summe > 0 ? w / summe : null })), cash: summe > 0 ? Math.max(0, cash) / summe : null };
}
