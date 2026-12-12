// Depot ohne KI, «Antwort zuerst»: oben eine Hauptzahl (Wert und Vorsprung gegen ein Schattendepot im Welt-ETF) mit dem
// Gewichtsband, darunter die Positionen als kompakte Zeilen (Antippen öffnet sie), dann Verlauf gegen Welt und Kern,
// Aufteilung nach Thema, Region, Währung, Art und Topf. Die Depot-Karte (Treemap) nur auf breiten Bildschirmen.
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, offen, useApp, type Ordervorschlag } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, kurs, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm } from "../diagramm.js";
import { DepotKarte } from "../karten.js";
import { Blatt, Gewichte, Hinweis, Kennzahl, Klapp, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
import type { Anfrage, CallVoll, Position } from "../typen.js";

type Sicht = "thema" | "region" | "waehrung" | "art" | "topf";
type Sort = "gewicht" | "gv" | "name";

export function Depot() {
  const { daten, order } = useApp();
  const d = depotVon(daten);
  const [sicht, setSicht] = useState<Sicht>("thema");
  const [sort, setSort] = useState<Sort>("gewicht");
  const [pos, setPos] = useState<Position | null>(null);
  const breit = useBreit();
  if (!d) return <Leer titel="Die Depot-Sicht entsteht nach dem nächsten Abendlauf.">Sie rechnet nach US-Börsenschluss aus den Saxo-Daten.</Leer>;
  const v = d.verlauf;
  const reihen = [
    { name: "Depot", punkte: v.depot.map((p) => ({ d: p.datum, v: p.index / 100 - 1 })) },
    { name: "Welt (gleiche Zahlungen)", punkte: v.welt.map((p) => ({ d: p.datum, v: p.wert / (v.welt[0]?.wert || 1) - 1 })) },
    { name: "Kern 2× USA", punkte: v.kern.map((p) => ({ d: p.datum, v: p.wert / (v.kern[0]?.wert || 1) - 1 })) },
  ];
  const liste = d.positionen.slice().sort((a, b) => sort === "name" ? a.name.localeCompare(b.name) : sort === "gv" ? b.gv_chf - a.gv_chf : Math.abs(b.engagement_chf) - Math.abs(a.engagement_chf));
  const gvChf = d.positionen.reduce((n, p) => n + (p.gv_chf || 0), 0);
  const maxGewicht = Math.max(0.0001, ...d.positionen.map((p) => Math.abs(p.gewicht || 0)));
  return (
    <div>
      <div class="seitentitel"><h1>Depot</h1><span class="meta">Saxo-Stand {datum(d.stand)}</span></div>
      <section class="depot-kopf" aria-label="Depot in einer Zahl">
        <span class="kapital">Depotwert mit Cash</span>
        <div class="depot-wert">{chf(d.depotwert_chf)}</div>
        <p class="depot-satz">{v.differenz_chf.welt == null ? "Der Vergleich mit dem Welt-ETF folgt nach dem nächsten Abendlauf."
          : <><Betrag x={v.differenz_chf.welt} /> gegen ein Schattendepot im Welt-ETF seit {datum(v.seit)}, offene Gewinne und Verluste <Betrag x={gvChf} />.</>}</p>
        <ul class="nebenzahlen">
          <li><span class="kapital">Engagement</span>{chf(d.engagement_chf)}</li>
          <li><span class="kapital">Hebel</span>{d.hebel == null ? "–" : d.hebel.toLocaleString("de-CH", { maximumFractionDigits: 2 }) + "×"}</li>
          <li><span class="kapital">Cash</span>{chf(d.cash_chf)} <span class="meta">{anteil(d.cash_quote)}</span></li>
        </ul>
        {breit ? <DepotKarte positionen={d.positionen} oeffnen={setPos} /> : <Gewichtsband positionen={d.positionen} cash={d.cash_quote} />}
      </section>

      <section class="abstand-gross" aria-labelledby="pos-titel">
        <div class="zeile"><h2 id="pos-titel" class="abschnitt-titel">Positionen</h2>
          <button class="knopf leise klein" onClick={() => order({ symbol: "", name: "" })}><Zeichen n="order" />Ordermaske</button></div>
        <Segmente<Sort> etikett="Positionen sortieren nach" wert={sort} setzen={setSort} optionen={[["gewicht", "Gewicht"], ["gv", "Gewinn/Verlust"], ["name", "Name"]]} />
        <ul class="positionen">
          {liste.map((p) => {
            const c = callZu(daten.calls, p);
            return (
              <li key={p.saxo}>
                <button class="pos-zeile" onClick={() => setPos(p)}>
                  <span class="pos-name"><b>{p.name}</b><span class="meta">{p.art}{p.hebel !== 1 ? ` ${p.hebel}×` : ""} · {p.thema}{c ? ` · ${c.id}` : ""}</span></span>
                  <span class="pos-gewicht"><span class="spur" aria-hidden="true"><span style={`width:${(Math.abs(p.gewicht || 0) / maxGewicht * 100).toFixed(1)}%`} /></span><span class="meta">{anteil(p.gewicht)}</span></span>
                  <span class="pos-wert meta">{chf(p.wert_chf)}</span>
                  <span class="pos-gv"><Betrag x={p.gv_chf} /><span class="meta">{p.gv_pct == null ? "" : <Veraenderung x={p.gv_pct / 100} />}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div class="raster zwei abstand-gross">
        <section class="karte" aria-label="Verlauf gegen Welt und Kern">
          <Diagramm titel={`Seit ${datum(v.seit)}, in CHF`} reihen={reihen} flaeche={[0, 1]}
            beschreibung="Zeitgewichtete Rendite des Depots gegen zwei Schattendepots mit denselben Ein- und Auszahlungen: Welt-ETF und Kern (2× MSCI USA)." />
          <p class="meta">Mehrwert gegenüber dem Schattendepot Welt {chfDiff(v.differenz_chf.welt)}, gegenüber dem Kern {chfDiff(v.differenz_chf.kern)}.</p>
        </section>
        <section class="karte" aria-labelledby="aufteilung">
          <div class="zeile"><h2 id="aufteilung" class="abschnitt-titel">Aufteilung</h2><span class="meta">{d.anzahl > 5 ? `Grösste 5: ${anteil(d.top5_gewicht)}` : `${d.anzahl} Positionen`}</span></div>
          <Segmente<Sicht> etikett="Aufteilung nach" wert={sicht} setzen={setSicht}
            optionen={[["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"], ["topf", "Topf"]]} />
          <div class="abstand-o"><Gewichte teile={d.nach[sicht]} beschriftung={`Gewichte nach ${sicht}`} /></div>
          <p class="meta">Gewicht = wirtschaftliches Engagement am Depotwert (CFD mit Engagement, gehebelte ETFs mal Hebel). Über 100 % schraffiert.</p>
        </section>
      </div>

      <Anfragen />
      {pos && <PositionBlatt p={pos} zu={() => setPos(null)} />}
    </div>
  );
}

/** Ein Band: jede Position mit ihrem Gewicht, dahinter das Cash. Über 100 % (Hebel) wird das Band gestaucht. */
function Gewichtsband({ positionen, cash }: { positionen: Position[]; cash: number | null }) {
  const teile = positionen.filter((p) => (p.gewicht || 0) > 0).sort((a, b) => (b.gewicht || 0) - (a.gewicht || 0));
  const summe = teile.reduce((n, p) => n + (p.gewicht || 0), 0), c = Math.max(0, cash || 0);
  const total = Math.max(1, summe + c);
  return (
    <figure class="gewichtsband">
      <div class="band" role="img" aria-label={`Engagement ${anteil(summe)} des Depots in ${teile.length} Positionen, Cash ${anteil(c)}.`}>
        {teile.map((p, i) => <span key={p.saxo} class={`b${i % 3}`} style={`width:${((p.gewicht || 0) / total * 100).toFixed(2)}%`} title={`${p.name}: ${anteil(p.gewicht)}`} />)}
        {c > 0 && <span class="cash" style={`width:${(c / total * 100).toFixed(2)}%`} title={`Cash: ${anteil(c)}`} />}
      </div>
      <figcaption class="meta"><span>Positionen {anteil(summe)}</span><span>Cash {anteil(c)}</span></figcaption>
    </figure>
  );
}

/** Breiter Bildschirm (Laptop): dort hat die Depot-Karte Platz, auf dem Handy das Band. */
function useBreit(): boolean {
  const q = "(min-width: 64rem)";
  const [b, setB] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setB(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  return b;
}

/** Franken mit Vorzeichen und Farbe (Gewinn/Verlust). */
function Betrag({ x }: { x: number | null | undefined }) {
  return <span class={x == null || Math.abs(x) < 0.5 ? undefined : x > 0 ? "zahl-plus" : "zahl-minus"}>{chfDiff(x)}</span>;
}

/** Call zum selben Titel wie eine Position (Yahoo-Symbol, sonst Saxo-Kürzel vor dem Doppelpunkt). */
function callZu(calls: CallVoll[], p: Position): CallVoll | undefined {
  const k = (x: string) => x.split(/[.:]/)[0].toUpperCase();
  return calls.slice().reverse().find((c) => p.yahoo ? c.symbol === p.yahoo : k(c.symbol) === k(p.saxo));
}

function PositionBlatt({ p, zu }: { p: Position; zu: () => void }) {
  const { daten, order, setzeDaten } = useApp();
  const [thema, setThema] = useState(p.thema);
  const [gespeichert, setGespeichert] = useState("");
  const c = callZu(daten.calls, p);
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
        <Kennzahl wert={chf(p.wert_chf)} etikett="Wert" zusatz={`${p.menge} Stück zu ${kurs(p.kurs, p.waehrung)}`} />
        <Kennzahl wert={<Betrag x={p.gv_chf} />} etikett="Gewinn/Verlust" zusatz={<>{p.gv_pct == null ? "" : <Veraenderung x={p.gv_pct / 100} />} Einstand {chf(p.einstand_chf)}</>} />
        <Kennzahl wert={anteil(p.gewicht)} etikett="Gewicht" zusatz={`Engagement ${chf(p.engagement_chf)}`} />
        <Kennzahl wert={p.seit ? datum(p.seit) : "–"} etikett="im Bestand seit" />
      </div>
      {p.seit && <p class="lese klein abstand-o">Seit dem ersten Kauf: Welt <Veraenderung x={p.welt_seit_kauf} />{p.benchmark ? <>, Thema {p.benchmark} <Veraenderung x={p.thema_seit_kauf} /></> : ""}.</p>}
      {c && <p class="abstand-o"><a href={`#/call/${c.id}`} onClick={zu}>Zum Call {c.id} der Redaktion ({c.art === "kauf" ? "Kauf" : "Warnung"}, {offen(c) ? "offen" : "abgeschlossen"})</a></p>}
      <label class="feld abstand-o">Thema dieser Position
        <input value={thema} onInput={(e) => setThema((e.target as HTMLInputElement).value)} maxLength={60} />
      </label>
      <div class="knopfreihe">
        <button class="knopf" onClick={() => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }}>Verkauf rechnen</button>
        <button class="knopf leise" onClick={speichern} disabled={!p.yahoo || thema === p.thema}>Thema speichern</button>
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
      <p class="meta">Rechnet mit dem Saxo-Kostenmodell ({m.version}). Die Order gibst du selbst bei Saxo ein.</p>
      <div class="felder">
        {!v.symbol && (
          <div class="reihe">
            <label class="feld">Symbol (Yahoo, z. B. NESN.SW)<input value={symbol} onInput={(e) => setSymbol((e.target as HTMLInputElement).value.trim().toUpperCase())} /></label>
            <button class="knopf leise" onClick={() => holen(symbol)} disabled={!symbol || laedt}>Kurs holen</button>
          </div>
        )}
        <Segmente<"kauf" | "verkauf"> etikett="Richtung" wert={richtung} setzen={setRichtung} optionen={[["kauf", "Kauf"], ["verkauf", "Verkauf"]]} />
        <Segmente<"betrag" | "stueck"> etikett="Eingabe als" wert={modus} setzen={setModus} optionen={[["betrag", "Betrag in CHF"], ["stueck", "Stückzahl"]]} />
        <div class="felder zwei">
          <label class="feld">{modus === "betrag" ? "Betrag in CHF" : "Stück"}
            <input inputMode="decimal" value={wert} onInput={(e) => setWert((e.target as HTMLInputElement).value.replace(",", "."))} />
          </label>
          <label class="feld">Preis je Stück ({w})
            <input inputMode="decimal" value={preis} onInput={(e) => setPreis((e.target as HTMLInputElement).value.replace(",", "."))} />
          </label>
        </div>
        {info && <p class="meta">Letzter Schluss {kurs(info.schluss, w)} am {datum(info.datum)}{fx && w !== "CHF" ? `, 1 ${w} = ${fx.toFixed(4)} CHF` : ""}. Kein Echtzeitkurs.</p>}
        {laedt && <p class="meta" role="status">Kurs wird geholt.</p>}
        {fehler && <Hinweis achtung>{fehler}</Hinweis>}
        {!fx && info && <Hinweis achtung>Für {w} fehlt ein Wechselkurs im Kostenmodell.</Hinweis>}
      </div>
      {t && t.stueck > 0 && (
        <div class="abstand-o">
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
          {t.hinweise.map((h, i) => <div key={i} class="abstand-o"><Hinweis achtung>{h}</Hinweis></div>)}
          <div class="knopfreihe"><button class="knopf" onClick={() => navigator.clipboard?.writeText(kopieText)}>Order kopieren</button></div>
        </div>
      )}
      {t && t.stueck === 0 && t.hinweise.map((h, i) => <div key={i} class="abstand-o"><Hinweis achtung>{h}</Hinweis></div>)}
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
  const inArbeit = daten.anfragen.filter((x) => x.status === "offen").length;
  return (
    <Klapp titel="Anfrage-Analyse" klasse="abstand-gross" vorschau={daten.anfragen.length ? `${daten.anfragen.length} ${daten.anfragen.length === 1 ? "Anfrage" : "Anfragen"}${inArbeit ? `, ${inArbeit} in Arbeit` : ""}` : "Einen Titel im Reinraum prüfen lassen"}>
      <p class="meta">Eine eigene Instanz prüft einen Titel im Reinraum: Sie erfährt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie.</p>
      <form onSubmit={stellen} class="reihe" aria-label="Anfrage stellen">
        <label class="feld"><span class="unsichtbar">Symbol</span><input placeholder="Symbol, z. B. NOVN.SW" value={symbol} onInput={(e) => setSymbol((e.target as HTMLInputElement).value)} /></label>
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
                  <button class="knopf-text" onClick={() => setOffenId(x.id)} disabled={x.status !== "fertig"}>
                    {x.name || x.symbol} <span class="meta">({x.symbol})</span></button>
                  <span>{x.status === "offen" ? <span class="meta">in Arbeit</span> : x.status === "fehler" ? <span class="meta">nicht möglich</span>
                    : <><span class="marke akzent">{({ kauf: "Kauf", warnung: "Warnung", neutral: "neutral" } as Record<string, string>)[x.prognose?.art || "neutral"]}</span> {st?.ergebnis && <Veraenderung x={st.ergebnis.relativ_welt} />}</>}</span>
                </div>
                <div class="meta">{x.status === "fertig" ? `fertig ${wann(x.beantwortet_at)}` : `gestellt ${wann(x.gestellt_at)}; Antwort mit der nächsten Auskunftsrunde`}</div>
              </li>
            );
          })}
        </ul>
      )}
      {a && <AnfrageBlatt a={a} zu={() => setOffenId(null)} />}
    </Klapp>
  );
}

function AnfrageBlatt({ a, zu }: { a: Anfrage; zu: () => void }) {
  const { daten } = useApp();
  const e = a.ergebnis || {}, p = a.prognose, st = daten.anfrage_stand[a.id];
  return (
    <Blatt titel={`Analyse: ${a.name || a.symbol}`} zu={zu}>
      <div class="entscheid"><span class={`entscheid-wort ${p?.art === "kauf" ? "ja" : "nein"}`}>{({ kauf: "Kauf", warnung: "Warnung", neutral: "Neutral" } as Record<string, string>)[p?.art || "neutral"]}</span>
        <span class="meta">bis {datum(p?.horizont_bis)}, Überzeugung {p?.ueberzeugung || "–"}, Fakten {p?.faktenlage || "–"}</span></div>
      {e.kurz && <p class="lead">{e.kurz}</p>}
      {st?.ergebnis && <p class="meta">Seit {datum(st.ergebnis.von)}: gegen die Welt <Veraenderung x={st.ergebnis.relativ_welt} />, Ergebnis {pct(st.ergebnis.netto_chf)}.</p>}
      {e.these && <><h3 class="abstand-o">These</h3><div class="lese klein">{e.these.split(/\n{2,}/).map((x, i) => <p key={i}>{x}</p>)}</div></>}
      {e.bewertung && <><h3>Bewertung</h3><p class="lese klein">{e.bewertung}</p></>}
      {e.risiken && <><h3>Risiken</h3><p class="lese klein">{e.risiken}</p></>}
      {(e.luecken || []).length > 0 && <><h3>Lücken</h3><ul class="lese klein">{e.luecken!.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {(e.quellen || []).length > 0 && <><h3>Quellen</h3><ol class="quellen">{e.quellen!.map((q, i) => <li key={i}><span class="nr">{i + 1}</span><div class="meta">{q.stufe && <span class={`stufe ${q.stufe}`}>Stufe {q.stufe}</span>} <a href={q.url} target="_blank" rel="noopener noreferrer">{q.titel || q.url}</a> {datum(q.datum)}</div></li>)}</ol></>}
    </Blatt>
  );
}
