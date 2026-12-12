// Einheitstests für «Antwort zuerst» (3.3): die eine Zahl je Call, der Urteilssatz, der Stand im Duell und die Sätze.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hauptzahl, urteilSatz, duellStand, duellWorte, abstandZumLimit } from "../../app/lage.js";
import { saetze } from "../../app/kapitel.js";

const basis = { art: "kauf", symbol: "X", name: "X AG", waehrung: "USD", ausfuehrung: { typ: "markt" }, ereignisse: [], veroeffentlicht_at: "2026-10-12T06:12:00Z" };
const laufend = { art: "laufend", von: "2026-10-12", bis: "2026-12-08", tage: 57, brutto_chf: 0.087, netto_chf: 0.079, welt_netto_chf: 0.004, thema_netto_chf: 0.03, relativ_welt: 0.075 };

test("Kauf mit Ergebnis: Zahl nach Kosten, Farbe nach Vorzeichen", () => {
  const h = hauptzahl({ ...basis, stand: { zustand: "laufend", ergebnis: laufend, horizonte: [], fahrplan: [], hinweise: [] } });
  assert.equal(h.text, "+7.9 %");
  assert.equal(h.ton, "plus");
  assert.equal(h.etikett, "seit Einstieg, nach Kosten");
});

test("Warnung: der Titel neutral, das Urteil in Worten", () => {
  const e = { ...laufend, brutto_chf: -0.052, netto_chf: null, relativ_welt: 0.058 };
  const c = { ...basis, art: "warnung", stand: { zustand: "laufend", ergebnis: e, horizonte: [], fahrplan: [], hinweise: [] } };
  const h = hauptzahl(c);
  assert.equal(h.text, "−5.2 %");
  assert.equal(h.ton, "");
  assert.equal(h.urteil, "richtig");
  assert.match(urteilSatz(c), /Die Warnung liegt richtig/);
});

test("Offene Limit-Order: Abstand zum Limit, Entgangenes zählt nicht und ist nie grün", () => {
  const c = { ...basis, waehrung: "EUR", ausfuehrung: { typ: "limit", limit: 41.5, gueltig_bis: "2026-12-23" },
    stand: { zustand: "order_offen", hypothese: { datum: "2026-12-07", kurs: 44.2 }, verpasst: { von: "2026-12-07", bis: "2026-12-08", instrument: 0.012, welt: 0.002, relativ_welt: 0.01 }, horizonte: [], fahrplan: [], hinweise: [] } };
  assert.ok(Math.abs(abstandZumLimit(c) - (44.2 - 41.5) / 44.2) < 1e-12);
  const h = hauptzahl(c);
  assert.equal(h.text, "6.1 %");
  assert.equal(h.ton, "");
  assert.equal(h.etikett, "bis zum Limit");
  assert.match(h.zusatz, /entgangen \+1\.2 %, zählt nicht/);
  assert.match(urteilSatz(c), /^Die Order ist noch nicht ausgeführt: Limit 41\.50 EUR, der Kurs liegt noch darüber\. Sie gilt bis 23\. Dez\. 2026\.$/);
});

test("Urteilssatz nennt die letzte Haltung der Redaktion", () => {
  const c = { ...basis, ereignisse: [{ id: 1, call_id: "C", art: "haltung", ausgabe_id: "A-2026-12-09", daten: { haltung: "bleibt" }, quelle: "ausgabe", erfasst_at: "" }],
    stand: { zustand: "laufend", ergebnis: laufend, horizonte: [], fahrplan: [], hinweise: [] } };
  assert.equal(urteilSatz(c, "Ausgabe Nr. 4"), "Im Plus seit dem Einstieg und vor der Welt. Die Redaktion bleibt dabei (Ausgabe Nr. 4).");
});

test("Duell: gerundet wie angezeigt, damit Satz und Zahlen zusammenpassen", () => {
  const s = duellStand(-0.0243, -0.0352);
  assert.deepEqual(s, { vorne: "autor", abstand: 1.1 });
  assert.equal(duellWorte(s), "Autor vorne");
  assert.equal(duellWorte(duellStand(0.01, 0.0104)), "Gleichstand");
  assert.equal(duellWorte(duellStand(null, 0.01)), "noch offen");
});

test("Sätze: Abkürzungen, Daten und Ordnungszahlen trennen nicht", () => {
  assert.deepEqual(saetze("Auftragsbestand von 11.4 Mrd. USD [F-A-2026-10-12-2] und mehr. Am 7. Dez. 2026 kaufte er z. B. Aktien. Die 3. Welle kommt."),
    ["Auftragsbestand von 11.4 Mrd. USD und mehr.", "Am 7. Dez. 2026 kaufte er z. B. Aktien.", "Die 3. Welle kommt."]);
});
