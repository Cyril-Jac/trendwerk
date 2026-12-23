// Yahoo lässt nachts den Schluss des jüngsten Handelstags in der Tagesreihe leer (geprüft 23.12.2026: US-Titel ein Tag,
// Xetra bis drei Tage). Kurs, Hoch und Tief dieses Tages stehen dann nur im Kopf der Antwort, die Eröffnung im Stundenkurs.
type Reihe = Record<string, any>;
export type Tag = { t: number; datum: string; schluss: number; hoch: number | null; tief: number | null; volumen: number | null };

const tagVon = (t: number, off: number) => new Date((t + off) * 1000).toISOString().slice(0, 10);

/** Der jüngste abgeschlossene Handelstag laut Kopf, wenn ihn die Tagesreihe nicht hat; sonst null. «laufend»: Tag einer offenen Sitzung. */
export function fehlenderTag(res: Reihe, laufend: string, jetzt: number, nachlauf: number): Tag | null {
  const m = res?.meta || {}, off = Number(m.gmtoffset || 0), t = Number(m.regularMarketTime || 0), c = Number(m.regularMarketPrice);
  if (!t || !(c > 0) || jetzt < t + nachlauf) return null;
  const datum = tagVon(t, off);
  if (datum === laufend) return null;
  const schluss = res.indicators?.quote?.[0]?.close || [];
  const da = ((res.timestamp || []) as number[]).some((x, i) => schluss[i] > 0 && tagVon(x, off) >= datum);
  if (da) return null;
  const n = (x: unknown) => (Number(x) > 0 ? Number(x) : null);
  return { t, datum, schluss: c, hoch: n(m.regularMarketDayHigh), tief: n(m.regularMarketDayLow), volumen: n(m.regularMarketVolume) };
}

/** Eröffnung eines Tages aus der Stundenreihe: der erste Kurs des Tages. */
export function eroeffnungAus(res: Reihe, datum: string): number | null {
  const off = Number(res?.meta?.gmtoffset || 0), o = res?.indicators?.quote?.[0]?.open || [];
  const i = ((res?.timestamp || []) as number[]).findIndex((x, k) => o[k] > 0 && tagVon(x, off) === datum);
  return i < 0 ? null : Number(o[i]);
}

/** Tage, die nur im Archiv stehen, bleiben erhalten; bei gleichem Datum gilt die frische Zeile. */
export function zusammen<T extends { datum?: unknown }>(archiv: T[], frisch: T[]): T[] {
  const m = new Map(archiv.map((z) => [String(z.datum), z]));
  for (const z of frisch) m.set(String(z.datum), z);
  return [...m.values()].sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
}
