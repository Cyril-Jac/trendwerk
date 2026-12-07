// Einheitstests für die Ordermaske und das Zahlenformat (laufen auf dem übersetzten JavaScript in app/).
import { test } from "node:test";
import assert from "node:assert/strict";
import { kosten, ticket, STANDARD_MODELL, indexReihe, fxKurs } from "../../app/rechnen.js";
import { pct, chf, chfDiff, anteil } from "../../app/format.js";

const M = { ...STANDARD_MODELL, kurse_fx: { "USDCHF=X": 0.8, "EURCHF=X": 0.95 } };

test("Kosten wie werk/kosten.py: Mindestgebühr, Umsatzabgabe, Währungswechsel", () => {
  const k = kosten(100, "USD", M);
  assert.ok(Math.abs(k.kommission - 0.8) < 1e-9);
  assert.ok(Math.abs(k.total - (0.8 + 100 * (0.0015 + 0.0025))) < 1e-9);
  assert.equal(k.mindestgebuehr, true);
  const ch = kosten(10000, "CHF", M);
  assert.ok(Math.abs(ch.total - (8 + 10000 * 0.00075)) < 1e-9);
  assert.equal(fxKurs(M, "JPY"), null);
});

test("Ticket: Stück abgerundet, Cash und Gewichte danach", () => {
  const d = { depotwert_chf: 10000, cash_chf: 2000, positionen: [{ saxo: "ABC:xnas", yahoo: "ABC", engagement_chf: 1000, hebel: 1, menge: 10, thema: "T" }],
    nach: { thema: [{ name: "T", chf: 1500, gewicht: 0.15 }] } };
  const t = ticket({ richtung: "kauf", modus: "betrag", wert: 1000, kurs: 50, waehrung: "USD", saxo: "ABC" }, M, d);
  assert.equal(t.stueck, 25);
  assert.ok(Math.abs(t.kurswertChf - 1000) < 1e-9);
  assert.ok(t.cashNachher < 1000 && t.cashNachher > 980);
  assert.ok(Math.abs(t.gewichtVorher - 0.1) < 1e-9);
  assert.ok(t.gewichtNachher > 0.199 && t.gewichtNachher < 0.201);
  assert.ok(t.themaNachher > t.themaVorher);
  const zuViel = ticket({ richtung: "kauf", modus: "betrag", wert: 5000, kurs: 50, waehrung: "USD", saxo: "ABC" }, M, d);
  assert.ok(zuViel.hinweise.some((h) => h.includes("Cash reicht nicht")));
  const keins = ticket({ richtung: "kauf", modus: "betrag", wert: 10, kurs: 50, waehrung: "USD" }, M, null);
  assert.equal(keins.stueck, 0);
});

test("Index-Reihe in CHF ab Startdatum", () => {
  const r = indexReihe([{ d: "2026-12-01", c: 10, fx: 1 }, { d: "2026-12-02", c: 11, fx: 1 }, { d: "2026-12-03", c: 11, fx: 1.1 }], "2026-12-02");
  assert.deepEqual(r.map((x) => Math.round(x.v * 1000) / 1000), [0, 0.1]);
});

test("Schweizer Zahlenformat mit Vorzeichen", () => {
  assert.equal(pct(0.0345), "+3.5 %");
  assert.equal(pct(-0.2), "−20.0 %");
  assert.equal(pct(0), "±0.0 %");
  assert.match(chf(12885.7), /^12['’]886 CHF$/);
  assert.equal(chfDiff(-100), "−100 CHF");
  assert.equal(anteil(null), "–");
});
