/* Tests der Oberfläche «labor» ohne Browser. Daten = Demo-Lauf des Moduls mit erfundenen Kursen und Trades.
   Aufruf aus dem Stamm des Repos:  node --test app/module/tests/labor.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const L = require("../labor.js");

const stamm = path.join(__dirname, "..", "..", "..");
const aus = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lb-")), "labor.json");
execFileSync("python3", ["-m", "module.labor.lauf", "--demo", "--laeufe", "40", "--aus", aus], { cwd: stamm, env: { ...process.env, PYTHONUTF8: "1" } });
const demo = JSON.parse(fs.readFileSync(aus, "utf8"));

test("Überblick verlinkt alle fünf Teile", () => {
  const h = L.html(demo, null, "");
  for (const u of ["rueckrechnung", "wertung", "coach", "regeln", "journal"]) assert.ok(h.includes(`data-geh="m-labor-${u}"`), u);
  assert.ok(h.includes("Beispieldaten"));
});
test("jede Unteransicht zeigt ihren Inhalt", () => {
  assert.ok(L.html(demo, "rueckrechnung").includes("Zufallsdepots"));
  assert.ok(L.html(demo, "wertung").includes("6 Monate"));
  assert.ok(L.html(demo, "coach").includes("Regel:"));
  assert.ok(L.html(demo, "regeln").includes("Mindesthaltedauer"));
  assert.ok(L.html(demo, "journal").includes("Erwartet"));
});
test("Kurve der Rückrechnung ist gültiges SVG", () => {
  const s = L.kurve(demo.backtest.kern.kurven);
  assert.ok(s.startsWith("<svg") && !s.includes("NaN"));
});
test("ohne Daten ein Hinweis, Texte werden maskiert", () => {
  assert.ok(L.html(null).includes("noch nicht gerechnet"));
  const d = JSON.parse(JSON.stringify(demo));
  d.coach.muster[0].titel = "<script>x</script>";
  assert.ok(!L.html(d, "coach").includes("<script>x"));
});
test("Alarme des Labors passen ins Format der Inbox", () => {
  const R = require("../rahmen.js");
  const al = R.alarmeSammeln({ "labor.json": demo });
  assert.ok(al.length > 0 && al.every((a) => a.modul === "labor"));
});
