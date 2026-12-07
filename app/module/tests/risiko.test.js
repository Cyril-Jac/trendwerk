/* Tests der Oberfläche «risiko» ohne Browser (erfundene Daten aus risiko.demo.json).  Aufruf:  node --test app/module/tests/risiko.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const R = require("../risiko.js");
const demo = require(path.join(__dirname, "..", "risiko.demo.json"));

test("alle Abschnitte erscheinen mit den erfundenen Daten", () => {
  const h = R.html(demo, "<h2>Kopf</h2>");
  for (const t of ["Überblick", "Monte-Carlo", "Stress", "Korrelation", "Faktoren", "Hebel-ETF", "CFD-Ausstieg", "Positionsgrössen", "Beispieldaten"]) assert.ok(h.includes(t), t);
  assert.ok(h.includes("Finanzkrise 2008") && h.includes("Charlie Sensorik"));
  assert.ok(h.startsWith("<h2>Kopf</h2>"));
});
test("ohne Daten ein freundlicher Hinweis statt eines Fehlers", () => {
  assert.ok(R.html(null).includes("noch nicht gerechnet"));
  assert.ok(R.html({}).includes("noch nicht gerechnet"));
});
test("Grafiken: Fächer und Korrelation sind gültiges SVG ohne NaN", () => {
  const f = R.faecher(demo.monte_carlo.faecher), k = R.heatmap(demo.korrelation);
  assert.ok(f.startsWith("<svg") && !f.includes("NaN"));
  assert.ok(k.includes("<svg") && !k.includes("NaN"));
  assert.equal(R.faecher({ tag: [0] }), "");
});
test("Texte aus den Daten werden maskiert", () => {
  const d = JSON.parse(JSON.stringify(demo));
  d.stress[0].name = "<img src=x onerror=alert(1)>";
  assert.ok(!R.html(d).includes("<img src=x"));
});
test("Werte nach Einheit", () => {
  assert.equal(R.wertNach({ einheit: "anteil", wert: 0.2248 }), "22 %");
  assert.equal(R.wertNach({ einheit: "faktor", wert: 2.00568 }), "2.01×");
  assert.equal(R.wertNach({ einheit: "zahl", wert: 4 }), "4");
});
