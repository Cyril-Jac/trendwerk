// Welche Depotpositionen eine Ausgabe erwähnt: Suche nach dem Kurznamen, bekannten zweiten Namen und dem Börsenkürzel
// (nur Aktien, Kürzel nur in Grossbuchstaben). Läuft nur in der App; die Redaktion erfährt nichts über das Depot.
import { kurzName } from "./format.js";
import { kapitelVon } from "./kapitel.js";
import type { Ausgabe, Position } from "./typen.js";

// Zweite Namen, unter denen Zeitungen Firmen nennen
const AUCH: Record<string, string[]> = {
  Alphabet: ["Google", "YouTube", "Waymo"], NVIDIA: ["Nvidia"], "Novo Nordisk": ["Novo"], "AST SpaceMobile": ["AST"],
  "Neo Performance Materials": ["Neo Performance"], Meta: ["Facebook", "Instagram"], "Siemens Energy": ["Siemens Gamesa"],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function trifft(p: Position, text: string): boolean {
  const k = kurzName(p.name);
  if (/ETF|ETC|Fonds|Fund/i.test(p.name) || p.art === "ETF") return false;
  const namen = [k, ...(AUCH[k] || [])].filter((x) => x.length >= 3);
  if (namen.some((n) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(n)}(?![\\p{L}\\p{N}])`, "iu").test(text))) return true;
  const kuerzel = (p.yahoo || p.saxo || "").split(/[.:]/)[0];
  return /^[A-Z]{3,5}$/.test(kuerzel) && new RegExp(`(^|[^\\p{L}\\p{N}])${kuerzel}(?![\\p{L}\\p{N}])`, "u").test(text);
}

export interface Erwaehnung { p: Position; kapitel: number; titel: string }

/** Positionen, die in einer Ausgabe vorkommen, mit dem ersten Kapitel (1-basiert), in Reihenfolge des Wertes. */
export function erwaehnungen(a: Ausgabe, ps: Position[], neueCalls = 0): Erwaehnung[] {
  const k = kapitelVon(a, neueCalls);
  const kopf = [a.titel, a.lead || ""].join(" ");
  const aus: Erwaehnung[] = [];
  for (const p of ps.slice().sort((x, y) => y.wert_chf - x.wert_chf)) {
    const i = k.findIndex((x) => trifft(p, `${x.titel} ${x.text}`));
    if (i >= 0) aus.push({ p, kapitel: i + 1, titel: k[i].titel });
    else if (trifft(p, kopf)) aus.push({ p, kapitel: 1, titel: k[0]?.titel || "" });
  }
  return aus;
}
