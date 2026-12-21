import assert from "node:assert/strict";
import { test } from "node:test";
globalThis.location = { hostname: "x", search: "" };
const { trennen } = await import("../../app/daten.js");

test("ersetzte Ausgaben fallen aus der Liste, bleiben aber lesbar", () => {
  const a = [{ id: "neu" }, { id: "alt" }, { id: "aelter" }];
  const r = trennen(a, [{ ausgabe_id: "alt", ersetzt_durch: "neu" }, { ausgabe_id: "aelter", ersetzt_durch: null }]);
  assert.deepEqual(r.ausgaben.map((x) => x.id), ["neu", "aelter"]);
  assert.deepEqual(r.ersetzte, [{ id: "alt", ersetzt_durch: "neu" }]);
});

test("fehlt die neue Ausgabe, bleibt die alte in der Liste", () => {
  assert.equal(trennen([{ id: "alt" }], [{ ausgabe_id: "alt", ersetzt_durch: "neu" }]).ausgaben.length, 1);
});
