// Depot ohne KI: Wert, Engagement und Hebel, Verlauf gegen Welt und Kern (Schattendepots mit denselben Ein- und Auszahlungen),
// Aufteilung nach Thema, Region, Währung, Art und Topf, Positionen, Ordermaske und Anfrage-Analysen.
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, useApp, type Ordervorschlag } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, kurs, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm } from "../diagramm.js";
import { Blatt, Gewichte, Hinweis, Kennzahl, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
import type { Anfrage, Position } from "../typen.js";

type Sicht = "thema" | "region" | "waehrung" | "art" | "topf";
type Sort = "gewicht" | "gv" | "name";

export function Depot() {
  const { daten, order } = useApp();
  const d = depotVon(daten);
  const [sicht, setSicht] = useState<Sicht>("thema");
  const [sort, setSort] = useState<Sort>("gewicht");
  const [pos, setPos] = useState<Position | null>(null);
  if (!d) return <Leer titel="Die Depot-Sicht entsteht nach dem nächsten Abendlauf.">Sie rechnet nach US-Börsenschluss aus den Saxo-Daten.</Leer>;
  const v = d.verlauf;
  const reihen = [
    { name: "Depot", punkte: v.depot.map((p) => ({ d: p.datum, v: p.index / 100 - 1 })) },
    { name: "Welt (gleiche Zahlungen)", punkte: v.welt.map((p) => ({ d: p.datum, v: p.wert / (v.welt[0]?.wert || 1) - 1 })) },
    { name: "Kern 2× USA", punkte: v.kern.map((p) => ({ d: p.datum, v: p.wert / (v.kern[0]?.wert || 1) - 1 })) },
  ];
  const liste = d.positionen.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "gv" ? (b.gv_pct ?? -1e9) - (a.gv_pct ?? -1e9) : Math.abs(b.engagement_chf) - Math.abs(a.engagement_chf));
  const th = (s: Sort, t: string, n = true) => (
    <th class={n ? "n" : ""} aria-sort={sort === s ? "descending" : "none"}><button onClick={() => setSort(s)}>{t}{sort === s ? " ▾" : ""}</button></th>
  );
  return (
    <div>
      <div class="seitentitel"><h1>Depot</h1><span class="meta">Saxo-Stand {datum(d.stand)}</span></div>
      <section class="karte">
        <div class="kennzahlen">
          <Kennzahl gross wert={chf(d.depotwert_chf)} etikett="Depotwert mit Cash" />
          <Kennzahl wert={chf(d.engagement_chf)} etikett="wirtschaftliches Engagement" />
          <Kennzahl wert={d.hebel == null ? "–" : `${d.hebel.toLocaleString("de-CH", { maximumFractionDigits: 2 })}×`} etikett="Hebel (Engagement / Depotwert)" />
          <Kennzahl wert={anteil(d.cash_quote)} etikett={`Cash ${chf(d.cash_chf)}`} />
        </div>
      </section>

      <div class="raster zwei" style="margin-top:12px">
        <section class="karte" aria-label="Verlauf gegen Welt und Kern">
          <Diagramm titel={`Seit ${datum(v.seit)}, in CHF`} reihen={reihen}
            beschreibung="Zeitgewichtete Rendite des Depots gegen zwei Schattendepots mit denselben Ein- und Auszahlungen: Welt-ETF und Kern (2× MSCI USA)." />
          <p class="meta" style="margin:10px 0 0">Mehrwert gegenüber dem Schattendepot Welt {chfDiff(v.differenz_chf.welt)}, gegenüber dem Kern {chfDiff(v.differenz_chf.kern)}.</p>
        </section>
        <section class="karte" aria-labelledby="aufteilung">
          <div class="zeile" style="margin-bottom:12px"><h2 id="aufteilung" style="font-size:var(--t-h3)">Aufteilung</h2><span class="meta">Top 5: {anteil(d.top5_gewicht)}</span></div>
          <Segmente<Sicht> etikett="Aufteilung nach" wert={sicht} setzen={setSicht}
            optionen={[["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"], ["topf", "Topf"]]} />
          <div style="margin-top:14px"><Gewichte teile={d.nach[sicht]} beschriftung={`Gewichte nach ${sicht}`} /></div>
          <p class="meta" style="margin:12px 0 0">Gewicht = wirtschaftliches Engagement am Depotwert (CFD mit Engagement, gehebelte ETFs mal Hebel). Über 100 % schraffiert.</p>
        </section>
      </div>

      <section style="margin-top:24px" aria-labelledby="pos-titel">
        <div class="zeile" style="margin-bottom:10px"><h2 id="pos-titel" style="font-size:var(--t-h3)">Positionen</h2>
          <button class="knopf leise" onClick={() => order({ symbol: "", name: "" })}><Zeichen n="order" />Ordermaske</button></div>
        <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table>
          <caption class="unsichtbar">Positionen mit Gewicht und Gewinn oder Verlust</caption>
          <thead><tr>{th("name", "Position", false)}{th("gewicht", "Gewicht")}<th class="n">Wert</th>{th("gv", "G/V")}</tr></thead>
          <tbody>{liste.map((p) => (
            <tr key={p.saxo}>
              <td><button class="knopf-text" style="background:none;border:0;padding:0;color:var(--akzent);text-align:left;cursor:pointer;font:inherit;min-height:24px" onClick={() => setPos(p)}>{p.name}</button>
                <div class="meta">{p.art}{p.hebel !== 1 ? `, ${p.hebel}×` : ""}, {p.thema}</div></td>
              <td class="n">{anteil(p.gewicht)}</td>
              <td class="n">{chf(p.wert_chf)}</td>
              <td class="n">{p.gv_pct == null ? chf(p.gv_chf) : <Veraenderung x={p.gv_pct / 100} />}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>

      <Anfragen />
      {pos && <PositionBlatt p={pos} zu={() => setPos(null)} />}
    </div>
  );
}

function PositionBlatt({ p, zu }: { p: Position; zu: () => void }) {
  const { order, setzeDaten } = useApp();
  const [thema, setThema] = useState(p.thema);
  const [gespeichert, setGespeichert] = useState("");
  const speichern = async () => {
    if (!p.yahoo) return;
    try {
      await instrumentSetzen(p.yahoo, { thema });
      setzeDaten((d) => d);
      setGespeichert("Gespeichert. Die Aufteilung rechnet sich im nächsten Abendlauf neu.");
    } catch (e) { setGespeichert(`Nicht gespeichert: ${(e as Error).message}`); }
  };
  return (
    <Blatt titel={p.name} zu={zu}>
      <div class="kennzahlen">
        <Kennzahl wert={chf(p.wert_chf)} etikett={`${p.menge} Stück zu ${kurs(p.kurs, p.waehrung)}`} />
        <Kennzahl wert={anteil(p.gewicht)} etikett={`Gewicht, Engagement ${chf(p.engagement_chf)}`} />
        <Kennzahl wert={p.gv_pct == null ? chf(p.gv_chf) : <Veraenderung x={p.gv_pct / 100} />} etikett={`G/V, Einstand ${chf(p.einstand_chf)}`} />
        <Kennzahl wert={p.seit ? datum(p.seit) : "–"} etikett="im Bestand seit" />
      </div>
      {p.seit && <p class="lese" style="font-size:1rem;margin-top:16px">Seit dem ersten Kauf: Welt <Veraenderung x={p.welt_seit_kauf} />{p.benchmark ? <>, Thema {p.benchmark} <Veraenderung x={p.thema_seit_kauf} /></> : ""}.</p>}
      <label class="feld" style="margin-top:12px">Thema dieser Position
        <input value={thema} onInput={(e) => setThema((e.target as HTMLInputElement).value)} maxLength={60} />
      </label>
      <div class="knopfreihe">
        <button class="knopf leise" onClick={speichern} disabled={!p.yahoo || thema === p.thema}>Thema speichern</button>
        <button class="knopf" onClick={() => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }}>Verkauf rechnen</button>
      </div>
      {gespeichert && <p class="meta" role="status">{gespeichert}</p>}
    </Blatt>
  );
}

// ------------------------------------------------------------------ Ordermaske
export function OrderBlatt({ v, zu }: { v: Ordervorschlag; zu: () => void }) {
  const { daten } = useApp();
  const d = depotVon(daten), m = kostenmodell(daten);
  const einsatz = (daten.einstellungen.einsatz_chf as Record<string, number>) || {};
  const [symbol, setSymbol] = useState(v.symbol);
  const [richtung, setRichtung] = useState<"kauf" | "verkauf">(v.richtung || "kauf");
  const [modus, setModus] = useState<"betrag" | "stueck">("betrag");
  const [wert, setWert] = useState<string>(String(v.einsatz && einsatz[v.einsatz] ? einsatz[v.einsatz] : ""));
  const [preis, setPreis] = useState<string>(v.limit ? String(v.limit) : "");
  const [info, setInfo] = useState<{ waehrung: string; datum: string; schluss: number } | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState("");
  const holen = async (s: string) => {
    if (!s) return;
    setLaedt(true); setFehler("");
    try {
      const ab = new Date(Date.now() - 20 * 86400000).toISOString().slice(0, 10);
      const k = (await kurseLaden([s], ab))[s] || [];
      const z = k[k.length - 1];
      if (!z) { setInfo(null); setFehler(`Für ${s} liegen keine Kurse im Archiv. Kurse kommen mit dem nächsten Abendlauf, sobald das Symbol in einem Call, einer Anfrage oder im Depot vorkommt.`); }
      else { setInfo({ waehrung: z.waehrung || v.waehrung || "CHF", datum: z.datum, schluss: z.schluss }); if (!preis) setPreis(String(z.schluss)); }
    } catch (e) { setFehler((e as Error).message); } finally { setLaedt(false); }
  };
  useEffect(() => { if (v.symbol) holen(v.symbol); }, []);
  const w = info?.waehrung || v.waehrung || "CHF";
  const t = info ? ticket({ richtung, modus, wert: Number(wert), kurs: Number(preis), waehrung: w, saxo: v.saxo || symbol, thema: v.thema }, m, d) : null;
  const fx = fxKurs(m, w);
  const kopieText = t ? `${richtung === "kauf" ? "Kauf" : "Verkauf"} ${t.stueck} × ${symbol} zu ${kurs(Number(preis), w)}` : "";
  return (
    <Blatt titel={v.name ? `Order: ${v.name}` : "Ordermaske"} zu={zu}>
      <p class="meta" style="margin-top:0">Rechnet mit dem Saxo-Kostenmodell ({m.version}). Die Order gibst du selbst bei Saxo ein.</p>
      <div style="display:grid;gap:12px">
        {!v.symbol && (
          <label class="feld">Symbol (Yahoo, z. B. NESN.SW)
            <span style="display:flex;gap:8px"><input value={symbol} onInput={(e) => setSymbol((e.target as HTMLInputElement).value.trim().toUpperCase())} style="flex:1" />
              <button class="knopf leise" onClick={() => holen(symbol)} disabled={!symbol || laedt}>Kurs holen</button></span>
          </label>
        )}
        <Segmente<"kauf" | "verkauf"> etikett="Richtung" wert={richtung} setzen={setRichtung} optionen={[["kauf", "Kauf"], ["verkauf", "Verkauf"]]} />
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <label class="feld">{modus === "betrag" ? "Betrag in CHF" : "Stück"}
            <input inputMode="decimal" value={wert} onInput={(e) => setWert((e.target as HTMLInputElement).value.replace(",", "."))} />
          </label>
          <label class="feld">Preis je Stück ({w})
            <input inputMode="decimal" value={preis} onInput={(e) => setPreis((e.target as HTMLInputElement).value.replace(",", "."))} />
          </label>
        </div>
        <Segmente<"betrag" | "stueck"> etikett="Eingabe als" wert={modus} setzen={setModus} optionen={[["betrag", "Betrag"], ["stueck", "Stück"]]} />
        {info && <p class="meta" style="margin:0">Letzter Schluss {kurs(info.schluss, w)} am {datum(info.datum)}{fx && w !== "CHF" ? `, 1 ${w} = ${fx.toFixed(4)} CHF` : ""}. Kein Echtzeitkurs.</p>}
        {laedt && <p class="meta" role="status">Kurs wird geholt.</p>}
        {fehler && <Hinweis achtung>{fehler}</Hinweis>}
        {!fx && info && <Hinweis achtung>Für {w} fehlt ein Wechselkurs im Kostenmodell.</Hinweis>}
      </div>
      {t && t.stueck > 0 && (
        <div style="margin-top:16px">
          <div class="tabelle-huelle" tabIndex={0} role="region" aria-label="Tabelle, seitlich verschiebbar"><table class="kompakt">
            <caption class="unsichtbar">Stückzahl, Kosten und neue Gewichte der Order</caption>
            <tbody>
              <tr><th>Stück</th><td class="n"><strong>{t.stueck}</strong></td></tr>
              <tr><th>Kurswert</th><td class="n">{kurs(t.kurswert, w)}{w !== "CHF" && <><br />{chf(t.kurswertChf, 2)}</>}</td></tr>
              <tr><th>Kommission{t.kosten.mindestgebuehr ? " (Mindestgebühr)" : ""}</th><td class="n">{chf(t.kosten.kommission, 2)}</td></tr>
              <tr><th>Umsatzabgabe</th><td class="n">{chf(t.kosten.stempel, 2)}</td></tr>
              {t.kosten.wechsel > 0 && <tr><th>Währungswechsel</th><td class="n">{chf(t.kosten.wechsel, 2)}</td></tr>}
              <tr><th>{richtung === "kauf" ? "Belastung total" : "Gutschrift total"}</th><td class="n"><strong>{chf(t.totalChf, 2)}</strong></td></tr>
              {d && <tr><th>Cash danach</th><td class="n">{chf(t.cashNachher)}</td></tr>}
              {d && <tr><th>Gewicht der Position</th><td class="n">{anteil(t.gewichtVorher)} auf {anteil(t.gewichtNachher)}</td></tr>}
              {d && t.themaVorher != null && <tr><th>Gewicht des Themas</th><td class="n">{anteil(t.themaVorher)} auf {anteil(t.themaNachher)}</td></tr>}
            </tbody>
          </table></div>
          {t.hinweise.map((h, i) => <div key={i} style="margin-top:8px"><Hinweis achtung>{h}</Hinweis></div>)}
          <div class="knopfreihe"><button class="knopf" onClick={() => navigator.clipboard?.writeText(kopieText)}>Order kopieren</button></div>
        </div>
      )}
      {t && t.stueck === 0 && t.hinweise.map((h, i) => <div key={i} style="margin-top:12px"><Hinweis achtung>{h}</Hinweis></div>)}
    </Blatt>
  );
}

// ------------------------------------------------------------------ Anfrage-Analysen (Reinraum)
function Anfragen() {
  const { daten, setzeDaten } = useApp();
  const [symbol, setSymbol] = useState("");
  const [fehler, setFehler] = useState("");
  const [offenId, setOffenId] = useState<string | null>(null);
  const stellen = async (e: Event) => {
    e.preventDefault();
    const s = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9^=.\-]{1,24}$/.test(s)) { setFehler("Bitte ein Yahoo-Symbol, z. B. NESN.SW, SAP.DE oder MSFT."); return; }
    try {
      const a = await anfrageStellen(s, null);
      setzeDaten((d) => ({ ...d, anfragen: [a, ...d.anfragen] }));
      setSymbol(""); setFehler("");
    } catch (x) { setFehler((x as Error).message); }
  };
  const a = daten.anfragen.find((x) => x.id === offenId) || null;
  return (
    <section style="margin-top:32px" aria-labelledby="anfr">
      <h2 id="anfr" style="font-size:var(--t-h3)">Anfrage-Analyse</h2>
      <p class="meta" style="margin-top:4px">Eine eigene Instanz prüft einen Titel im Reinraum: Sie erfährt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie.</p>
      <form onSubmit={stellen} style="display:flex;gap:8px;margin:12px 0" aria-label="Anfrage stellen">
        <label class="feld" style="flex:1"><span class="unsichtbar">Symbol</span><input placeholder="Symbol, z. B. NOVN.SW" value={symbol} onInput={(e) => setSymbol((e.target as HTMLInputElement).value)} /></label>
        <button class="knopf" type="submit">Anfragen</button>
      </form>
      {fehler && <p class="fehler-text" role="alert">{fehler}</p>}
      {daten.anfragen.length > 0 && (
        <ul class="liste-schlicht">
          {daten.anfragen.map((x) => {
            const st = daten.anfrage_stand[x.id];
            return (
              <li key={x.id}>
                <div class="zeile">
                  <button style="background:none;border:0;padding:0;font:inherit;color:var(--akzent);cursor:pointer;min-height:24px" onClick={() => setOffenId(x.id)} disabled={x.status !== "fertig"}>
                    {x.name || x.symbol} <span class="meta">({x.symbol})</span></button>
                  <span>{x.status === "offen" ? <span class="meta">in Arbeit</span> : x.status === "fehler" ? <span class="meta">nicht möglich</span>
                    : <><span class="marke">{({ kauf: "Kauf", warnung: "Warnung", neutral: "neutral" } as Record<string, string>)[x.prognose?.art || "neutral"]}</span> {st?.ergebnis && <Veraenderung x={st.ergebnis.relativ_welt} />}</>}</span>
                </div>
                <div class="meta">{x.status === "fertig" ? `fertig ${wann(x.beantwortet_at)}` : `gestellt ${wann(x.gestellt_at)}; Antwort mit der nächsten Auskunftsrunde`}</div>
              </li>
            );
          })}
        </ul>
      )}
      {a && <AnfrageBlatt a={a} zu={() => setOffenId(null)} />}
    </section>
  );
}

function AnfrageBlatt({ a, zu }: { a: Anfrage; zu: () => void }) {
  const { daten } = useApp();
  const e = a.ergebnis || {}, p = a.prognose, st = daten.anfrage_stand[a.id];
  return (
    <Blatt titel={`Analyse: ${a.name || a.symbol}`} zu={zu}>
      <div class="entscheid"><span class={`entscheid-wort ${p?.art === "kauf" ? "ja" : "nein"}`}>{({ kauf: "Kauf", warnung: "Warnung", neutral: "Neutral" } as Record<string, string>)[p?.art || "neutral"]}</span>
        <span class="meta">bis {datum(p?.horizont_bis)}, Überzeugung {p?.ueberzeugung || "–"}, Fakten {p?.faktenlage || "–"}</span></div>
      {e.kurz && <p class="lead" style="margin-top:0">{e.kurz}</p>}
      {st?.ergebnis && <p class="meta">Seit {datum(st.ergebnis.von)}: gegen die Welt <Veraenderung x={st.ergebnis.relativ_welt} />, Ergebnis {pct(st.ergebnis.netto_chf)}.</p>}
      {e.these && <><h3 style="margin-top:16px">These</h3><div class="lese" style="font-size:1rem">{e.these.split(/\n{2,}/).map((x, i) => <p key={i}>{x}</p>)}</div></>}
      {e.bewertung && <><h3>Bewertung</h3><p class="lese" style="font-size:1rem">{e.bewertung}</p></>}
      {e.risiken && <><h3>Risiken</h3><p class="lese" style="font-size:1rem">{e.risiken}</p></>}
      {(e.luecken || []).length > 0 && <><h3>Lücken</h3><ul class="lese" style="font-size:1rem">{e.luecken!.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {(e.quellen || []).length > 0 && <><h3>Quellen</h3><ol class="quellen">{e.quellen!.map((q, i) => <li key={i}><span class="nr">{i + 1}</span><div class="meta">{q.stufe && <span class={`stufe ${q.stufe}`}>Stufe {q.stufe}</span>} <a href={q.url} target="_blank" rel="noopener noreferrer">{q.titel || q.url}</a> {datum(q.datum)}</div></li>)}</ol></>}
    </Blatt>
  );
}
