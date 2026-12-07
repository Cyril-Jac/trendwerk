// Calls: alle Prognosen der Redaktion mit Lebenslauf; Einzelansicht mit These, Fahrplan, ehrlicher Ausführung,
// Verlauf gegen Welt und Thema, Horizonten, Vierfeld, Haltungen und Quellen.
import { useEffect, useMemo, useState } from "preact/hooks";
import { offen, useApp } from "../kontext.js";
import { AUSF, ausfuehrungText, datum, GRUND, HALTUNG, kurs, pct, URTEIL, wann, ZUSTAND } from "../format.js";
import { fakten as faktenLaden, kurse as kurseLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Diagramm, type Reihe } from "../diagramm.js";
import { Art, Faktenlage, Hinweis, Kennzahl, Leer, Lebenslauf, Segmente, Ueberzeugung, Veraenderung, Zeichen } from "../ui.js";
import { CallKarte, Quellen } from "./zeitung.js";
import { indexReihe } from "../rechnen.js";
import type { CallVoll, Fakt, Kurszeile } from "../typen.js";

type Filter = "offen" | "abgeschlossen" | "alle";

export function Calls() {
  const { daten } = useApp();
  const [f, setF] = useState<Filter>("offen");
  const liste = daten.calls.slice().reverse().filter((c) => f === "alle" ? true : f === "offen" ? offen(c) : !offen(c));
  const n = { offen: daten.calls.filter(offen).length, abgeschlossen: daten.calls.filter((c) => !offen(c)).length };
  return (
    <div class="spalte">
      <div class="seitentitel"><h1>Calls</h1><span class="meta">{daten.calls.length} insgesamt</span></div>
      <Segmente<Filter> etikett="Calls filtern" wert={f} setzen={setF}
        optionen={[["offen", `Offen (${n.offen})`], ["abgeschlossen", `Erledigt (${n.abgeschlossen})`], ["alle", "Alle"]]} />
      <div style="margin-top:16px">
        {liste.length ? liste.map((c) => <CallKarte key={c.id} c={c} />)
          : <Leer titel={f === "offen" ? "Keine offenen Calls." : "Noch nichts erledigt."}>
            {f === "offen" ? "Die Redaktion kauft nur, wenn es Sinn ergibt. Neue Calls erscheinen in der Zeitung." : "Abgeschlossene, nicht ausgeführte und verfallene Calls erscheinen hier."}
          </Leer>}
      </div>
    </div>
  );
}

export function CallSeite({ id }: { id: string }) {
  const { daten, chat, order } = useApp();
  const c = daten.calls.find((x) => x.id === id);
  const [quelle, setQuelle] = useState<string | null>(null);
  const [faktKarte, setFaktKarte] = useState<Map<string, Fakt>>(new Map());
  const [reihen, setReihen] = useState<Reihe[] | null>(null);
  const belege = useMemo(() => c ? belegliste([c.these, c.scheitern, c.ausstieg.plan, ...c.ereignisse.map((e) => String(e.daten?.begruendung || ""))]) : null, [id]);
  useEffect(() => {
    if (!c) return;
    const ids = [...new Set([...c.fakten, ...(belege?.reihenfolge || []).filter((x) => x.startsWith("F-"))])];
    faktenLaden(ids).then(setFaktKarte).catch(() => {});
    verlaufLaden(c).then(setReihen).catch(() => setReihen([]));
  }, [id]);
  if (!c) return <Leer titel="Diesen Call gibt es nicht."><a href="#/calls">Zu allen Calls</a></Leer>;
  const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung;
  const haltungen = c.ereignisse.filter((x) => x.art === "haltung");
  const alleBelege = [...new Set([...(belege?.reihenfolge || []), ...c.fakten])];
  return (
    <div class="spalte">
      <p><a href="#/calls" class="meta">Alle Calls</a></p>
      <header style="margin-bottom:20px">
        <div class="call-zeile" style="margin:0 0 10px"><Art art={c.art} /><span class="marke">{c.id}</span>{c.probe && <span class="marke probe">Probebetrieb</span>}<span class="marke">{ZUSTAND[s?.zustand || "wartet"]}</span></div>
        <h1>{c.name}</h1>
        <p class="meta" style="margin:6px 0 0">{c.symbol}, veröffentlicht {wann(c.veroeffentlicht_at)} in <a href={`#/ausgabe/${c.ausgabe_id}`}>{c.ausgabe_id}</a></p>
        <div class="call-zeile"><Ueberzeugung w={c.ueberzeugung} /><Faktenlage w={c.faktenlage} /><span class="stufen">Einsatz {c.einsatz}</span></div>
        <Lebenslauf c={c} />
      </header>

      <section class="karte" aria-label="Ergebnis">
        {e ? (
          <div class="kennzahlen">
            <Kennzahl gross wert={<Veraenderung x={e.relativ_welt} />} etikett={c.art === "warnung" ? "Vorsprung der Warnung gegen die Welt" : "gegen die Welt, nach Kosten"} />
            <Kennzahl wert={<Veraenderung x={e.relativ_thema} />} etikett={`gegen das Thema (${c.benchmark_thema})`} />
            <Kennzahl wert={<Veraenderung x={c.art === "warnung" ? e.brutto_chf : e.netto_chf} />} etikett={c.art === "warnung" ? "Instrument in CHF" : "Ergebnis in CHF nach Kosten"} />
            <Kennzahl wert={`${e.tage} Tage`} etikett={e.art === "realisiert" ? `bis ${datum(e.bis)}` : `Stand ${datum(e.bis)}`} />
          </div>
        ) : s?.verpasst ? (
          <Hinweis>Nicht ausgeführt. Ein Kauf zur ersten Eröffnung hätte bis {datum(s.verpasst.bis)} <Veraenderung x={s.verpasst.instrument} /> gebracht, gegen die Welt <Veraenderung x={s.verpasst.relativ_welt} />.</Hinweis>
        ) : <p class="meta" style="margin:0">{s ? `Noch kein Ergebnis: ${ZUSTAND[s.zustand]}.` : "Die erste Bewertung folgt nach dem nächsten Börsenschluss."}</p>}
        <div class="knopfreihe">
          {c.art === "kauf" && offen(c) && <button class="knopf" onClick={() => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: a.typ === "limit" ? a.limit : null })}><Zeichen n="order" />Order vorbereiten</button>}
          <button class="knopf leise" onClick={() => chat({ art: "call", id: c.id, titel: c.name })}><Zeichen n="frage" />Frage zu diesem Call</button>
        </div>
      </section>

      <section class="abschnitt" style="margin-top:28px">
        {reihen === null ? <p class="meta">Kurse werden geladen.</p>
          : <Diagramm titel={s?.einstieg ? `Seit dem Einstieg am ${datum(s.einstieg.datum)}, in CHF` : "Seit der Veröffentlichung, in CHF"} reihen={reihen}
            beschreibung={`${c.name} gegen den Welt-ETF und den Themen-ETF ${c.benchmark_thema}, Veränderung in Prozent, in Franken.`} />}
      </section>

      <section class="abschnitt"><h2>These</h2>{belege && <Text text={c.these} belege={belege} oeffnen={setQuelle} />}</section>

      <section class="abschnitt">
        <h2>Fahrplan</h2>
        <p class="meta" style="margin-top:-6px">Ob ein Punkt eingetreten ist, urteilt der Faktenprüfer, nicht der Autor.</p>
        <ul class="liste-schlicht">
          {(s?.fahrplan?.length ? s.fahrplan : c.fahrplan.map((f, i) => ({ punkt: i, ereignis: f.ereignis, erwartet_bis: f.erwartet_bis, urteil: "offen", begruendung: null }))).map((f) => (
            <li key={f.punkt}>
              <div class="zeile"><strong style="font-weight:500">{f.ereignis}</strong><span class="marke">{URTEIL[f.urteil] || f.urteil}</span></div>
              <div class="meta">erwartet bis {datum(f.erwartet_bis)}{c.fahrplan[f.punkt]?.pruefung ? `; erkennbar an: ${c.fahrplan[f.punkt].pruefung}` : ""}</div>
              {f.begruendung && <p class="meta" style="margin:4px 0 0">{f.begruendung}</p>}
            </li>
          ))}
        </ul>
        {c.outperformance_ab && <p class="meta">Besser als die Welt erwartet ab {datum(c.outperformance_ab)}.</p>}
      </section>

      <section class="abschnitt">
        <h2>Ausführung und Ausstieg</h2>
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <tbody>
            <tr><th>Ausführung</th><td>{AUSF[a.typ]}: {ausfuehrungText(a, c.waehrung)}</td></tr>
            <tr><th>Einstieg</th><td>{s?.einstieg ? `${kurs(s.einstieg.kurs, c.waehrung)} am ${datum(s.einstieg.datum)} (${s.einstieg.art === "grenze" ? "zur Grenze" : "zur Eröffnung"})` : ZUSTAND[s?.zustand || "wartet"]}</td></tr>
            <tr><th>Stopp</th><td>{kurs(s?.stopp ?? c.ausstieg.stopp, c.waehrung)}</td></tr>
            <tr><th>Ziel</th><td>{kurs(s?.ziel ?? c.ausstieg.kursziel, c.waehrung)}</td></tr>
            <tr><th>Horizont</th><td>{datum(s?.horizont_bis || c.horizont_bis)}</td></tr>
            {s?.ausstieg && <tr><th>Ausstieg</th><td>{kurs(s.ausstieg.kurs, c.waehrung)} am {datum(s.ausstieg.datum)}: {GRUND[s.ausstieg.grund] || s.ausstieg.grund}</td></tr>}
            {s?.ausstieg_beschlossen && <tr><th>Ausstieg</th><td>beschlossen, zur nächsten Eröffnung</td></tr>}
            <tr><th>Vergleich</th><td>Welt {c.benchmark_welt}, Thema {c.benchmark_thema}</td></tr>
          </tbody>
        </table></div>
        <div style="margin-top:16px">{belege && <Text text={c.ausstieg.plan} belege={belege} oeffnen={setQuelle} />}</div>
        {(c.ausstieg.signale || []).length > 0 && <><p class="meta" style="margin-bottom:4px">Ausstiegssignale</p><ul class="lese" style="font-size:1rem">{c.ausstieg.signale!.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      </section>

      <section class="abschnitt"><h2>Wie der Call scheitern könnte</h2>{belege && <Text text={c.scheitern} belege={belege} oeffnen={setQuelle} />}</section>

      {s && s.horizonte.length > 0 && (
        <section class="abschnitt">
          <h2>Prognosegüte nach Horizont</h2>
          <p class="meta" style="margin-top:-6px">Kaufen und halten ab Einstieg, vor Kosten, in CHF.</p>
          <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
            <caption class="unsichtbar">Rendite des Titels, der Welt und des Themas je Horizont und Vorsprung gegen die Welt</caption>
            <thead><tr><th>Horizont</th><th class="n">Titel</th><th class="n">Welt</th><th class="n">Thema</th><th class="n">Vorsprung</th></tr></thead>
            <tbody>{s.horizonte.map((h) => <tr key={h.h}><td class="k">{h.h.replace("M", " Mt.")}</td>
              {h.offen ? <td colSpan={4} class="meta">ab {datum(h.bis)}</td> : <>
                <td class="n">{pct(h.instrument)}</td><td class="n">{pct(h.welt)}</td><td class="n">{pct(h.thema)}</td><td class="n"><Veraenderung x={h.relativ_welt} /></td></>}
            </tr>)}</tbody>
          </table></div>
        </section>
      )}

      {s?.vierfeld && (
        <section class="abschnitt">
          <h2>Vierfeld</h2>
          <p class="lese" style="font-size:1rem">Kurs <strong>{s.vierfeld.kurs}</strong>, Begründung <strong>{s.vierfeld.begruendung ?? "ohne Urteil"}</strong>
            {s.vierfeld.feld && ` – ${{ treffer: "Treffer", glueck: "Glück", pech: "Pech", fehler: "Fehler" }[s.vierfeld.feld]}`}.</p>
        </section>
      )}

      {haltungen.length > 0 && (
        <section class="abschnitt">
          <h2>Haltungen der Redaktion</h2>
          <ul class="liste-schlicht">
            {haltungen.slice().reverse().map((h) => (
              <li key={h.id}>
                <div class="zeile"><a href={`#/ausgabe/${h.ausgabe_id}`} class="meta">{h.ausgabe_id}</a><span class="marke">{HALTUNG[String(h.daten.haltung)] || String(h.daten.haltung)}</span></div>
                {belege && <Text text={String(h.daten.begruendung || "")} belege={belege} oeffnen={setQuelle} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {alleBelege.length > 0 && <button class="knopf leise" onClick={() => setQuelle(alleBelege[0])}>Alle {alleBelege.length} Quellen</button>}
      {quelle && <Quellen belege={alleBelege} aktiv={quelle} fakten={faktKarte} zu={() => setQuelle(null)} />}
    </div>
  );
}

async function verlaufLaden(c: CallVoll): Promise<Reihe[]> {
  const ab = c.stand?.einstieg?.datum || c.stand?.hypothese?.datum || c.veroeffentlicht_at.slice(0, 10);
  const fxSym = (w?: string | null) => (!w || w === "CHF" ? null : `${w}CHF=X`);
  const symbole = [c.symbol, c.benchmark_welt, c.benchmark_thema];
  const k = await kurseLaden(symbole, ab);
  const waehrungen = new Set(symbole.map((s) => k[s]?.[0]?.waehrung).filter(Boolean) as string[]);
  const fx = await kurseLaden([...waehrungen].map(fxSym).filter(Boolean) as string[], ab);
  const umrechnen = (z: Kurszeile[]) => {
    const w = z[0]?.waehrung, f = fxSym(w) ? fx[fxSym(w)!] || [] : [];
    let j = 0, letzter = f[0]?.schluss || 1;
    return z.map((x) => { while (j < f.length && f[j].datum <= x.datum) letzter = f[j++].schluss; return { d: x.datum, c: x.schluss, fx: w === "CHF" || !fxSym(w) ? 1 : letzter }; });
  };
  return [
    { name: c.name, punkte: indexReihe(umrechnen(k[c.symbol] || []), ab) },
    { name: `Thema ${c.benchmark_thema}`, punkte: indexReihe(umrechnen(k[c.benchmark_thema] || []), ab) },
    { name: "Welt", punkte: indexReihe(umrechnen(k[c.benchmark_welt] || []), ab) },
  ];
}
