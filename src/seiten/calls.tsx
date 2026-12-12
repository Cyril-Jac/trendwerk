// Calls: alle Prognosen der Redaktion als Zeilen (eine Zahl, Kursleiter als Spur). Einzelansicht «Antwort zuerst»:
// Urteil in einem Satz, Zahlen, Kursleiter, These kurz und nächster Prüfpunkt auf dem ersten Bildschirm; Verlauf,
// Fahrplan, Ausführung, Risiken, Horizonte und Haltungen zum Aufklappen; Order und Frage in einer festen Leiste.
import { useEffect, useMemo, useState } from "preact/hooks";
import { ausgabeName, offen, useApp } from "../kontext.js";
import { AUSF, ausfuehrungText, datum, GRUND, HALTUNG, jetzt, kurs, laenge, pct, quellen, ZUSTAND } from "../format.js";
import { fakten as faktenLaden, kurse as kurseLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Diagramm, Kurschart, type Marke, type Reihe, type Stufe } from "../diagramm.js";
import { Art, CallZeile, fahrplanStand, Haltungsmarke, Klapp, Kursleiter, Leer, Merkmale, NaechsterPunkt, Segmente, Veraenderung, Zeichen, Zeitleiste } from "../ui.js";
import { Quellen } from "./zeitung.js";
import { callsGesehen, hauptzahl, letzteHaltung, neueAntworten, urteilSatz } from "../lage.js";
import { saetze } from "../kapitel.js";
import { indexReihe } from "../rechnen.js";
import type { CallVoll, Fakt, Kurszeile } from "../typen.js";

type Filter = "offen" | "abgeschlossen" | "alle";

export function Calls() {
  const { daten } = useApp();
  const [f, setF] = useState<Filter>("offen");
  const liste = daten.calls.slice().reverse().filter((c) => f === "alle" ? true : f === "offen" ? offen(c) : !offen(c));
  const n = { offen: daten.calls.filter(offen).length, abgeschlossen: daten.calls.filter((c) => !offen(c)).length };
  const neu = neueAntworten(daten.fragen);
  useEffect(() => { callsGesehen(jetzt().toISOString()); }, []);
  return (
    <div class="spalte">
      <div class="seitentitel"><h1>Calls</h1><span class="meta">{daten.calls.length} insgesamt</span></div>
      <Segmente<Filter> etikett="Calls filtern" wert={f} setzen={setF}
        optionen={[["offen", `Offen (${n.offen})`], ["abgeschlossen", `Erledigt (${n.abgeschlossen})`], ["alle", "Alle"]]} />
      {liste.length ? <ul class="call-liste abstand-o">{liste.map((c) => <li key={c.id}><CallZeile c={c} neu={neu.has(`call:${c.id}`)} /></li>)}</ul>
        : <Leer titel={f === "offen" ? "Keine offenen Calls." : "Noch nichts erledigt."}>
          {f === "offen" ? "Die Redaktion kauft nur, wenn es Sinn ergibt. Neue Calls erscheinen in der Zeitung." : "Abgeschlossene, nicht ausgeführte und verfallene Calls erscheinen hier."}
        </Leer>}
    </div>
  );
}

export function CallSeite({ id }: { id: string }) {
  const { daten, chat, order } = useApp();
  const c = daten.calls.find((x) => x.id === id);
  const [quelle, setQuelle] = useState<string | null>(null);
  const [faktKarte, setFaktKarte] = useState<Map<string, Fakt>>(new Map());
  const [verlauf, setVerlauf] = useState<{ reihen: Reihe[]; zeilen: Kurszeile[] } | null>(null);
  const mitStufen = !!c && c.art === "kauf" && (c.stand?.stopp ?? c.ausstieg.stopp ?? c.stand?.ziel ?? c.ausstieg.kursziel) != null;
  const [sicht, setSicht] = useState<"kurs" | "vergleich">(mitStufen ? "kurs" : "vergleich");
  const belege = useMemo(() => c ? belegliste([c.these, c.scheitern, c.ausstieg.plan, ...c.ereignisse.map((e) => String(e.daten?.begruendung || ""))]) : null, [id]);
  useEffect(() => {
    if (!c) return;
    const ids = [...new Set([...c.fakten, ...(belege?.reihenfolge || []).filter((x) => x.startsWith("F-"))])];
    faktenLaden(ids).then(setFaktKarte).catch(() => {});
  }, [id]);
  // Kurse erst laden, wenn der Verlauf aufgeklappt wird: spart Daten unterwegs
  const verlaufHolen = () => { if (c && verlauf === null) verlaufLaden(c).then(setVerlauf).catch(() => setVerlauf({ reihen: [], zeilen: [] })); };
  if (!c) return <Leer titel="Diesen Call gibt es nicht."><a href="#/calls">Zu allen Calls</a></Leer>;
  const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung;
  const haltungen = c.ereignisse.filter((x) => x.art === "haltung");
  const alleBelege = [...new Set([...(belege?.reihenfolge || []), ...c.fakten])];
  const kaufbar = c.art === "kauf" && offen(c);
  const h = hauptzahl(c);
  const lh = letzteHaltung(c);
  const theseSaetze = saetze(c.these);
  const theseKurz = theseSaetze.slice(0, 2).join(" ");
  const fp = fahrplanStand(c);
  const fpOffen = fp.filter((f) => f.urteil === "offen" || f.urteil === "faellig").length;
  const gemessen = (s?.horizonte || []).filter((x) => !x.offen);
  const stufen: Stufe[] = [];
  const stopp = s?.stopp ?? c.ausstieg.stopp, ziel = s?.ziel ?? c.ausstieg.kursziel;
  if (ziel != null && c.art === "kauf") stufen.push({ wert: ziel, name: "Ziel", art: "ziel" });
  if (s?.einstieg) stufen.push({ wert: s.einstieg.kurs, name: "Einstieg", art: "ein" });
  else if (a.typ === "limit" && a.limit != null) stufen.push({ wert: a.limit, name: "Limit", art: "limit" });
  if (s?.ausstieg) stufen.push({ wert: s.ausstieg.kurs, name: "Ausstieg", art: "aus" });
  if (stopp != null && c.art === "kauf") stufen.push({ wert: stopp, name: "Stopp", art: "stopp" });
  const marken: Marke[] = [{ d: c.veroeffentlicht_at.slice(0, 10), text: `Veröffentlicht in ${ausgabeName(daten, c.ausgabe_id)}` }];
  if (s?.einstieg) marken.push({ d: s.einstieg.datum, text: `Einstieg zu ${kurs(s.einstieg.kurs, c.waehrung)}`, art: "ein" });
  for (const x of haltungen) {
    const ag = daten.ausgaben.find((y) => y.id === x.ausgabe_id);
    if (ag) marken.push({ d: ag.veroeffentlicht_at.slice(0, 10), text: `${ausgabeName(daten, ag.id)}: ${HALTUNG[String(x.daten.haltung)] || String(x.daten.haltung)}` });
  }
  if (s?.ausstieg) marken.push({ d: s.ausstieg.datum, text: `Ausstieg zu ${kurs(s.ausstieg.kurs, c.waehrung)}`, art: "aus" });
  const vierfeld = s?.vierfeld?.feld ? ({ treffer: "Treffer", glueck: "Glück", pech: "Pech", fehler: "Fehler" } as Record<string, string>)[s.vierfeld.feld] : null;
  return (
    <div class="spalte call-seite">
      <p><a href="#/calls" class="meta">← Alle Calls</a></p>
      <header class="abschnitt call-antwort">
        <div class="etiketten"><Art art={c.art} /><span class="marke">{ZUSTAND[s?.zustand || "wartet"]}</span></div>
        <h1 class={`titel-name ${laenge(c.name)}`}>{c.name}</h1>
        <p class="meta">{c.symbol} · veröffentlicht {datum(c.veroeffentlicht_at)} in <a class="ganz" href={`#/ausgabe/${c.ausgabe_id}`}>{ausgabeName(daten, c.ausgabe_id)}</a></p>
        <p class="urteil-satz">{urteilSatz(c, lh?.ausgabe ? ausgabeName(daten, lh.ausgabe) : null)}
          {s?.ausstieg_beschlossen && " Ausstieg beschlossen, zur nächsten Eröffnung."}</p>
        {vierfeld && <p class="meta">Vierfeld: Kurs {s!.vierfeld!.kurs}, Begründung {s!.vierfeld!.begruendung ?? "ohne Urteil"}, also <b>{vierfeld}</b>.</p>}
        <dl class="zahlen-zeile">
          {h.text && <div><dt>{e && c.art === "kauf" ? (e.art === "realisiert" ? "Ergebnis" : "Seit Einstieg") : e ? "Titel" : h.etikett}</dt><dd class={h.ton ? `zahl-${h.ton}` : undefined}>{h.text}</dd></div>}
          {e && c.art === "kauf" && <div><dt>Gegen die Welt</dt><dd><Veraenderung x={e.relativ_welt} /></dd></div>}
          {e && c.art === "warnung" && <div><dt>Welt</dt><dd>{pct(e.welt_netto_chf)}</dd></div>}
          {e && <div><dt>Laufzeit</dt><dd>{e.tage} Tage</dd></div>}
          {!e && s?.verpasst && <div><dt>Entgangen, zählt nicht</dt><dd class="leise">{pct(s.verpasst.instrument)}</dd></div>}
        </dl>
        <Kursleiter c={c} />
      </header>

      <section class="these-kurz" aria-labelledby="tk">
        <h2 id="tk" class="kapital">These</h2>
        <p class="lese">{theseKurz}</p>
        <NaechsterPunkt c={c} />
        <Merkmale c={c} />
      </section>

      <div class="klapp-liste">
        {theseSaetze.length > 2 && belege && <Klapp titel="These mit Belegen" vorschau="Ganzer Text, Quellen antippen"><Text text={c.these} belege={belege} oeffnen={setQuelle} /></Klapp>}

        <Klapp titel="Kursverlauf" vorschau={mitStufen ? "Kurs, Stopp und Ziel; gegen Welt und Thema" : "gegen Welt und Thema"} beimOeffnen={verlaufHolen}>
          <Segmente<"kurs" | "vergleich"> etikett="Ansicht des Verlaufs" wert={sicht} setzen={setSicht} optionen={[["kurs", mitStufen ? "Kurs, Stopp, Ziel" : "Kurs"], ["vergleich", "Gegen Welt und Thema"]]} />
          <div class="abstand-o">
            {verlauf === null ? <p class="meta">Kurse werden geladen.</p>
              : sicht === "kurs" ? <Kurschart titel={`${c.name}, Tageskurse in ${c.waehrung || "Originalwährung"}`} zeilen={verlauf.zeilen} stufen={stufen} marken={marken} waehrung={c.waehrung} />
              : <Diagramm titel={s?.einstieg ? `Seit dem Einstieg am ${datum(s.einstieg.datum)}, in CHF` : "Seit der Veröffentlichung, in CHF"} reihen={verlauf.reihen} flaeche={c.art === "warnung" ? [2, 0] : [0, 2]} flaecheText={c.art === "warnung" ? "Warnung liegt richtig (grün) oder falsch (rot)" : undefined} marken={marken}
                beschreibung={`${c.name} gegen den Welt-ETF und den Themen-ETF ${c.benchmark_thema}, Veränderung in Prozent, in Franken. ${c.art === "warnung" ? "Grün: Titel schwächer als die Welt, die Warnung liegt richtig." : "Grün: Vorsprung gegen die Welt, rot: Rückstand."}`} />}
          </div>
        </Klapp>

        <Klapp titel="Fahrplan" vorschau={fpOffen ? `${fpOffen} von ${fp.length} Punkten offen` : `${fp.length} ${fp.length === 1 ? "Punkt" : "Punkte"}, alle beurteilt`}>
          <p class="meta">Ob ein Punkt eingetreten ist, urteilt der Faktenprüfer, nicht der Autor.</p>
          <Zeitleiste c={c} ausgabeName={ausgabeName(daten, c.ausgabe_id)} />
        </Klapp>

        <Klapp titel="Ausführung und Ausstieg" vorschau={[AUSF[a.typ], stopp != null && c.art === "kauf" ? `Stopp ${kurs(stopp)}` : "", ziel != null && c.art === "kauf" ? `Ziel ${kurs(ziel)}` : "", `bis ${datum(s?.horizont_bis || c.horizont_bis, false)}`].filter(Boolean).join(" · ")}>
          <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
            <tbody>
              <tr><th>Ausführung</th><td>{a.typ === "limit" ? "" : `${AUSF[a.typ]}: `}{ausfuehrungText(a, c.waehrung)}</td></tr>
              <tr><th>Einstieg</th><td>{s?.einstieg ? `${kurs(s.einstieg.kurs, c.waehrung)} am ${datum(s.einstieg.datum)} (${s.einstieg.art === "grenze" ? "zur Grenze" : "zur Eröffnung"})` : ZUSTAND[s?.zustand || "wartet"]}</td></tr>
              {s?.letzter && !s.ausstieg && <tr><th>Schluss</th><td>{kurs(s.letzter.kurs, c.waehrung)} am {datum(s.letzter.datum)}</td></tr>}
              <tr><th>Stopp</th><td>{kurs(stopp, c.waehrung)}</td></tr>
              <tr><th>Ziel</th><td>{kurs(ziel, c.waehrung)}</td></tr>
              <tr><th>Horizont</th><td>{datum(s?.horizont_bis || c.horizont_bis)}</td></tr>
              {s?.ausstieg && <tr><th>Ausstieg</th><td>{kurs(s.ausstieg.kurs, c.waehrung)} am {datum(s.ausstieg.datum)}: {GRUND[s.ausstieg.grund] || s.ausstieg.grund}</td></tr>}
              {s?.ausstieg_beschlossen && <tr><th>Ausstieg</th><td>beschlossen, zur nächsten Eröffnung</td></tr>}
              <tr><th>Vergleich</th><td>Welt {c.benchmark_welt}, Thema {c.benchmark_thema}</td></tr>
            </tbody>
          </table></div>
          <div class="abstand-o">{belege && <Text text={c.ausstieg.plan} belege={belege} oeffnen={setQuelle} />}</div>
          {(c.ausstieg.signale || []).length > 0 && <><p class="kapital">Ausstiegssignale</p><ul class="lese klein">{c.ausstieg.signale!.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
        </Klapp>

        <Klapp titel="Wie der Call scheitern könnte" vorschau="Die Vorab-Analyse des Autors">{belege && <Text text={c.scheitern} belege={belege} oeffnen={setQuelle} />}</Klapp>

        {gemessen.length > 0 && (
          <Klapp titel="Prognosegüte nach Horizont" vorschau={`${gemessen.length} von ${s!.horizonte.length} Horizonten gemessen`}>
            <p class="meta">Kaufen und halten ab Einstieg, vor Kosten, in CHF.</p>
            <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table class="kompakt">
              <caption class="unsichtbar">Rendite des Titels, der Welt und des Themas je Horizont und Vorsprung gegen die Welt</caption>
              <thead><tr><th>Horizont</th><th class="n">Titel</th><th class="n">Welt</th><th class="n">Thema</th><th class="n">Vorsprung</th></tr></thead>
              <tbody>{s!.horizonte.map((x) => <tr key={x.h}><td class="k">{x.h.replace("M", " Mt.")}</td>
                {x.offen ? <td colSpan={4} class="meta">ab {datum(x.bis)}</td> : <>
                  <td class="n">{pct(x.instrument)}</td><td class="n">{pct(x.welt)}</td><td class="n">{pct(x.thema)}</td><td class="n"><Veraenderung x={x.relativ_welt} /></td></>}
              </tr>)}</tbody>
            </table></div>
          </Klapp>
        )}

        {haltungen.length > 0 && (
          <Klapp titel="Haltungen der Redaktion" vorschau={`${haltungen.length}, zuletzt ${HALTUNG[String(haltungen[haltungen.length - 1].daten.haltung)] || ""}`}>
            <ul class="liste-schlicht">
              {haltungen.slice().reverse().map((x) => (
                <li key={x.id}>
                  <div class="zeile"><a href={`#/ausgabe/${x.ausgabe_id}`} class="meta">{ausgabeName(daten, String(x.ausgabe_id))}</a><Haltungsmarke h={String(x.daten.haltung)} text={HALTUNG[String(x.daten.haltung)] || String(x.daten.haltung)} /></div>
                  {belege && <Text text={String(x.daten.begruendung || "")} belege={belege} oeffnen={setQuelle} />}
                </li>
              ))}
            </ul>
          </Klapp>
        )}
      </div>

      {alleBelege.length > 0 && <button class="knopf leise abstand-o" onClick={() => setQuelle(alleBelege[0])}>{quellen(alleBelege.length)}</button>}
      <div class="aktionen">
        {kaufbar && <button class="knopf" onClick={() => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: a.typ === "limit" ? a.limit : null })}><Zeichen n="order" />Order vorbereiten</button>}
        <button class="knopf leise" onClick={() => chat({ art: "call", id: c.id, titel: c.name })}><Zeichen n="frage" />Frage stellen</button>
      </div>
      {quelle && <Quellen belege={alleBelege} aktiv={quelle} fakten={faktKarte} zu={() => setQuelle(null)} />}
    </div>
  );
}

async function verlaufLaden(c: CallVoll): Promise<{ reihen: Reihe[]; zeilen: Kurszeile[] }> {
  const ab = c.stand?.einstieg?.datum || c.stand?.hypothese?.datum || c.veroeffentlicht_at.slice(0, 10);
  const fxSym = (w?: string | null) => (!w || w === "CHF" ? null : `${w}CHF=X`);
  const symbole = [c.symbol, c.benchmark_welt, c.benchmark_thema];
  // Für die Kerzen 45 Tage Vorlauf: man sieht, wie der Kurs zum Einstieg kam
  const vor = new Date(Date.parse(ab + "T12:00:00Z") - 45 * 864e5).toISOString().slice(0, 10);
  const [k, kv] = await Promise.all([kurseLaden(symbole, ab), kurseLaden([c.symbol], vor)]);
  const waehrungen = new Set(symbole.map((s) => k[s]?.[0]?.waehrung).filter(Boolean) as string[]);
  const fx = await kurseLaden([...waehrungen].map(fxSym).filter(Boolean) as string[], ab);
  const umrechnen = (z: Kurszeile[]) => {
    const w = z[0]?.waehrung, f = fxSym(w) ? fx[fxSym(w)!] || [] : [];
    let j = 0, letzter = f[0]?.schluss || 1;
    return z.map((x) => { while (j < f.length && f[j].datum <= x.datum) letzter = f[j++].schluss; return { d: x.datum, c: x.schluss, fx: w === "CHF" || !fxSym(w) ? 1 : letzter }; });
  };
  return { zeilen: kv[c.symbol] || [], reihen: [
    { name: c.name, punkte: indexReihe(umrechnen(k[c.symbol] || []), ab) },
    { name: `Thema ${c.benchmark_thema}`, punkte: indexReihe(umrechnen(k[c.benchmark_thema] || []), ab) },
    { name: "Welt", punkte: indexReihe(umrechnen(k[c.benchmark_welt] || []), ab) },
  ] };
}
