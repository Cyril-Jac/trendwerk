// Calls: alle Prognosen der Redaktion mit Kursleiter; Einzelansicht mit Ergebnis, These, Fahrplan als Zeitleiste, ehrlicher Ausführung,
// Verlauf gegen Welt und Thema, Horizonten, Vierfeld, Haltungen und Quellen.
import { useEffect, useMemo, useState } from "preact/hooks";
import { ausgabeName, offen, useApp } from "../kontext.js";
import { AUSF, ausfuehrungText, datum, GRUND, HALTUNG, kurs, laenge, pct, quellen, ZUSTAND } from "../format.js";
import { fakten as faktenLaden, kurse as kurseLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Diagramm, Kurschart, type Marke, type Reihe, type Stufe } from "../diagramm.js";
import { Art, Haltungsmarke, Hinweis, Kennzahl, Kursleiter, Leer, Merkmale, Segmente, Veraenderung, Zeichen, Zeitleiste } from "../ui.js";
import { CallEintrag, Quellen } from "./zeitung.js";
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
      {liste.length ? <ul class="call-liste abstand-o">{liste.map((c) => <li key={c.id}><CallEintrag c={c} /></li>)}</ul>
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
    verlaufLaden(c).then(setVerlauf).catch(() => setVerlauf({ reihen: [], zeilen: [] }));
  }, [id]);
  if (!c) return <Leer titel="Diesen Call gibt es nicht."><a href="#/calls">Zu allen Calls</a></Leer>;
  const s = c.stand, e = s?.ergebnis, a = c.ausfuehrung;
  const haltungen = c.ereignisse.filter((x) => x.art === "haltung");
  const alleBelege = [...new Set([...(belege?.reihenfolge || []), ...c.fakten])];
  const fertig = e?.art === "realisiert";
  const kaufbar = c.art === "kauf" && offen(c);
  const stufen: Stufe[] = [];
  const stopp = s?.stopp ?? c.ausstieg.stopp, ziel = s?.ziel ?? c.ausstieg.kursziel;
  if (ziel != null && c.art === "kauf") stufen.push({ wert: ziel, name: "Ziel", art: "ziel" });
  if (s?.einstieg) stufen.push({ wert: s.einstieg.kurs, name: "Einstieg", art: "ein" });
  else if (a.typ === "limit" && a.limit != null) stufen.push({ wert: a.limit, name: "Limit", art: "limit" });
  if (s?.ausstieg) stufen.push({ wert: s.ausstieg.kurs, name: "Ausstieg", art: "aus" });
  if (stopp != null && c.art === "kauf") stufen.push({ wert: stopp, name: "Stopp", art: "stopp" });
  const marken: Marke[] = [{ d: c.veroeffentlicht_at.slice(0, 10), text: `Veröffentlicht in ${ausgabeName(daten, c.ausgabe_id)}` }];
  if (s?.einstieg) marken.push({ d: s.einstieg.datum, text: `Einstieg zu ${kurs(s.einstieg.kurs, c.waehrung)}`, art: "ein" });
  for (const h of haltungen) {
    const ag = daten.ausgaben.find((x) => x.id === h.ausgabe_id);
    if (ag) marken.push({ d: ag.veroeffentlicht_at.slice(0, 10), text: `${ausgabeName(daten, ag.id)}: ${HALTUNG[String(h.daten.haltung)] || String(h.daten.haltung)}` });
  }
  if (s?.ausstieg) marken.push({ d: s.ausstieg.datum, text: `Ausstieg zu ${kurs(s.ausstieg.kurs, c.waehrung)}`, art: "aus" });
  return (
    <div class="spalte">
      <p><a href="#/calls" class="meta">Alle Calls</a></p>
      <header class="abschnitt">
        <div class="etiketten"><Art art={c.art} /><span class="marke">{ZUSTAND[s?.zustand || "wartet"]}</span></div>
        <h1 class={`titel-name ${laenge(c.name)}`}>{c.name}</h1>
        <p class="meta">{c.symbol} · {c.id} · veröffentlicht {datum(c.veroeffentlicht_at)} in <a class="ganz" href={`#/ausgabe/${c.ausgabe_id}`}>{ausgabeName(daten, c.ausgabe_id)}</a></p>
        <Merkmale c={c} />
        <Kursleiter c={c} />
      </header>

      <section class="karte" aria-label="Ergebnis">
        {e && c.art === "kauf" ? (
          <div class="kennzahlen">
            <Kennzahl gross wert={<Veraenderung x={e.netto_chf ?? e.brutto_chf} />} etikett="Ergebnis in CHF" zusatz={fertig ? "realisiert, nach Kosten" : "nach Kosten"} />
            <Kennzahl wert={<Veraenderung x={e.relativ_welt} />} etikett="Gegen die Welt" zusatz="Vorsprung" />
            <Kennzahl wert={<Veraenderung x={e.relativ_thema} />} etikett="Gegen das Thema" zusatz={c.benchmark_thema} />
            <Kennzahl wert={`${e.tage} Tage`} etikett="Laufzeit" zusatz={fertig ? `bis ${datum(e.bis)}` : `Stand ${datum(e.bis)}`} />
          </div>
        ) : e ? (
          <div class="kennzahlen">
            <Kennzahl gross wert={<Veraenderung x={e.relativ_welt} />} etikett={`Warnung ${fertig ? "lag" : "liegt"} ${(e.relativ_welt ?? 0) >= 0 ? "richtig" : "falsch"}`} zusatz="Vorsprung gegen die Welt" />
            <Kennzahl wert={<Veraenderung x={e.relativ_thema} />} etikett="Gegen das Thema" zusatz={c.benchmark_thema} />
            <Kennzahl wert={<Veraenderung x={e.brutto_chf} neutral />} etikett="Titel in CHF" />
            <Kennzahl wert={`${e.tage} Tage`} etikett="Laufzeit" zusatz={fertig ? `bis ${datum(e.bis)}` : `Stand ${datum(e.bis)}`} />
          </div>
        ) : s?.verpasst ? (
          <Hinweis>{s.zustand === "order_offen" ? "Order noch nicht ausgeführt." : "Nicht ausgeführt."} Ein Kauf zur ersten Eröffnung hätte bis {datum(s.verpasst.bis)} <Veraenderung x={s.verpasst.instrument} neutral /> gebracht, gegen die Welt <Veraenderung x={s.verpasst.relativ_welt} neutral />. Das zählt nicht als Ergebnis.</Hinweis>
        ) : <p class="meta">{s ? `Noch kein Ergebnis: ${ZUSTAND[s.zustand]}.` : "Die erste Bewertung folgt nach dem nächsten Börsenschluss."}</p>}
      </section>
      <div class="aktionen">
        {kaufbar && <button class="knopf" onClick={() => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: a.typ === "limit" ? a.limit : null })}><Zeichen n="order" />Order vorbereiten</button>}
        <button class={`knopf leise${kaufbar ? " nur-zeichen" : ""}`} onClick={() => chat({ art: "call", id: c.id, titel: c.name })} aria-label="Frage zu diesem Call" title="Frage zu diesem Call"><Zeichen n="frage" /><span>Frage zu diesem Call</span></button>
      </div>

      <section class="abschnitt abstand-o" aria-label="Verlauf">
        <Segmente<"kurs" | "vergleich"> etikett="Ansicht des Verlaufs" wert={sicht} setzen={setSicht} optionen={[["kurs", mitStufen ? "Kurs, Stopp, Ziel" : "Kurs"], ["vergleich", "Gegen Welt und Thema"]]} />
        <div class="abstand-o">
          {verlauf === null ? <p class="meta">Kurse werden geladen.</p>
            : sicht === "kurs" ? <Kurschart titel={`${c.name}, Tageskurse in ${c.waehrung || "Originalwährung"}`} zeilen={verlauf.zeilen} stufen={stufen} marken={marken} waehrung={c.waehrung} />
            : <Diagramm titel={s?.einstieg ? `Seit dem Einstieg am ${datum(s.einstieg.datum)}, in CHF` : "Seit der Veröffentlichung, in CHF"} reihen={verlauf.reihen} flaeche={c.art === "warnung" ? [2, 0] : [0, 2]} flaecheText={c.art === "warnung" ? "Warnung liegt richtig (grün) oder falsch (rot)" : undefined} marken={marken}
              beschreibung={`${c.name} gegen den Welt-ETF und den Themen-ETF ${c.benchmark_thema}, Veränderung in Prozent, in Franken. ${c.art === "warnung" ? "Grün: Titel schwächer als die Welt, die Warnung liegt richtig." : "Grün: Vorsprung gegen die Welt, rot: Rückstand."}`} />}
        </div>
      </section>

      <section class="abschnitt"><h2>These</h2>{belege && <Text text={c.these} belege={belege} oeffnen={setQuelle} />}</section>

      <section class="abschnitt">
        <h2>Fahrplan</h2>
        <p class="meta">Ob ein Punkt eingetreten ist, urteilt der Faktenprüfer, nicht der Autor.</p>
        <Zeitleiste c={c} ausgabeName={ausgabeName(daten, c.ausgabe_id)} />
      </section>

      <section class="abschnitt">
        <h2>Ausführung und Ausstieg</h2>
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <tbody>
            <tr><th>Ausführung</th><td>{a.typ === "limit" ? "" : `${AUSF[a.typ]}: `}{ausfuehrungText(a, c.waehrung)}</td></tr>
            <tr><th>Einstieg</th><td>{s?.einstieg ? `${kurs(s.einstieg.kurs, c.waehrung)} am ${datum(s.einstieg.datum)} (${s.einstieg.art === "grenze" ? "zur Grenze" : "zur Eröffnung"})` : ZUSTAND[s?.zustand || "wartet"]}</td></tr>
            {s?.letzter && !s.ausstieg && <tr><th>Schluss</th><td>{kurs(s.letzter.kurs, c.waehrung)} am {datum(s.letzter.datum)}</td></tr>}
            <tr><th>Stopp</th><td>{kurs(s?.stopp ?? c.ausstieg.stopp, c.waehrung)}</td></tr>
            <tr><th>Ziel</th><td>{kurs(s?.ziel ?? c.ausstieg.kursziel, c.waehrung)}</td></tr>
            <tr><th>Horizont</th><td>{datum(s?.horizont_bis || c.horizont_bis)}</td></tr>
            {s?.ausstieg && <tr><th>Ausstieg</th><td>{kurs(s.ausstieg.kurs, c.waehrung)} am {datum(s.ausstieg.datum)}: {GRUND[s.ausstieg.grund] || s.ausstieg.grund}</td></tr>}
            {s?.ausstieg_beschlossen && <tr><th>Ausstieg</th><td>beschlossen, zur nächsten Eröffnung</td></tr>}
            <tr><th>Vergleich</th><td>Welt {c.benchmark_welt}, Thema {c.benchmark_thema}</td></tr>
          </tbody>
        </table></div>
        <div class="abstand-o">{belege && <Text text={c.ausstieg.plan} belege={belege} oeffnen={setQuelle} />}</div>
        {(c.ausstieg.signale || []).length > 0 && <><p class="kapital">Ausstiegssignale</p><ul class="lese klein">{c.ausstieg.signale!.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      </section>

      <section class="abschnitt"><h2>Wie der Call scheitern könnte</h2>{belege && <Text text={c.scheitern} belege={belege} oeffnen={setQuelle} />}</section>

      {s && s.horizonte.length > 0 && (
        <section class="abschnitt">
          <h2>Prognosegüte nach Horizont</h2>
          <p class="meta">Kaufen und halten ab Einstieg, vor Kosten, in CHF.</p>
          <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table class="kompakt">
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
          <p class="lese klein">Kurs <strong>{s.vierfeld.kurs}</strong>, Begründung <strong>{s.vierfeld.begruendung ?? "ohne Urteil"}</strong>
            {s.vierfeld.feld && ` – ${{ treffer: "Treffer", glueck: "Glück", pech: "Pech", fehler: "Fehler" }[s.vierfeld.feld]}`}.</p>
        </section>
      )}

      {haltungen.length > 0 && (
        <section class="abschnitt">
          <h2>Haltungen der Redaktion</h2>
          <ul class="liste-schlicht">
            {haltungen.slice().reverse().map((h) => (
              <li key={h.id}>
                <div class="zeile"><a href={`#/ausgabe/${h.ausgabe_id}`} class="meta">{ausgabeName(daten, String(h.ausgabe_id))}</a><Haltungsmarke h={String(h.daten.haltung)} text={HALTUNG[String(h.daten.haltung)] || String(h.daten.haltung)} /></div>
                {belege && <Text text={String(h.daten.begruendung || "")} belege={belege} oeffnen={setQuelle} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {alleBelege.length > 0 && <button class="knopf leise" onClick={() => setQuelle(alleBelege[0])}>{quellen(alleBelege.length)}</button>}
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
