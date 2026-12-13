// Einheitstests für die Depotseite 3.4: Zeiträume mit Ein- und Auszahlungen, letzter Tag, Tagesveränderung je Position.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bereich, letzterTag, tagPosition, beweger, zeitraumAb, aufteilung, gvVon, gvSumme } from "../../app/depotrechnen.js";

// Drei Tage: +10 %, dann eine Einzahlung von 100 bei 0 % Rendite. Die Welt macht +5 % und hat dieselbe Einzahlung.
const v = {
  depot: [{ datum: "2026-12-01", index: 100, wert: 1000 }, { datum: "2026-12-02", index: 110, wert: 1100 }, { datum: "2026-12-03", index: 110, wert: 1200 }],
  welt: [{ datum: "2026-12-01", wert: 1000 }, { datum: "2026-12-02", wert: 1050 }, { datum: "2026-12-03", wert: 1150 }],
  kern: [{ datum: "2026-12-01", wert: 1000 }, { datum: "2026-12-02", wert: 1000 }, { datum: "2026-12-03", wert: 1100 }],
  rendite: { depot: 0.1, welt: null, kern: null }, differenz_chf: { welt: 50, kern: 100 }, seit: "2026-12-01", bis: "2026-12-03",
};

test("Zeitraum: Einzahlungen zählen weder beim Depot noch bei der Welt als Rendite", () => {
  const b = bereich(v, "MAX");
  assert.ok(Math.abs(b.rendite.depot - 0.1) < 1e-12);
  assert.ok(Math.abs(b.rendite.welt - 0.05) < 1e-12);
  assert.ok(Math.abs(b.rendite.kern - 0) < 1e-12);
  assert.equal(b.gewinnChf, 100);
  assert.equal(b.vorsprungChf, 50);   // (1200 − 1000) − (1150 − 1000)
});

test("Ausgangswert ist der letzte Schluss an oder vor dem Start des Zeitraums", () => {
  assert.equal(zeitraumAb("1W", "2026-12-08", "2026-09-01"), "2026-12-01");
  assert.equal(zeitraumAb("YTD", "2026-12-08", "2026-09-01"), "2026-09-01");
  assert.equal(zeitraumAb("YTD", "2027-02-08", "2026-09-01"), "2026-12-31");
  assert.equal(zeitraumAb("1M", "2026-12-08", "2026-12-01"), "2026-12-01");
});

test("Letzter Tag: Veränderung ohne Einzahlung", () => {
  assert.deepEqual(letzterTag(v), { datum: "2026-12-03", chf: 0, pct: 0 });
});

test("Tagesveränderung je Position mit Wechselkurs, CFD auf dem Engagement", () => {
  const z = [{ symbol: "X", datum: "2026-12-07", schluss: 100 }, { symbol: "X", datum: "2026-12-08", schluss: 102 }, { symbol: "X", datum: "2026-12-09", schluss: 150 }];
  const fx = [{ symbol: "USDCHF=X", datum: "2026-12-07", schluss: 0.8 }, { symbol: "USDCHF=X", datum: "2026-12-08", schluss: 0.8 }];
  const aktie = { art: "Aktie", wert_chf: 1020, engagement_chf: 1020 };
  const t = tagPosition(aktie, z, fx, "2026-12-08");   // der Kurs vom 9. Dez. liegt nach dem Saxo-Stand
  assert.equal(t.datum, "2026-12-08");
  assert.ok(Math.abs(t.pct - 0.02) < 1e-12);
  assert.equal(t.chf, 20);
  const cfd = { art: "CFD", wert_chf: -40, engagement_chf: 510 };
  assert.equal(tagPosition(cfd, z, null, "2026-12-08").chf, 10);
});

test("Beweger: je zwei Gewinner und Verlierer nach Franken", () => {
  const t = (chf) => ({ tag: { datum: "d", pct: chf / 100, chf } });
  const b = beweger([t(5), t(-3), t(40), t(0.2), t(-30), t(12), t(-1)]);
  assert.deepEqual(b.hoch.map((x) => x.tag.chf), [40, 12]);
  assert.deepEqual(b.tief.map((x) => x.tag.chf), [-30, -3]);
});

test("Aufteilung: fünf Farben, Rest als «Weitere», Cash zuletzt, Short nicht im Band", () => {
  const teile = ["A", "B", "C", "D", "E", "F", "G", "H"].map((name, i) => ({ name, gewicht: 0.2 - i * 0.02 }));
  const { liste, rest } = aufteilung([...teile, { name: "Short", gewicht: -0.05 }, { name: "Leer", gewicht: null }], 0.1);
  assert.deepEqual(liste.map((t) => t.k), ["k0", "k1", "k2", "k3", "k4", "kw", "kc"]);
  assert.deepEqual(rest.map((t) => t.name), ["F", "G", "H"]);
  assert.ok(Math.abs(liste[5].g - (0.1 + 0.08 + 0.06)) < 1e-9 && liste[5].weitere === true);
  // sechs Teile: der sechste steht mit Namen da, ohne «Weitere»; ohne Cash keine Cash-Zeile
  const sechs = aufteilung(teile.slice(0, 6), 0);
  assert.equal(sechs.liste.length, 6);
  assert.equal(sechs.rest.length, 0);
  assert.deepEqual([sechs.liste[5].name, sechs.liste[5].k], ["F", "kw"]);
});

test("G/V: Zerlegung des Werks gilt, sonst Saxos Zahl mit Prozent aus Franken (nie Saxos Prozentfeld)", () => {
  const ohne = { art: "Aktie", gv_chf: -30, einstand_chf: 120, gv_pct: -0.25 };
  assert.deepEqual(gvVon(ohne), { chf: -30, pct: -0.25, zerlegt: false });
  const mit = { art: "Aktie", gv_chf: -124.23, einstand_chf: 1281.08, gv_pct: -0.097,
    zerlegung: { art: "kasse", kurs_chf: -123.85, waehrung_chf: 87.9, kosten_chf: 6.43, total_chf: -42.38, investiert_chf: 1199.23, pct: -0.03534, vollstaendig: true } };
  assert.deepEqual(gvVon(mit), { chf: -42.38, pct: -0.03534, zerlegt: true });
  const cfd = { art: "CFD", gv_chf: 395.21, einstand_chf: 0, zerlegung: { art: "cfd", kurs_chf: 395.21, waehrung_chf: null, kosten_chf: 15, total_chf: 380.21, investiert_chf: null, pct: null, vollstaendig: true } };
  const s = gvSumme([mit, cfd]);
  assert.ok(Math.abs(s.total - (380.21 - 42.38)) < 1e-9);
  assert.ok(Math.abs(s.kurs - (395.21 - 123.85)) < 1e-9 && Math.abs(s.waehrung - 87.9) < 1e-9 && Math.abs(s.kosten - 21.43) < 1e-9);
  assert.equal(s.cfd.n, 1);
  assert.ok(Math.abs(s.kasse.pct - (-42.38 / 1199.23)) < 1e-9 && s.zerlegt);
  assert.equal(gvSumme([mit, ohne]).zerlegt, false);
});
