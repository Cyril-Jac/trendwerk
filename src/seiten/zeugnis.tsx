// Zeugnis: Wie gut ist der Autor – gegen die Welt, nach Horizont, im Vierfeld, nach Überzeugung und Faktenlage,
// mit Halluzinations- und Lähmungsrate. Dazu «du gegen den Autor» und das Zeugnis der Anfrage-Analysen.
import { useState } from "preact/hooks";
import { useApp, zeugnis as zeugnisVon } from "../kontext.js";
import { zuordnungSetzen } from "../daten.js";
import { anteil, datum, pct } from "../format.js";
import { Hinweis, Kennzahl, Leer, Segmente, Veraenderung } from "../ui.js";
import type { Block, Vergleich, Zeugnis as Z } from "../typen.js";

export function Zeugnis() {
  const { daten } = useApp();
  const za = zeugnisVon(daten);
  const [teil, setTeil] = useState<"probe" | "offiziell">(za && za.offiziell.n_calls > 0 ? "offiziell" : "probe");
  const v = daten.stand.vergleich as Vergleich | undefined;
  const anf = daten.stand.zeugnis_anfragen as Z | undefined;
  if (!za) return <Leer titel="Das Zeugnis entsteht nach dem ersten Abendlauf.">Es misst jeden Call ab der nächsten Eröffnung nach seiner Veröffentlichung.</Leer>;
  const z = za[teil];
  return (
    <div class="spalte" style="max-width:52rem">
      <div class="seitentitel"><h1>Zeugnis</h1><span class="meta">Stand {datum(z.stand)}</span></div>
      <Segmente<"probe" | "offiziell"> etikett="Zeitraum" wert={teil} setzen={setTeil} optionen={[["offiziell", "Ab Statut 1.0"], ["probe", "Probebetrieb"]]} />
      <div style="margin-top:16px"><Autor z={z} /></div>
      <hr class="trenner" />
      <DuGegenAutor v={v} />
      <hr class="trenner" />
      <section aria-labelledby="anf-z">
        <h2 id="anf-z">Anfrage-Analysen</h2>
        {anf && anf.n_calls ? <BlockKarte z={anf} /> : <p class="meta">Noch keine gemessene Anfrage-Analyse.</p>}
      </section>
      <p class="meta" style="margin-top:28px">{za.methode}</p>
    </div>
  );
}

function Autor({ z }: { z: Z }) {
  if (!z.n_calls) return <Leer titel="Noch keine Calls in diesem Zeitraum.">Die Messung beginnt mit dem ersten Kauf oder der ersten Warnung.</Leer>;
  const q = z.qualitaet;
  return (
    <section aria-label="Bilanz des Autors">
      {z.zwischenstand && <Hinweis>Zwischenstand: Für ein Urteil braucht es mindestens {z.schwelle.geschlossen} abgeschlossene Calls und {z.schwelle.tage} Tage. Bisher {z.geschlossen.n} abgeschlossen, {z.tage} Tage.</Hinweis>}
      <div class="karte" style="margin-top:12px">
        <div class="kennzahlen">
          <Kennzahl gross wert={<Veraenderung x={z.alle.mittel_relativ_welt} />} etikett="im Mittel gegen die Welt, nach Kosten" />
          <Kennzahl wert={anteil(z.alle.trefferquote)} etikett={`Trefferquote (${z.alle.n} ausgeführt)`} />
          <Kennzahl wert={<Veraenderung x={z.alle.einsatzgewichtet_relativ_welt} />} etikett="nach Einsatz gewichtet" />
          <Kennzahl wert={`${z.n_calls}`} etikett={`Calls seit ${datum(z.seit)}`} />
        </div>
      </div>

      <h2 style="margin:28px 0 10px">Nach Horizont</h2>
      <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
        <caption>Vorsprung im Mittel gegen Welt und Thema. Horizonte: kaufen und halten ab Einstieg, vor Kosten; Ausstieg: nach Kosten.</caption>
        <thead><tr><th>Horizont</th><th class="n">n</th><th class="n">Treffer</th><th class="n">Welt</th><th class="n">Thema</th></tr></thead>
        <tbody>
          {Object.entries(z.horizonte).map(([h, b]) => <tr key={h}><td class="k">{h.replace("M", " Mt.")}</td><td class="n">{b.n}</td><td class="n">{anteil(b.trefferquote)}</td><td class="n"><Veraenderung x={b.mittel_relativ_welt} /></td><td class="n"><Veraenderung x={b.mittel_relativ_thema} /></td></tr>)}
          <tr><td class="k">Ausstieg</td><td class="n">{z.geschlossen.n}</td><td class="n">{anteil(z.geschlossen.trefferquote)}</td><td class="n"><Veraenderung x={z.geschlossen.mittel_relativ_welt} /></td><td class="n"><Veraenderung x={z.geschlossen.mittel_relativ_thema} /></td></tr>
        </tbody>
      </table></div>

      <h2 style="margin:28px 0 10px">Vierfeld</h2>
      <p class="meta" style="margin-top:-4px">Abgeschlossene Calls: Kurs gegen die Welt × Begründung laut Fahrplan (Urteil des Faktenprüfers).</p>
      <div class="vierfeld" role="table" aria-label="Vierfeld">
        <div role="row" style="display:contents"><span /><span class="kopf" role="columnheader">Begründung richtig</span><span class="kopf" role="columnheader">Begründung falsch</span></div>
        <div role="row" style="display:contents"><span class="seite" role="rowheader">Kurs richtig</span>
          <div class="zelle treffer" role="cell"><strong>{z.vierfeld.treffer}</strong>Treffer</div><div class="zelle" role="cell"><strong>{z.vierfeld.glueck}</strong>Glück</div></div>
        <div role="row" style="display:contents"><span class="seite" role="rowheader">Kurs falsch</span>
          <div class="zelle" role="cell"><strong>{z.vierfeld.pech}</strong>Pech</div><div class="zelle" role="cell"><strong>{z.vierfeld.fehler}</strong>Fehler</div></div>
      </div>
      {z.vierfeld.ohne_urteil > 0 && <p class="meta">{z.vierfeld.ohne_urteil} abgeschlossene Calls noch ohne Fahrplan-Urteil.</p>}

      <h2 style="margin:28px 0 10px">Kalibrierung</h2>
      <div class="raster zwei">
        <Kalibrierung titel="Nach Überzeugung" daten={z.nach_ueberzeugung} reihenfolge={["hoch", "mittel", "niedrig"]} />
        <Kalibrierung titel="Nach Faktenlage" daten={z.nach_faktenlage} reihenfolge={["belegt", "teilweise", "spekulation"]} />
      </div>
      <p class="meta">Gut kalibriert heisst: hohe Überzeugung hat öfter recht als niedrige.</p>

      <h2 style="margin:28px 0 10px">Handwerk</h2>
      <div class="karte"><div class="kennzahlen">
        <Kennzahl wert={anteil(q.halluzinationsrate)} etikett={`Halluzinationsrate (${q.aussagen_gestrichen} von ${q.aussagen_geprueft} Aussagen beanstandet)`} />
        <Kennzahl wert={anteil(q.laehmungsrate)} etikett={`Lähmungsrate (${q.haltungen_fehlend} von ${q.haltungen_noetig} Haltungen fehlen)`} />
        <Kennzahl wert={anteil(q.kandidat_klar_quote)} etikett="klares Ja oder Nein zum besten Kandidaten" />
        <Kennzahl wert={anteil(q.diesmal_nichts_quote)} etikett="Ausgaben mit «diesmal nichts»" />
      </div></div>
      {z.nicht_ausgefuehrt.n > 0 && <p class="meta" style="margin-top:12px">{z.nicht_ausgefuehrt.n} Calls nicht ausgeführt; ein Marktkauf hätte im Mittel {pct(z.nicht_ausgefuehrt.mittel_verpasst_relativ_welt)} gegen die Welt gebracht.</p>}
    </section>
  );
}

function Kalibrierung({ titel, daten, reihenfolge }: { titel: string; daten: Record<string, Block>; reihenfolge: string[] }) {
  return (
    <div class="karte">
      <h3 style="font-family:var(--sans);font-size:var(--t-ui);margin-bottom:12px">{titel}</h3>
      <table style="font-size:var(--t-meta)">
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
    <Kennzahl wert={z.zwischenstand ? "Zwischenstand" : "Urteil"} etikett="Aussagekraft" />
  </div></div>;
}

function DuGegenAutor({ v }: { v?: Vergleich }) {
  const { daten, setzeDaten } = useApp();
  const [meldung, setMeldung] = useState("");
  if (!v) return <section><h2>Du gegen den Autor</h2><p class="meta">Der Vergleich entsteht im nächsten Abendlauf.</p></section>;
  const zeile = (t: string, g: { n: number; mittel_relativ_welt: number | null; trefferquote: number | null }, extra?: string) => (
    <tr><td>{t}{extra && <div class="meta">{extra}</div>}</td><td class="n">{g.n}</td><td class="n">{anteil(g.trefferquote)}</td><td class="n"><Veraenderung x={g.mittel_relativ_welt} /></td></tr>
  );
  const umstellen = async (trade: string, art: "gefolgt" | "eigene_idee" | "auto", cid: string | null) => {
    try { await zuordnungSetzen(trade, art, cid); setMeldung("Gespeichert. Der Vergleich rechnet sich im nächsten Abendlauf neu."); setzeDaten((d) => d); }
    catch (e) { setMeldung(`Nicht gespeichert: ${(e as Error).message}`); }
  };
  return (
    <section aria-labelledby="dga">
      <h2 id="dga">Du gegen den Autor</h2>
      <p class="meta" style="margin-top:4px">Deine Käufe seit {datum(v.seit)} gegen den Welt-ETF über dasselbe Zeitfenster, mit Saxo-Beträgen. Gefolgt heisst: Kauf desselben Titels innert 14 Tagen nach einem Call.</p>
      <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar" style="margin-top:12px"><table>
        <thead><tr><th>Gruppe</th><th class="n">n</th><th class="n">Treffer</th><th class="n">Welt</th></tr></thead>
        <tbody>
          {zeile("Deine eigenen Ideen", v.eigene_ideen)}
          {zeile("Calls, denen du gefolgt bist", v.gefolgt, `der Autor mit denselben Calls: ${pct(v.gefolgt.autor_dieselben_calls.mittel_relativ_welt)}`)}
          {zeile("Calls, die du ignoriert hast", v.ignoriert, "was der Call gebracht hätte")}
          {zeile("Alle Calls des Autors", v.autor_alle)}
        </tbody>
      </table></div>
      {v.lose.length > 0 && (
        <details class="mehr" style="margin-top:8px">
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
    </section>
  );
}
