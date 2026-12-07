/* Tests der reinen Logik des Modul-Rahmens (erfundene Daten).  Aufruf:  node --test app/module/tests/rahmen.test.js */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const L = require("../rahmen.js");

test("Registry-Eintrag: gültig, gekürzt, Skriptname folgt dem Modulnamen", () => {
  const e = L.eintragPruefen({ name: "risiko", titel: " Risiko ", kurz: "x", version: "0.1.0", reihenfolge: 30, skript: "https://boese.invalid/x.js", stil: true,
    dateien: ["risiko_stand.json", "../geheim.json", 7], alarme: "risiko_alarme.json", unteransichten: [{ id: "stress", titel: "Stresstest" }, { id: "Böse", titel: "x" }], fremd: 1 }, "risiko");
  assert.equal(e.skript, "risiko.js");
  assert.equal(e.stil, "risiko.css");
  assert.deepEqual(e.dateien, ["risiko_stand.json"]);
  assert.equal(e.titel, "Risiko");
  assert.equal(e.fremd, undefined);
  assert.deepEqual(L.ansichtenVon(e), ["m-risiko", "m-risiko-stress"]);
});
test("Registry-Eintrag: abgelehnt bei falschem Namen, fehlendem Titel oder Unsinn", () => {
  assert.equal(L.eintragPruefen({ name: "risiko", titel: "R" }, "labor"), null);
  assert.equal(L.eintragPruefen({ name: "Risiko", titel: "R" }), null);
  assert.equal(L.eintragPruefen({ name: "risiko" }), null);
  assert.equal(L.eintragPruefen(null), null);
  assert.equal(L.eintragPruefen("<script>"), null);
});
test("registry.json und alle <name>.registry.json im Repo sind gültig", () => {
  const ordner = path.join(__dirname, "..");
  const reg = JSON.parse(fs.readFileSync(path.join(ordner, "registry.json"), "utf8"));
  assert.ok(Array.isArray(reg.module) && reg.module.every((n) => L.NAME.test(n)));
  for (const f of fs.readdirSync(ordner).filter((x) => x.endsWith(".registry.json"))) {
    const name = f.replace(".registry.json", "");
    const e = L.eintragPruefen(JSON.parse(fs.readFileSync(path.join(ordner, f), "utf8")), name);
    assert.ok(e, f + " ist kein gültiger Registry-Eintrag");
    assert.ok(reg.module.includes(name), name + " fehlt in registry.json → module");
    if (e.skript) assert.ok(fs.existsSync(path.join(ordner, e.skript)), e.skript + " fehlt");
    if (e.stil) assert.ok(fs.existsSync(path.join(ordner, e.stil)), e.stil + " fehlt");
  }
});
test("Alarme sammeln: gültige, ohne Dubletten, neueste zuerst", () => {
  const a = (id, zeit, stufe = "warn") => ({ id, zeit, stufe, modul: id.split(":")[0], titel: "T" });
  const liste = L.alarmeSammeln({
    "kern_inbox.json": { alarme: [a("kern:bewegung:AAA:2026-03-10", "2026-03-10T18:00:00+00:00"), a("kern:vix:2026-W11", "2026-03-11T18:00:00+00:00"), { id: "kaputt" }] },
    "risiko_alarme.json": { alarme: [a("risiko:klumpen:tech", "2026-03-11T09:00:00+00:00", "krit"), a("kern:vix:2026-W11", "2026-03-12T00:00:00+00:00"), a("x:y", "2026-03-11T09:00:00+00:00", "laut")] },
    "leer.json": null, "falsch.json": { alarme: "nein" },
  });
  assert.deepEqual(liste.map((x) => x.id), ["kern:vix:2026-W11", "risiko:klumpen:tech", "kern:bewegung:AAA:2026-03-10"]);
});
test("Gelesen und erledigt: zählen, kürzen, fremde Eingaben", () => {
  const al = ["krit", "warn", "info", "info"].map((s, i) => ({ id: "kern:r:" + i, zeit: "2026-03-1" + i, stufe: s, modul: "kern", titel: "T" }));
  const z = L.zustandLesen({ gelesen: { "kern:r:1": "2026-03-11T10:00:00Z", "<böse>": "x", "kern:r:9": "alt" }, erledigt: { "kern:r:2": "2026-03-11" }, fremd: 1 });
  assert.deepEqual(L.zaehlen(al, z), { gesamt: 2, krit: 1, warn: 0, info: 1 });
  assert.equal(L.offen(al, z).length, 3);
  const k = L.zustandKuerzen(z, al);
  assert.deepEqual(Object.keys(k.gelesen), ["kern:r:1"]);
  assert.equal(k.typ, "modul-inbox");
  assert.deepEqual(L.zaehlen(al, L.zustandLesen(null)), { gesamt: 4, krit: 1, warn: 1, info: 2 });
});
test("Formate in Schweizer Schreibweise", () => {
  assert.equal(L.fmt.pct(0.0523), "+5.2 %");
  assert.equal(L.fmt.pct(-0.07, 0), "−7 %");
  assert.equal(L.fmt.pct(null), "–");
  assert.equal(L.fmt.zahl(1234567.8), "1’234’568");
  assert.equal(L.fmt.zahl(0.91234), "0.9123");
  assert.equal(L.fmt.zahl(-45.678), "−45.68");
  assert.equal(L.fmt.datum("2026-03-09T10:00:00Z"), "09.03.");
  assert.equal(L.fmt.alter("2026-03-11T10:00:00Z", Date.parse("2026-03-11T10:30:00Z")), "vor 30 Min.");
  assert.equal(L.fmt.alter("2026-03-08T10:00:00Z", Date.parse("2026-03-11T10:30:00Z")), "vor 3 Tagen");
  assert.equal(L.fmt.alter("unsinn"), "–");
  assert.equal(L.tageBis("2026-03-13", new Date(2026, 2, 11, 23, 0)), 2);
});
test("Ausgabe wird maskiert, Adressen nur http(s)", () => {
  assert.equal(L.esc('<img src=x onerror="a">'), "&lt;img src=x onerror=&quot;a&quot;&gt;");
  assert.equal(L.sichereAdresse("javascript:alert(1)"), null);
  assert.equal(L.sichereAdresse('https://x.invalid/"><script>'), null);
  assert.equal(L.sichereAdresse("https://beispiel.invalid/a?b=1"), "https://beispiel.invalid/a?b=1");
});
test("Registry-Eintrag: Feld «id» statt «name», eigene Ansicht und eigener Reiter", () => {
  const e = L.eintragPruefen({ id: "thesen", titel: "Thesen", ansicht: "thesen", stil: true, unteransichten: [{ id: "x", titel: "X" }] }, "thesen");
  assert.equal(e.name, "thesen");
  assert.equal(e.ansicht, "thesen");
  assert.deepEqual(L.ansichtenVon(e), ["thesen"]);
  assert.equal(L.zielVon(e), "thesen");
  assert.deepEqual(e.unteransichten, []);
  const r = L.eintragPruefen({ name: "radar-pro", titel: "Radar Pro", tab: { titel: "Radar", nach: "signale" } }, "radar-pro");
  assert.deepEqual(r.tab, { titel: "Radar", nach: "signale" });
  assert.equal(L.zielVon(r), "m-radar-pro");
  assert.equal(L.eintragPruefen({ name: "x1", titel: "X", ansicht: "m-boese" }).ansicht, null);
  assert.equal(L.eintragPruefen({ name: "x1", titel: "X", tab: { titel: "", nach: "a" } }).tab, null);
  assert.equal(L.eintragPruefen({ name: "x1", titel: "X", tab: { titel: "T", nach: "<b>" } }).tab.nach, null);
});
