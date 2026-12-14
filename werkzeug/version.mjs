// Setzt die Version der App-Hülle aus dem Inhalt: Prüfsumme über app/, styles/, vendor/, fonts/ und das Manifest.
// Ändert sich ein Byte, bekommt sw.js eine neue Version, der Browser lädt den Service Worker neu und verwirft den alten
// Speicher. Vorher stand die Version von Hand in sw.js und index.html; blieb sie stehen, sah das Handy alten Code.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function dateien(ordner) {
  return readdirSync(ordner).sort().flatMap((n) => {
    const p = join(ordner, n);
    return statSync(p).isDirectory() ? dateien(p) : [p];
  });
}
const h = createHash("sha256");
for (const p of [...["app", "styles", "vendor", "fonts"].flatMap(dateien), "manifest.webmanifest"]) {
  h.update(p.replaceAll("\\", "/")).update("\0").update(readFileSync(p)).update("\0");
}
const v = h.digest("hex").slice(0, 10);

const ersetzen = (datei, regeln) => {
  let t = readFileSync(datei, "utf8");
  for (const [muster, neu] of regeln) {
    if (!muster.test(t)) throw new Error(`${datei}: ${muster} nicht gefunden`);
    t = t.replace(muster, neu);
  }
  writeFileSync(datei, t);
};
ersetzen("sw.js", [[/const VERSION = "[^"]*";/, `const VERSION = "trendwerk-${v}";`], [/\?v=[\w.]+/g, `?v=${v}`]]);
ersetzen("index.html", [[/\?v=[\w.]+/g, `?v=${v}`]]);
console.log(`Hülle ${v}`);
