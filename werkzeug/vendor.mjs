// Kopiert die Laufzeit-Bibliotheken und Schriften aus node_modules in den ausgelieferten Baum (vendor/, fonts/).
// GitHub Pages hat keinen Bauschritt: was ausgeliefert wird, liegt im Repo.
import { copyFileSync, mkdirSync } from "node:fs";

const kopien = [
  ["node_modules/preact/dist/preact.module.js", "vendor/preact/preact.module.js"],
  ["node_modules/preact/hooks/dist/hooks.module.js", "vendor/preact/hooks.module.js"],
  ["node_modules/preact/jsx-runtime/dist/jsxRuntime.module.js", "vendor/preact/jsxRuntime.module.js"],
  ["node_modules/preact/LICENSE", "vendor/preact/LICENSE"],
  ["node_modules/@fontsource-variable/newsreader/files/newsreader-latin-opsz-normal.woff2", "fonts/newsreader-opsz.woff2"],
  ["node_modules/@fontsource-variable/newsreader/files/newsreader-latin-opsz-italic.woff2", "fonts/newsreader-opsz-italic.woff2"],
  ["node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2", "fonts/plex-sans-400.woff2"],
  ["node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2", "fonts/plex-sans-500.woff2"],
  ["node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2", "fonts/plex-sans-600.woff2"],
  ["node_modules/@fontsource/ibm-plex-sans/LICENSE", "fonts/LICENSE-plex.txt"],
  ["node_modules/@fontsource-variable/newsreader/LICENSE", "fonts/LICENSE-newsreader.txt"],
];
for (const [von, nach] of kopien) {
  mkdirSync(nach.split("/").slice(0, -1).join("/"), { recursive: true });
  copyFileSync(von, nach);
}
console.log(`${kopien.length} Dateien nach vendor/ und fonts/ kopiert`);
