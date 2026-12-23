import { eroeffnungAus, fehlenderTag, zusammen } from "./kursluecke.ts";
const ja = (b: boolean, m: string) => { if (!b) throw new Error(m); };
const s = (x: string) => Date.parse(x) / 1000;
// ASM International, wie Yahoo am 23.12.2026 nachts antwortete
const res = (letzter: number | null) => ({
  meta: { gmtoffset: 3600, regularMarketTime: s("2026-12-22T16:37:00Z"), regularMarketPrice: 620, regularMarketDayHigh: 634,
    regularMarketDayLow: 616.2, regularMarketVolume: 173752 },
  timestamp: [s("2026-12-21T08:00:00Z"), s("2026-12-22T08:00:00Z")], indicators: { quote: [{ close: [642, letzter] }] } });
const nachts = s("2026-12-23T04:00:00Z");

Deno.test("leerer Schluss: der Tag kommt aus dem Kopf der Antwort", () => {
  const t = fehlenderTag(res(null), "2026-12-23", nachts, 1800);
  ja(t?.datum === "2026-12-22" && t.schluss === 620 && t.hoch === 634 && t.tief === 616.2, JSON.stringify(t));
});
Deno.test("vorhandener Schluss, laufende oder eben beendete Sitzung: nichts ergänzen", () => {
  ja(fehlenderTag(res(620), "2026-12-23", nachts, 1800) === null, "vorhanden");
  ja(fehlenderTag(res(null), "2026-12-22", nachts, 1800) === null, "laufend");
  ja(fehlenderTag(res(null), "", s("2026-12-22T16:50:00Z"), 1800) === null, "Nachlauf");
});
Deno.test("Eröffnung aus der Stundenreihe", () => {
  const st = { meta: { gmtoffset: 3600 }, timestamp: [s("2026-12-21T16:00:00Z"), s("2026-12-22T08:00:00Z"), s("2026-12-22T09:00:00Z")],
    indicators: { quote: [{ open: [640, 631.6, 625] }] } };
  ja(eroeffnungAus(st, "2026-12-22") === 631.6 && eroeffnungAus(st, "2026-12-20") === null, "Eröffnung");
});
Deno.test("Archivtage, die Yahoo weglässt, bleiben", () => {
  const z = zusammen([{ datum: "2026-12-17", c: 1 }, { datum: "2026-12-21", c: 2 }], [{ datum: "2026-12-17", c: 9 }, { datum: "2026-12-22", c: 3 }]);
  ja(z.map((x) => `${x.datum.slice(8)}:${x.c}`).join() === "17:9,21:2,22:3", JSON.stringify(z));
});
