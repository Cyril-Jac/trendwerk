/* Tests der Schale 2.0 (reine Logik und Verdrahtung in index.html).  Aufruf:  node --test ui/schale.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("./schale.js");
const WURZEL = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(WURZEL, "index.html"), "utf8");

test("Abschnitte: Titel und Zurück bleiben im Vorspann, ab drei Überschriften gibt es Reiter", () => {
  const k = [{ zurueck: true }, { titel: true, kopf: "Risiko-Labor" }, {}, { titel: true, kopf: "Überblick" }, {}, { kopf: "Stress" }, {}, {}, { titel: true, kopf: "Korrelation" }, {}];
  const e = S.einteilen(k, true);
  assert.deepEqual(e.koepfe, [3, 5, 8]);
  assert.deepEqual(e.seg, [-1, -1, -1, 0, 0, 1, 1, 1, 2, 2]);
});
test("Abschnitte: ohne Titel zählt schon die erste Überschrift; zu wenige Überschriften ergeben keine Reiter", () => {
  const k = [{ titel: true, kopf: "Was ist zu tun" }, {}, { kopf: "Heute wichtig" }, { kopf: "Wer hat bewegt" }];
  assert.deepEqual(S.einteilen(k, false).koepfe, [0, 2, 3]);
  assert.equal(S.einteilen(k, true), null, "mit Titel bleiben nur zwei Abschnitte");
  const vorspann = [{}, { titel: true, kopf: "Was ist zu tun" }, { kopf: "Heute wichtig" }, { kopf: "Wer hat bewegt" }];
  assert.deepEqual(S.einteilen(vorspann, true).seg, [-1, 0, 1, 2], "ein Titel zählt nur ganz oben");
  assert.equal(S.einteilen([], true), null);
});
test("Reiter-Namen sind kurz und lesbar", () => {
  assert.equal(S.kurzName("Würde ich sie heute kaufen?"), "Positionen");
  assert.equal(S.kurzName("Simulation: Topf in 6 Monaten"), "Simulation");
  assert.equal(S.kurzName("Wie frisch sind die Daten"), "Frische");
  assert.equal(S.kurzName("Kennzahlen"), "Kennzahlen");
  for (const t of ["Eine sehr lange Überschrift über die Lage der Dinge", "Szenarien für 12 Monate im Vergleich zum Markt"]) {
    const k = S.kurzName(t);
    assert.ok(k.length > 0 && k.length <= 18, `${t} -> ${k}`);
    assert.ok(!/\d/.test(k), "keine Zahlen ohne Bezug");
  }
});
test("Jedes verwendete Symbol ist im Sprite von index.html definiert", () => {
  const definiert = new Set([...html.matchAll(/<symbol id="i-([a-z-]+)"/g)].map((m) => m[1]));
  const benutzt = new Set([...html.matchAll(/href="#i-([a-z-]+)"/g)].map((m) => m[1]));
  for (const n of Object.values(S.SYMBOL)) benutzt.add(n);
  ["pfeil", "punkt"].forEach((n) => benutzt.add(n));
  for (const n of benutzt) assert.ok(definiert.has(n), `Symbol i-${n} fehlt`);
});
test("Navigation: fünf Reiter unten, Zentrale und Analyst oben, alle Ziele in TABS", () => {
  const unten = html.slice(html.indexOf('<nav aria-label="Ansichten"'), html.indexOf("</nav>"));
  const reiter = [...unten.matchAll(/data-v="([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(reiter, ["heute", "signale", "m-radar-pro", "depot", "mehr"]);
  const oben = html.slice(html.indexOf('<header class="oben"'), html.indexOf("</header>"));
  assert.match(oben, /data-v="zentrale"/);
  assert.match(oben, /data-v="analyst"/);
  assert.match(oben, /id="twm-zahl"/, "Zähler der Zentrale sitzt an der Glocke");
  const tabs = JSON.parse(html.match(/const TABS = (\[[^\]]*\]);/)[1]);
  for (const v of [...reiter, "zentrale", "analyst"]) assert.ok(tabs.includes(v), `${v} fehlt in TABS`);
});
test("Schale ist eingebunden und im Offline-Speicher, Versionen stimmen überein", () => {
  assert.match(html, new RegExp(`ui/schale\\.css\\?v=${S.VERSION.replace(/\./g, "\\.")}`));
  assert.match(html, new RegExp(`ui/schale\\.js\\?v=${S.VERSION.replace(/\./g, "\\.")}`));
  const sw = fs.readFileSync(path.join(WURZEL, "sw.js"), "utf8");
  assert.ok(sw.includes(`ui/schale.css?v=${S.VERSION}`) && sw.includes(`ui/schale.js?v=${S.VERSION}`));
  assert.ok(html.indexOf("ui/schale.js") > html.indexOf("app/module/rahmen.js"), "Schale lädt nach dem Rahmen");
});
