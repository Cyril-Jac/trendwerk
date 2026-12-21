// Redaktion: was die Zeitung empfohlen hat und wie es ausging. Offene Calls zuerst (mit Prüfpunkten), dann die
// abgeschlossenen mit Grund und dem, was sie seither gebracht hätten; die Bilanz erst, wenn ein Call ausgeführt ist;
// danach die Verzichte (bester Kandidat ohne Kauf, gemessen wie eine Warnung); am Ende alle Ausgaben. Ersetzt die Reiter
// Calls und Duell.
import { useEffect, useState } from "preact/hooks";
import { ausgabeName, duell, offen, useApp } from "../kontext.js";
import { datum, datumLang, jetzt, kurzName, ZUSTAND } from "../format.js";
import { Art, CallZeile, Veraenderung } from "../ui.js";
import { callsGesehen, neueAntworten } from "../lage.js";
import { saetze } from "../kapitel.js";
import { Duell } from "./zeugnis.js";
import { termine } from "./calls.js";
import { gekippt } from "./zeitung.js";
import { kurse as kurseLaden } from "../daten.js";
import type { CallVoll } from "../typen.js";

/** Nie ausgelöst: Bedingung oder Order nicht eingetreten, zurückgezogen. Für diese Calls zählt nur, was sie gebracht hätten. */
export const NIE = new Set(["verfallen", "zurueckgezogen", "nicht_ausgefuehrt"]);

/** Warum der Call endete, in einem Satz (aus der letzten Haltung, ohne Belegziffern). */
export function grund(c: CallVoll): { text: string; ausgabe: string | null } | null {
  const h = c.ereignisse.filter((e) => e.art === "haltung").pop();
  const t = String(h?.daten?.begruendung || "").replace(/\s*\[[^\]]*\]/g, "").trim();
  return t ? { text: saetze(t)[0], ausgabe: h?.ausgabe_id || null } : null;
}

/** Was ein Kauf zur ersten Eröffnung nach der Veröffentlichung bis zum letzten Schluss gebracht hätte, Titel und Welt je
 *  in ihrer Währung (wie das Werk misst: ab der nächsten Eröffnung). Für nie ausgelöste Calls: zählt nicht. */
export function SeitCall({ c, etikett }: { c: CallVoll; etikett?: string }) {
  const [w, setW] = useState<{ titel: number | null; welt: number | null; ab: string; bis: string } | null>(null);
  useEffect(() => {
    const ab = c.veroeffentlicht_at.slice(0, 10);
    kurseLaden([c.symbol, c.benchmark_welt], ab).then((k) => {
      const r = (s: string) => {
        const z = (k[s] || []).filter((x) => x.datum >= ab);
        const o = z[0]?.eroeffnung || z[0]?.schluss, e = z[z.length - 1];
        return z.length && o ? { pct: e.schluss / o - 1, ab: z[0].datum, bis: e.datum } : null;
      };
      const t = r(c.symbol), x = r(c.benchmark_welt);
      setW(t ? { titel: t.pct, welt: x?.pct ?? null, ab: t.ab, bis: t.bis } : null);
    }).catch(() => setW(null));
  }, [c.id]);
  if (!w) return null;
  return <span class="seit-call">{etikett || "Seit dem Call"}: {kurzName(c.name)} <Veraenderung x={w.titel} />{w.welt != null && <>, Welt <Veraenderung x={w.welt} /></>}
    <span class="meta"> {w.ab === w.bis ? `am ${datum(w.bis, false)}` : `${datum(w.ab, false)} bis ${datum(w.bis, false)}`}, ab Eröffnung</span></span>;
}

/** Verzichte (Chat 17.12.2026): Ein «nein» zum besten Kandidaten ist auch eine Prognose. Das Werk misst sie wie eine
 *  Warnung (ab der nächsten Eröffnung, drei Monate, gegen die Welt); positiv heisst, der Verzicht war richtig. */
function Verzichte() {
  const { daten } = useApp();
  const st = daten.verzicht_stand || {};
  const liste = [...daten.ausgaben, ...(daten.ersetzte || [])].filter((a) => a.diesmal_nichts && a.bester_kandidat && !a.bester_kandidat.kaufen && st[`V-${a.id}`]);
  if (!liste.length) return null;
  const z = daten.stand.zeugnis_verzichte as { text?: string } | undefined;
  return (
    <section class="abstand-gross" aria-labelledby="verzichte-titel">
      <h2 id="verzichte-titel" class="abschnitt-titel">Verzichte</h2>
      <p class="meta">Sagt die Redaktion «diesmal nichts», wird ihr bester Kandidat trotzdem gemessen: ab der nächsten Eröffnung drei Monate
        gegen die Welt. Läuft er der Welt davon, war der Verzicht zu vorsichtig. Zählt nicht in die Bilanz der Calls.</p>
      {z?.text && <p class="lese klein">{z.text}</p>}
      <ul class="call-zu-liste">
        {liste.map((a) => {
          const s = st[`V-${a.id}`], e = s.ergebnis, bk = a.bester_kandidat!;
          return (
            <li key={a.id}><a href={daten.ausgaben[0].id === a.id ? "#/" : `#/ausgabe/${a.id}`}>
              <span class="call-zu-kopf"><b>{bk.name}</b><span class="meta">Verzicht in {ausgabeName(daten, a.id)}{gekippt(a) ? ", Ja nach der Gegenlesung verworfen" : ""}</span></span>
              {s.einstieg && e && e.relativ_welt != null
                ? <span class="seit-call">Seit {datum(s.einstieg.datum, false)}: {kurzName(bk.name)} <Veraenderung x={e.brutto_chf ?? null} /> in Franken,
                    Vorsprung auf die Welt <Veraenderung x={-e.relativ_welt} />
                    <span class="meta"> {e.relativ_welt >= 0 ? "Verzicht bisher richtig" : "bisher zu vorsichtig"}</span></span>
                : <span class="meta">Gemessen wird ab der nächsten Eröffnung.</span>}
            </a></li>
          );
        })}
      </ul>
    </section>
  );
}

export function Redaktion() {
  const { daten } = useApp();
  const neu = neueAntworten(daten.fragen);
  const offene = daten.calls.filter(offen).slice().reverse();
  const zu = daten.calls.filter((c) => !offen(c)).slice().reverse();
  const tl = termine(daten);
  useEffect(() => { callsGesehen(jetzt().toISOString()); }, []);
  const du = duell(daten);
  const ausgefuehrt = daten.calls.filter((c) => c.stand?.einstieg).length;
  const nie = daten.calls.filter((c) => NIE.has(c.stand?.zustand || "")).length;
  const bilanz = ausgefuehrt > 0 || (du?.du.n || 0) > 0;
  return (
    <div class="spalte redaktion">
      <div class="seitentitel"><h1>Redaktion</h1></div>

      <section aria-labelledby="calls-titel">
        <h2 id="calls-titel" class="abschnitt-titel">Calls</h2>
        {offene.length > 0
          ? <ul class="call-liste">{offene.map((c) => <li key={c.id}><CallZeile c={c} neu={neu.has(`call:${c.id}`)} /></li>)}</ul>
          : <p class="meta">Kein Call offen. Die Redaktion kauft nur, wenn es Sinn ergibt; neue Calls stehen in der Zeitung.</p>}
        {tl.length > 0 && <>
          <h3 class="kapital abstand-o">Nächste Prüfpunkte</h3>
          <ul class="zeilen termine">{tl.map((x, i) => <li key={i}><span>{datum(x.d)}</span><a href={`#/call/${x.id}`}>{x.was}</a></li>)}</ul>
        </>}
        {zu.length > 0 && <>
          <h3 class="kapital abstand-gross">Abgeschlossen</h3>
          <ul class="call-zu-liste">
            {zu.map((c) => {
              const g = grund(c), z = c.stand?.zustand || "";
              return (
                <li key={c.id}><a href={`#/call/${c.id}`}>
                  <span class="call-zu-kopf"><b>{c.name}</b><span class="meta"><Art art={c.art} />, {ZUSTAND[z] || z}{g?.ausgabe ? ` in ${ausgabeName(daten, g.ausgabe)}` : ""}</span></span>
                  {g && <span class="call-zu-grund">{g.text}</span>}
                  {NIE.has(z) && <SeitCall c={c} etikett="Hätte seither gebracht" />}
                </a></li>
              );
            })}
          </ul>
        </>}
      </section>

      <Verzichte />

      <section class="abstand-gross" aria-labelledby="bilanz-titel">
        <h2 id="bilanz-titel" class="abschnitt-titel">Bilanz</h2>
        {bilanz ? <Duell eingebettet />
          : <p class="lese klein">Noch keine Bilanz. Bisher {daten.calls.length} {daten.calls.length === 1 ? "Call" : "Calls"}{nie ? `, ${nie === daten.calls.length ? (nie === 1 ? "nie ausgelöst" : "alle nie ausgelöst") : `${nie} nie ausgelöst`}` : ""}.
            Gezählt wird ab dem ersten ausgeführten Call, gegen den Welt-ETF und nach Kosten.</p>}
      </section>

      <section class="abstand-gross" aria-labelledby="ausgaben-titel">
        <h2 id="ausgaben-titel" class="abschnitt-titel">Ausgaben</h2>
        <ul class="liste-schlicht">
          {daten.ausgaben.map((a) => (
            <li key={a.id}><a class="block" href={daten.ausgaben[0].id === a.id ? "#/" : `#/ausgabe/${a.id}`}>
              <div class="meta">{a.art === "ausgabe" ? `Ausgabe Nr. ${a.nummer}` : ausgabeName(daten, a.id)}, {datumLang(a.veroeffentlicht_at)}</div><h3>{a.titel}</h3></a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
