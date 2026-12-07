// UI-Test ohne Browser: html() ist eine reine Funktion. Daten = Ergebnis des Probelaufs mit erfundenen Testdaten.
const test = require("node:test");
const assert = require("node:assert");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const hier = __dirname;
const modul = require(path.join(hier, "..", "..", "..", "app", "module", "radar-pro.js"));
const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "rp-"));
for (const f of fs.readdirSync(path.join(hier, "erfunden")).filter((n) => n.startsWith("erfunden_") && n.endsWith(".json"))) fs.copyFileSync(path.join(hier, "erfunden", f), path.join(ordner, f.slice("erfunden_".length)));
execFileSync("python3", [path.join(hier, "..", "lauf.py"), "--ordner", ordner, "--heute", "2026-12-07"]);
const daten = JSON.parse(fs.readFileSync(path.join(ordner, "radar_pro.json"), "utf8"));

test("alle vier Ansichten sind da", () => {
  const h = modul.html(daten, {});
  for (const t of ["Depot-Plätze", "Kandidaten", "Trend-Landkarte", "Rangliste", "So rechnet Radar Pro"]) assert.ok(h.includes(`${t}`), t);
  assert.ok(h.includes("Chipwerk Alpha") && h.includes("würde ersetzt durch Chipwerk Alpha"));
  assert.ok(h.includes("Erwartung in drei Szenarien") && h.includes("Prognosemarkt (skaliert)"));
  assert.ok(h.includes("gesperrt bis 13.04.2027") && h.includes("rp-frei"));
  assert.ok(!/undefined|NaN|\[object/.test(h), "keine Platzhalterreste");
});

test("Filter: Trend, nur wählbare, Suche", () => {
  assert.strictEqual(modul.gefiltert(daten, { trend: "", nur: false, ohneDepot: false, suche: "" }).length, daten.rangliste.length);
  const ki = modul.gefiltert(daten, { trend: "ki-halbleiter", nur: true, ohneDepot: false, suche: "" });
  assert.deepStrictEqual(ki.map((z) => z.sym), ["CHIPA.X", "TRIA.X"]);
  assert.deepStrictEqual(modul.gefiltert(daten, { trend: "", nur: false, ohneDepot: true, suche: "kabel" }).length, 0);
  assert.ok(modul.html(daten, { trend: "strom-und-netze" }).includes('value="strom-und-netze" selected'));
});

test("aufgeklappter Trend zeigt Kette, Treiber und Belege mit Quelle und Datum", () => {
  const h = modul.html(daten, { offen: { "strom-und-netze": true } });
  assert.ok(h.includes("Wer in der Kette verdient") && h.includes("Netzausrüster") && h.includes("03.12.2026"));
  assert.ok(h.includes('href="https://example.org/b"') && h.includes('rel="noopener noreferrer"'));
});

test("Inhalte aus der Datenbank werden nie als HTML ausgeführt", () => {
  const boese = JSON.parse(JSON.stringify(daten));
  boese.kandidaten[0].name = '<img src=x onerror="alert(1)">';
  boese.trends[0].belege = [{ text: "<script>x</script>", quelle: "q", url: "javascript:alert(1)", datum: "2026-12-01" }];
  const h = modul.html(boese, { offen: { [boese.trends[0].id]: true } });
  assert.ok(!h.includes("<img src=x") && !h.includes("<script>x") && !h.includes("javascript:alert"));
});

test("leerer Zustand und keine Kandidaten", () => {
  assert.ok(modul.html(null).includes("noch nicht gerechnet"));
  assert.ok(modul.html({ ...daten, kandidaten: [] }, {}).includes("Das ist ein Ergebnis, kein Fehler"));
});
