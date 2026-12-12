// Duell: oben die Anzeigetafel (du gegen den Autor, je Idee gegen die Welt) mit einem Satz, wer warum vorne liegt, dann
// jede Idee einzeln und die Aufschlüsselung. Die Bilanz des Autors (Horizont, Vierfeld, Kalibrierung) erscheint erst,
// wenn sie etwas aussagt (Schwelle des Statuts); vorher steht sie aufklappbar als vorläufig da. Handwerk immer.
import { useState } from "preact/hooks";
import { depot as depotVon, duell, useApp, zeugnis as zeugnisVon } from "../kontext.js";
import { zuordnungSetzen } from "../daten.js";
import { anteil, chfDiff, datum, pct } from "../format.js";
import { Kennzahl, Klapp, Leer, Segmente, Veraenderung } from "../ui.js";
import { duellStand, duellWarum, prozentpunkte } from "../lage.js";
import type { Block, Vergleich, Zeugnis as Z } from "../typen.js";
import { Streuung, type Punkt } from "../karten.js";

export function Duell() {
  const { daten } = useApp();
  const za = zeugnisVon(daten);
  const [teil, setTeil] = useState<"probe" | "offiziell">(za && za.offiziell.n_calls > 0 ? "offiziell" : "probe");
  const du = duell(daten);
  const d = depotVon(daten);
  const anf = daten.stand.zeugnis_anfragen as Z | undefined;
  const probe = !!daten.statut.find((x) => x.status === "in_kraft")?.version.startsWith("0.") || !!daten.ausgaben[0]?.probe;
  const a = du?.autor.mittel_relativ_welt, m = du?.du.mittel_relativ_welt;
  const { vorne, abstand } = duellStand(a, m);
  const z = za ? za[teil] : null;
  const punkte: Punkt[] = [
    // wie das Werk: nur ausgeführte Calls ab Beginn des Vergleichs
    ...daten.calls.filter((c) => c.stand?.einstieg && c.stand.ergebnis?.relativ_welt != null && c.veroeffentlicht_at.slice(0, 10) >= (du?.seit || "")).map((c) => ({ d: c.veroeffentlicht_at, v: c.stand!.ergebnis!.relativ_welt!, name: c.name, wer: "autor" as const })),
    ...(du?.v.lose || []).filter((l) => l.relativ_welt != null).map((l) => ({ d: l.datum, v: l.relativ_welt!, name: l.name || l.symbol, wer: "du" as const })),
  ];
  return (
    <div class="spalte weit">
      <div class="seitentitel"><h1>Duell</h1><span class="meta">{du ? `Stand ${datum(du.stand)}` : ""}</span></div>
      {du ? <>
        <div class="duell-tafel">
          <div class={`duell-seite${vorne === "autor" ? " vorne" : ""}`}>
            <span class="kapital">Autor{vorne === "autor" ? " · vorne" : ""}</span>
            <span class="duell-zahl"><Veraenderung x={a} /></span>
            <span class="meta">{du.autor.n} {du.autor.n === 1 ? "Call" : "Calls"} · Treffer {anteil(du.autor.trefferquote)}</span>
          </div>
          <div class={`duell-seite${vorne === "du" ? " vorne" : ""}`}>
            <span class="kapital">Du{vorne === "du" ? " · vorne" : ""}</span>
            <span class="duell-zahl"><Veraenderung x={m} /></span>
            <span class="meta">{du.du.n} {du.du.n === 1 ? "Kauf" : "Käufe"} · Treffer {anteil(du.du.trefferquote)}</span>
          </div>
        </div>
        <p class="duell-urteil">{vorne && abstand != null
          ? `${vorne === "autor" ? "Der Autor liegt" : "Du liegst"} ${prozentpunkte(abstand).replace("Pkt.", "Prozentpunkte")} vorne.`
          : "Noch kein Vorsprung messbar."} {duellWarum(du.v)}
          {d?.verlauf.differenz_chf.welt != null && ` Dein ganzes Depot steht gegen ein Schattendepot im Welt-ETF bei ${chfDiff(d.verlauf.differenz_chf.welt)}.`}</p>
        <p class="meta">Massstab ist die Welt (±0): je Idee gegen den Welt-ETF über dasselbe Zeitfenster, nach Kosten, seit {datum(du.seit)}.
          {probe && " Probebetrieb: Die Calls dieser Zeit zählen getrennt, die offizielle Bilanz beginnt mit Statut 1.0."}</p>
        <h3 class="abstand-o">Jede Idee einzeln</h3>
        <Streuung punkte={punkte} mittel={{ autor: a ?? null, du: m ?? null }} />
        <DuGegenAutor v={du.v} />
      </> : <p class="meta">Der Vergleich entsteht im nächsten Abendlauf.</p>}

      <hr class="trenner" />
      <h2 class="abschnitt-titel">Bilanz des Autors</h2>
      {z ? <>
        <Segmente<"probe" | "offiziell"> etikett="Zeitraum" wert={teil} setzen={setTeil} optionen={[["offiziell", "Offiziell (ab Statut 1.0)"], ["probe", "Probebetrieb"]]} />
        <div class="abstand-o"><Autor z={z} /></div>
      </> : <Leer titel="Die Bilanz entsteht nach dem ersten Abendlauf.">Sie misst jeden Call ab der nächsten Eröffnung nach seiner Veröffentlichung.</Leer>}
      <hr class="trenner" />
      <section aria-labelledby="anf-z">
        <h2 id="anf-z" class="abschnitt-titel">Anfrage-Analysen</h2>
        {anf && anf.n_calls ? <BlockKarte z={anf} /> : <p class="meta">Noch keine gemessene Anfrage-Analyse.</p>}
      </section>
      {za && <p class="meta abstand-o">{za.methode}</p>}
    </div>
  );
}

function Autor({ z }: { z: Z }) {
  if (!z.n_calls) return <Leer titel="Noch keine Calls in diesem Zeitraum.">Die Messung beginnt mit dem ersten Kauf oder der ersten Warnung.</Leer>;
  const q = z.qualitaet;
  const horizonte = Object.entries(z.horizonte).filter(([, b]) => b.n > 0);
  const statistik = <>
    {(horizonte.length > 0 || z.geschlossen.n > 0) && <>
      <h3 class="abstand-o">Nach Horizont</h3>
      <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
        <caption>Vorsprung im Mittel gegen Welt und Thema. Horizonte: kaufen und halten ab Einstieg, vor Kosten; Ausstieg: nach Kosten.</caption>
        <thead><tr><th>Horizont</th><th class="n">n</th><th class="n">Treffer</th><th class="n">Welt</th><th class="n">Thema</th></tr></thead>
        <tbody>
          {horizonte.map(([h, b]) => <tr key={h}><td class="k">{h.replace("M", " Mt.")}</td><td class="n">{b.n}</td><td class="n">{anteil(b.trefferquote)}</td><td class="n"><Veraenderung x={b.mittel_relativ_welt} /></td><td class="n"><Veraenderung x={b.mittel_relativ_thema} /></td></tr>)}
          {z.geschlossen.n > 0 && <tr><td class="k">Ausstieg</td><td class="n">{z.geschlossen.n}</td><td class="n">{anteil(z.geschlossen.trefferquote)}</td><td class="n"><Veraenderung x={z.geschlossen.mittel_relativ_welt} /></td><td class="n"><Veraenderung x={z.geschlossen.mittel_relativ_thema} /></td></tr>}
        </tbody>
      </table></div>
    </>}

    <h3 class="abstand-o">Vierfeld</h3>
    <p class="meta">Abgeschlossene Calls: Kurs gegen die Welt × Begründung laut Fahrplan (Urteil des Faktenprüfers).</p>
    <div class="vierfeld" role="table" aria-label="Vierfeld">
      <div role="row" style="display:contents"><span /><span class="kopf" role="columnheader">Begründung richtig</span><span class="kopf" role="columnheader">Begründung falsch</span></div>
      <div role="row" style="display:contents"><span class="seite" role="rowheader">Kurs richtig</span>
        <div class="zelle treffer" role="cell"><strong>{z.vierfeld.treffer}</strong>Treffer</div><div class="zelle" role="cell"><strong>{z.vierfeld.glueck}</strong>Glück</div></div>
      <div role="row" style="display:contents"><span class="seite" role="rowheader">Kurs falsch</span>
        <div class="zelle" role="cell"><strong>{z.vierfeld.pech}</strong>Pech</div><div class="zelle" role="cell"><strong>{z.vierfeld.fehler}</strong>Fehler</div></div>
    </div>
    {z.vierfeld.ohne_urteil > 0 && <p class="meta">{z.vierfeld.ohne_urteil} abgeschlossene Calls noch ohne Fahrplan-Urteil.</p>}

    <h3 class="abstand-o">Kalibrierung</h3>
    <div class="raster zwei">
      <Kalibrierung titel="Nach Überzeugung" daten={z.nach_ueberzeugung} reihenfolge={["hoch", "mittel", "niedrig"]} />
      <Kalibrierung titel="Nach Faktenlage" daten={z.nach_faktenlage} reihenfolge={["belegt", "teilweise", "spekulation"]} />
    </div>
    <p class="meta">Gut kalibriert heisst: hohe Überzeugung hat öfter recht als niedrige.</p>
  </>;
  return (
    <section aria-label="Bilanz des Autors">
      <div class="karte">
        <div class="kennzahlen">
          <Kennzahl gross wert={<Veraenderung x={z.alle.mittel_relativ_welt} />} etikett="Je Call gegen die Welt" zusatz="im Mittel, nach Kosten" />
          <Kennzahl wert={<Veraenderung x={z.alle.einsatzgewichtet_relativ_welt} />} etikett="Nach Einsatz gewichtet" zusatz="grosse Calls zählen mehr" />
          <Kennzahl wert={anteil(z.alle.trefferquote)} etikett="Trefferquote" zusatz={`${z.alle.n} ausgeführt`} />
          <Kennzahl wert={`${z.n_calls}`} etikett="Calls" zusatz={`seit ${datum(z.seit)}`} />
        </div>
      </div>
      {z.zwischenstand ? <>
        <p class="noch-wenig"><b>Noch zu wenig Daten für ein Urteil.</b> Es braucht {z.schwelle.geschlossen} abgeschlossene Calls und {z.schwelle.tage} Tage, bisher {z.geschlossen.n} und {z.tage}. Bis dahin sagen Horizonte, Vierfeld und Kalibrierung wenig aus.</p>
        <Klapp titel="Vorläufige Auswertung" klasse="vorlaeufig" vorschau="Horizont, Vierfeld, Kalibrierung">{statistik}</Klapp>
      </> : statistik}

      <h3 class="abstand-o">Handwerk</h3>
      <div class="karte"><div class="kennzahlen">
        <Kennzahl wert={anteil(q.halluzinationsrate)} etikett="Halluzinationsrate" zusatz={`${q.aussagen_gestrichen} von ${q.aussagen_geprueft} Aussagen beanstandet`} />
        <Kennzahl wert={anteil(q.laehmungsrate)} etikett="Lähmungsrate" zusatz={`${q.haltungen_fehlend} von ${q.haltungen_noetig} Haltungen fehlen`} />
        <Kennzahl wert={anteil(q.kandidat_klar_quote)} etikett="Klarer Entscheid" zusatz="Ja oder Nein zum besten Kandidaten" />
        <Kennzahl wert={anteil(q.diesmal_nichts_quote)} etikett="Diesmal nichts" zusatz="Anteil der Ausgaben" />
      </div></div>
      {z.nicht_ausgefuehrt.n > 0 && <p class="meta">{z.nicht_ausgefuehrt.n} Calls nicht ausgeführt; ein Marktkauf hätte im Mittel {pct(z.nicht_ausgefuehrt.mittel_verpasst_relativ_welt)} gegen die Welt gebracht.</p>}
    </section>
  );
}

function Kalibrierung({ titel, daten, reihenfolge }: { titel: string; daten: Record<string, Block>; reihenfolge: string[] }) {
  return (
    <div class="karte">
      <h4 class="kapital">{titel}</h4>
      <table>
        <thead><tr><th>Stufe</th><th class="n">n</th><th class="n">Treffer</th><th class="n">Welt</th></tr></thead>
        <tbody>{reihenfolge.map((k) => { const b = daten[k] || { n: 0, trefferquote: null, mittel_relativ_welt: null }; return <tr key={k}><td>{k}</td><td class="n">{b.n}</td><td class="n">{anteil(b.trefferquote)}</td><td class="n"><Veraenderung x={b.mittel_relativ_welt} /></td></tr>; })}</tbody>
      </table>
    </div>
  );
}

function BlockKarte({ z }: { z: Z }) {
  return <div class="karte"><div class="kennzahlen">
    <Kennzahl wert={<Veraenderung x={z.alle.mittel_relativ_welt} />} etikett="im Mittel gegen die Welt" />
    <Kennzahl wert={anteil(z.alle.trefferquote)} etikett={`Trefferquote (${z.alle.n})`} />
    <Kennzahl wert={`${z.n_calls}`} etikett="gemessene Analysen" />
    <Kennzahl wert={z.zwischenstand ? "vorläufig" : "Urteil"} etikett="Aussagekraft" />
  </div></div>;
}

function DuGegenAutor({ v }: { v: Vergleich }) {
  const { daten, setzeDaten } = useApp();
  const [meldung, setMeldung] = useState("");
  const zeile = (t: string, g: { n: number; mittel_relativ_welt: number | null; trefferquote: number | null }, extra?: string) => (
    <tr><td>{t}{extra && <div class="meta">{extra}</div>}</td><td class="n">{g.n}</td><td class="n">{anteil(g.trefferquote)}</td><td class="n"><Veraenderung x={g.mittel_relativ_welt} /></td></tr>
  );
  const umstellen = async (trade: string, art: "gefolgt" | "eigene_idee" | "auto", cid: string | null) => {
    try { await zuordnungSetzen(trade, art, cid); setMeldung("Gespeichert. Der Vergleich rechnet sich im nächsten Abendlauf neu."); setzeDaten((d) => d); }
    catch (e) { setMeldung(`Nicht gespeichert: ${(e as Error).message}`); }
  };
  return (
    <Klapp titel="Aufschlüsselung" klasse="abstand-gross" vorschau="Eigene Ideen, gefolgte und ausgelassene Calls">
      <p class="meta">Deine Käufe seit {datum(v.seit)} gegen den Welt-ETF über dasselbe Zeitfenster, mit Saxo-Beträgen. Gefolgt heisst: Kauf desselben Titels innert 14 Tagen nach einem Call.</p>
      <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
        <thead><tr><th>Gruppe</th><th class="n">n</th><th class="n">Treffer</th><th class="n">Welt</th></tr></thead>
        <tbody>
          {zeile("Deine eigenen Ideen", v.eigene_ideen)}
          {zeile("Calls, denen du gefolgt bist", v.gefolgt, `der Autor mit denselben Calls: ${pct(v.gefolgt.autor_dieselben_calls.mittel_relativ_welt)}`)}
          {zeile("Calls, die du ignoriert hast", v.ignoriert, "was der Call gebracht hätte")}
          {zeile("Alle Calls des Autors", v.autor_alle)}
        </tbody>
      </table></div>
      {v.lose.length > 0 && (
        <details class="mehr">
          <summary>Deine Käufe einzeln ({v.lose.length})</summary>
          <ul class="liste-schlicht">
            {v.lose.map((l) => (
              <li key={l.trade_id}>
                <div class="zeile"><span>{l.name || l.symbol}<span class="meta"> {datum(l.datum)}</span></span><Veraenderung x={l.relativ_welt} /></div>
                <div class="zeile meta">
                  <span>{l.art === "gefolgt" ? `gefolgt (${l.call_id})` : "eigene Idee"}</span>
                  <select aria-label={`Zuordnung für ${l.name || l.symbol}`} value={l.art} onChange={(e) => {
                    const w = (e.target as HTMLSelectElement).value as "gefolgt" | "eigene_idee" | "auto";
                    const cid = w === "gefolgt" ? (l.call_id || daten.calls.find((c) => c.symbol && l.symbol.startsWith(c.symbol.split(".")[0]))?.id || null) : null;
                    umstellen(l.trade_id, w, cid);
                  }}>
                    <option value="eigene_idee">eigene Idee</option><option value="gefolgt">gefolgt</option><option value="auto">automatisch</option>
                  </select>
                </div>
              </li>
            ))}
          </ul>
          {meldung && <p class="meta" role="status">{meldung}</p>}
        </details>
      )}
    </Klapp>
  );
}
