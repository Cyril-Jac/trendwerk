// Börsenuhr: Zürich, Frankfurt und New York – offen oder wann sie öffnen, in Schweizer Zeit, jede halbe Minute neu.
// Feiertage nach Regeln statt Listen (Ostern nach Gauss/Meeus, US-Feiertage mit Ersatztagen), damit nichts veraltet.
// Halbe Handelstage (z. B. 24. Dez. in New York) zählen als ganze.
import { useEffect, useState } from "preact/hooks";
import { jetzt } from "./format.js";

type Art = "ch" | "de" | "us";
const BOERSEN: { name: string; tz: string; auf: number; zu: number; art: Art }[] = [
  { name: "Zürich", tz: "Europe/Zurich", auf: 9 * 60, zu: 17 * 60 + 30, art: "ch" },
  { name: "Frankfurt", tz: "Europe/Berlin", auf: 9 * 60, zu: 17 * 60 + 30, art: "de" },
  { name: "New York", tz: "America/New_York", auf: 9 * 60 + 30, zu: 16 * 60, art: "us" },
];
const WT = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

function ostern(j: number): number {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), ta = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(j, mo - 1, ta);
}

/** Lokales Datum (Jahr, Monat 1–12, Tag, Wochentag) und Minuten seit Mitternacht in einer Zeitzone. */
function lokal(t: number, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
    .formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const j = +p.year, m = +p.month, d = +p.day;
  return { j, m, d, wt: new Date(Date.UTC(j, m - 1, d)).getUTCDay(), min: +p.hour * 60 + +p.minute };
}

function frei(art: Art, j: number, m: number, d: number, wt: number): boolean {
  if (wt === 0 || wt === 6) return true;
  const o = (Date.UTC(j, m - 1, d) - ostern(j)) / 864e5;
  const md = m * 100 + d;
  if (art === "ch") return [-2, 1, 39, 50].includes(o) || [101, 102, 501, 801, 1224, 1225, 1226, 1231].includes(md);
  if (art === "de") return [-2, 1].includes(o) || [101, 501, 1224, 1225, 1226, 1231].includes(md);
  // New York: fester Feiertag am Wochenende → Freitag davor bzw. Montag danach (Neujahr nie am Vortag)
  const fest = (fm: number, fd: number, vortag = true) => md === fm * 100 + fd || (wt === 1 && md === fm * 100 + fd + 1) || (vortag && wt === 5 && md === fm * 100 + fd - 1);
  return o === -2 || fest(1, 1, false) || fest(6, 19) || fest(7, 4) || fest(12, 25)
    || (wt === 1 && (m === 1 || m === 2) && d >= 15 && d <= 21) || (wt === 1 && m === 5 && d >= 25) || (wt === 1 && m === 9 && d <= 7) || (wt === 4 && m === 11 && d >= 22 && d <= 28);
}

export function boersenStand(t = jetzt().getTime()) {
  const zh = (u: number) => new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" }).format(new Date(u));
  const heute = lokal(t, "Europe/Zurich");
  return BOERSEN.map((b) => {
    const l = lokal(t, b.tz);
    if (!frei(b.art, l.j, l.m, l.d, l.wt) && l.min >= b.auf && l.min < b.zu) return { name: b.name, offen: true, text: `offen bis ${zh(t + (b.zu - l.min) * 6e4)}` };
    // nächste Eröffnung: Tag für Tag vorwärts (höchstens zehn Tage)
    for (let i = 0; i < 10; i++) {
      const u = t + (b.auf - l.min) * 6e4 + i * 864e5;     // Eröffnungszeit am Tag i (Ortszeit der Börse)
      const k = lokal(u, b.tz);
      const echt = u + (b.auf - k.min) * 6e4;               // Sommerzeit-Wechsel ausgleichen
      if (echt <= t || frei(b.art, k.j, k.m, k.d, k.wt)) continue;
      const z = lokal(echt, "Europe/Zurich");
      const tag = z.j === heute.j && z.m === heute.m && z.d === heute.d ? "" : `${WT[z.wt]} `;
      return { name: b.name, offen: false, text: `öffnet ${tag}${zh(echt)}` };
    }
    return { name: b.name, offen: false, text: "geschlossen" };
  });
}

export function Boersenuhr() {
  const [t, setT] = useState(() => jetzt().getTime());
  useEffect(() => { const i = setInterval(() => setT(jetzt().getTime()), 30_000); return () => clearInterval(i); }, []);
  return (
    <ul class="boersen" aria-label="Börsen jetzt, Zeiten in Schweizer Zeit">
      {boersenStand(t).map((b) => <li key={b.name}><span class={`stand-punkt${b.offen ? "" : " aus"}`} aria-hidden="true" />{b.name} <span class="meta">{b.text}</span></li>)}
    </ul>
  );
}
