// Tests der Oberfläche des Moduls «thesen» mit erfundenen Daten: node --test app/module/thesen.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const T = require("./thesen.js");
const roh = JSON.parse(fs.readFileSync(path.join(__dirname, "../../module/thesen/beispiele/app_beispiel.json"), "utf8"));
const M = T.ordnen(roh);
const HEUTE = "2026-03-27";

test("ordnen: Zustand aus dem Prüflauf, dringendste zuerst", () => {
  assert.deepStrictEqual(M.titel.map((t) => [t.sym, t.teil, t.status]), [["BSP.X", "A", "beobachten"], ["MUS.X", "A", "beobachten"], ["KAN.X", "B", "intakt"], ["OHNE.X", "A", "keine_these"]]);
  assert.strictEqual(M.leer, false);
});
test("Übersicht: Depot, Radar, Vergleich, Meldungen", () => {
  const a = T.uebersicht(M, "A", HEUTE, "");
  assert.match(a, /Beispiel Antriebe AG/); assert.match(a, /Keine eigene These: /); assert.doesNotMatch(a, /Kandidat Sensorik/);
  assert.match(a, /class="th-l beobachten"/);
  assert.match(T.uebersicht(M, "B", HEUTE, ""), /Kandidat Sensorik AG/);
  const v = T.uebersicht(M, "vergleich", HEUTE, "");
  assert.match(v, /Schwächste These im Depot/); assert.match(v, /klar stärker/); assert.match(v, /Mindesthaltedauer im Depot läuft bis 2026-08-01/);
  const al = T.uebersicht(M, "alarme", HEUTE, "");
  assert.match(al, /These beobachten/); assert.match(al, /th-alarm warn neu/);
  assert.doesNotMatch(T.uebersicht(M, "alarme", HEUTE, "2099-01-01"), / neu"/);
});
test("Thesenblatt: Gegenüberstellung, Szenarien, Ampel, Zeitstrahl", () => {
  const h = T.blatt(M, "BSP.X", HEUTE);
  for (const teil of ["These gegen Gegenthese", "Gegenthese behält recht: 35 %", "Drei Szenarien für sechs Monate", "Ampel der Bruchkriterien", "Zeitstrahl der Fassungen",
    "Fassung 2", "Fassung 1", "Betriebsstart des Werks auf Mai vorgezogen", "<b>Warum:</b>", "Szenario gut: Wahrscheinlichkeit 30 % → 35 %", "Was zu beobachten ist", "5 Belege mit Quelle und Datum",
    "Wirkung auf die Erwartung", "Herleitung: Gewinn je Aktie"]) assert.ok(h.includes(teil), teil);
  assert.match(h, /th-krit beobachten/); assert.match(h, /Ist 80,5, Schwelle &lt; 78/);
  assert.doesNotMatch(h, /Zielkurs|Stopp|Einstand|Kaufzone/);
});
test("Titel ohne These und Kandidat mit Vergleich", () => {
  const o = T.blatt(M, "OHNE.X", HEUTE);
  assert.match(o, /Befund/); assert.match(o, /keine These/); assert.doesNotMatch(o, /Drei Szenarien/);
  assert.match(T.blatt(M, "KAN.X", HEUTE), /Gegen die schwächste Depot-These/);
  assert.match(T.blatt(M, "GIBT.NICHT", HEUTE), /noch keine These/);
});
test("leerer Bestand (leere thesen_b.json) und Schutz vor HTML in Daten", () => {
  const leer = T.ordnen({ "thesen.json": null, "thesen_b.json": "", "thesen_stand.json": null });
  assert.strictEqual(leer.leer, true); assert.match(T.uebersicht(leer, "A", HEUTE, ""), /Noch keine Thesen/);
  assert.match(T.teaser(leer), /Eigene Thesen der KI/); assert.match(T.teaser(M), /4 Thesen, 2 beobachten/);
  const b = JSON.parse(JSON.stringify(roh)); b["thesen.json"].thesen["BSP.X"].aktuell.these = '<img src=x onerror="alert(1)">';
  assert.doesNotMatch(T.blatt(T.ordnen(b), "BSP.X", HEUTE), /<img/);
});
test("neue Fassung, die der Prüfer noch nicht kennt, gilt als ungeprüft", () => {
  const b = JSON.parse(JSON.stringify(roh)); b["thesen.json"].thesen["BSP.X"].aktuell.fassung = 3;
  assert.strictEqual(T.ordnen(b).titel.find((t) => t.sym === "BSP.X").status, "ungeprueft");
});
