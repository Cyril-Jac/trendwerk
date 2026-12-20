// Depot ohne KI, aufgebaut wie die Depotseite verbreiteter Broker- und Tracker-Apps (Trade Republic, Saxo, Parqet):
// oben der Depotwert mit der Veränderung des letzten Tages, Gewinn/Verlust seit Kauf und Cash, darunter die
// Wertentwicklung gegen das Schattendepot Welt mit Zeiträumen, die Positionen (eine Zeile je Titel, umschaltbare Zahl:
// Tag, seit Kauf, Gewicht) samt Cash, dann die Aufteilung. Am Laptop stehen alle Spalten nebeneinander, mit Mini-Chart.
import { useEffect, useState } from "preact/hooks";
import { depot as depotVon, kostenmodell, offen, useApp, type Ordervorschlag } from "../kontext.js";
import { anfrageStellen, instrumentSetzen, kurse as kurseLaden } from "../daten.js";
import { anteil, chf, chfDiff, datum, datumLang, kurs, kurzName, marktName, pct, wann } from "../format.js";
import { fxKurs, ticket } from "../rechnen.js";
import { Diagramm, Kurschart, type Marke, type Stufe } from "../diagramm.js";
import { Blatt, Hinweis, Kennzahl, Klapp, Leer, Segmente, Veraenderung, Zeichen } from "../ui.js";
import { anteileNach, anteilAmDepot, aufteilung, bereich, depotTag, gvSumme, gvVon, tagPosition, ZEITRAEUME, type GvSumme, type Tag, type Zeitraum } from "../depotrechnen.js";
import { erwaehnungen } from "../erwaehnung.js";
import type { Anfrage, Bilanz, CallVoll, Daten, DepotAnalyse, Insider, Kurszeile, Position, Rueckschau, Zeugnis, Zerlegung } from "../typen.js";

type Sicht = "thema" | "region" | "waehrung" | "art";
type Zeige = "tag" | "seit" | "gewicht";
interface Zeile { p: Position; tag: Tag | null; spark: number[] | null }

const fxSymbol = (w?: string | null) => (!w || w.toUpperCase() === "CHF" ? null : `${w.toUpperCase()}CHF=X`);
const tageZurueck = (iso: string | null, n: number) => new Date(Date.parse((iso || new Date().toISOString().slice(0, 10)) + "T12:00:00Z") - n * 864e5).toISOString().slice(0, 10);

/** Kurse der Positionen und Wechselkurse der letzten Wochen: für Tagesveränderung und Mini-Charts. */
async function depotKurse(d: DepotAnalyse): Promise<Record<string, Kurszeile[]>> {
  const sym = [...new Set([...d.positionen.map((p) => p.yahoo).filter(Boolean) as string[], ...d.positionen.map((p) => fxSymbol(p.waehrung)).filter(Boolean) as string[]])];
  return sym.length ? kurseLaden(sym, tageZurueck(d.stand, 45)) : {};
}

/** Positionen mit Tagesveränderung und Mini-Chart (null, solange die Kurse laden), nach Wert sortiert. */
export function useDepotZeilen(d: DepotAnalyse | null): Zeile[] | null {
  const [k, setK] = useState<Record<string, Kurszeile[]> | null>(null);
  useEffect(() => { if (d) depotKurse(d).then(setK).catch(() => setK({})); }, [d?.berechnet]);
  if (!d || !k) return null;
  return d.positionen.slice().sort((x, y) => y.wert_chf - x.wert_chf).map((p) => {
    const z = p.yahoo ? (k[p.yahoo] || []).filter((x) => !d.stand || x.datum <= d.stand) : [];
    const fx = fxSymbol(p.waehrung);
    return { p, tag: tagPosition(p, z, fx ? k[fx] || null : null, d.stand), spark: z.length > 2 ? z.slice(-23).map((x) => x.schluss) : null };
  });
}

/** Wirkung von Hebel und CFD: wie viel Markt das Depot bewegt, gemessen an seinem Wert. */
export function hebelSatz(d: DepotAnalyse): string | null {
  if (!d.engagement_chf || !d.depotwert_chf || d.engagement_chf / d.depotwert_chf < 1.05) return null;
  return `Mit Hebel und CFD bewegt dein Depot ${chf(d.engagement_chf)} Markt, ${(d.engagement_chf / d.depotwert_chf).toLocaleString("de-CH", { maximumFractionDigits: 1 })}-mal seinen Wert.`;
}

export function Depot({ offen: offenSaxo }: { offen?: string } = {}) {
  const { daten, order } = useApp();
  const d = depotVon(daten);
  const [sicht, setSicht] = useState<Sicht>("thema");
  const [zeige, setZeige] = useState<Zeige>("tag");
  const [zr, setZr] = useState<Zeitraum>("1M");
  const [pos, setPos] = useState<Position | null>(() => (offenSaxo && d?.positionen.find((p) => p.saxo === offenSaxo)) || null);
  const [gvOffen, setGvOffen] = useState(false);
  const [rueckOffen, setRueckOffen] = useState(false);
  const geladen = useDepotZeilen(d);
  if (!d) return <Leer titel="Die Depot-Sicht entsteht nach dem nächsten Abendlauf.">Sie rechnet nach US-Börsenschluss aus den Saxo-Daten.</Leer>;
  const v = d.verlauf, b = bereich(v, zr);
  const zeilen: Zeile[] = geladen || d.positionen.slice().sort((x, y) => y.wert_chf - x.wert_chf).map((p) => ({ p, tag: null, spark: null }));
  const lt = geladen ? depotTag(geladen) : null;
  const gs = gvSumme(d.positionen);
  const tagDatum = lt?.datum || d.stand;
  const schliessen = () => { setPos(null); if (location.hash.startsWith("#/depot/")) history.replaceState(null, "", "#/depot"); };
  const zrText = zr === "MAX" ? `seit ${datum(b?.ab, (b?.ab || "").slice(0, 4) !== (b?.bis || "").slice(0, 4))}` : zr === "YTD" ? "seit Jahresbeginn" : `in ${ZEITRAEUME.find((x) => x[0] === zr)![1].replace("W", " Woche").replace("1M", "1 Monat").replace("3M", "3 Monaten")}`;
  return (
    <div class="depot">
      <div class="seitentitel"><h1>Depot</h1><span class="meta">Saxo, {datum(d.stand, false)}</span></div>

      <div class="depot-oben">
        <section class="depot-kopf" aria-label="Depotwert">
          <span class="kapital">Wert mit Cash</span>
          <div class="depot-wert">{chf(d.kontowert_chf ?? d.depotwert_chf)}</div>
          {lt && <p class="depot-tag"><Betrag x={lt.chf} /> <Veraenderung x={lt.pct} /> <span class="meta">am {datumLang(lt.datum).replace(/ \d{4}$/, "")}</span></p>}
          <ul class="nebenzahlen">
            <li><span class="kapital">Gewinn/Verlust seit Kauf</span>
              <button type="button" class="gv-knopf" aria-haspopup="dialog" aria-label={`Gewinn/Verlust seit Kauf ${chfDiff(gs.total)}, aufschlüsseln`} onClick={() => setGvOffen(true)}><Betrag x={gs.total} /><span class="gv-mehr" aria-hidden="true" /></button></li>
            {d.rueckschau?.gewinn_chf != null && <li><span class="kapital">Seit Eröffnung</span>
              <button type="button" class="gv-knopf" aria-haspopup="dialog" aria-label={`Gewinn/Verlust seit Eröffnung ${chfDiff(d.rueckschau.gewinn_chf)}, Rückschau öffnen`} onClick={() => setRueckOffen(true)}><Betrag x={d.rueckschau.gewinn_chf} /><span class="gv-mehr" aria-hidden="true" /></button>
              <span class="meta">auf {chf(d.rueckschau.einzahlungen_chf)} eingezahlt</span></li>}
            <li><span class="kapital">Cash</span>{chf(d.cash_chf)}</li>
          </ul>
        </section>

        <section class="depot-verlauf" aria-label="Wertentwicklung gegen die Welt">
          {b ? <>
            <p class="verlauf-satz">{b.vorsprungChf != null
              ? <>{b.vorsprungChf >= 0 ? "Vorsprung" : "Rückstand"} gegen die Welt {zrText}: <Betrag x={b.vorsprungChf} /></>
              : <>Depot <Veraenderung x={b.rendite.depot} /> {zrText}</>}</p>
            <Diagramm key={zr} titel={`Seit ${datum(b.ab)}, zeitgewichtet in CHF`} flaeche={[0, 1]}
              reihen={[{ name: "Depot", punkte: b.depot }, { name: "Welt", punkte: b.welt }]}
              beschreibung="Zeitgewichtete Rendite des Depots gegen ein Schattendepot im Welt-ETF mit denselben Ein- und Auszahlungen." />
            <Segmente<Zeitraum> etikett="Zeitraum" wert={zr} setzen={setZr} optionen={ZEITRAEUME.map(([w, t]) => [w, t] as [Zeitraum, string])} />
          </> : <p class="meta">Die Wertentwicklung erscheint, sobald der Verlauf zwei Tage hat.</p>}
        </section>
      </div>

      <section class="abstand-gross" aria-labelledby="pos-titel">
        <div class="zeile"><h2 id="pos-titel" class="abschnitt-titel">Positionen <span class="meta">{d.anzahl}</span></h2>
          <button class="knopf leise klein" onClick={() => order({ symbol: "", name: "" })}><Zeichen n="order" />Ordermaske</button></div>
        <div class="nur-handy"><Segmente<Zeige> etikett="Zahl je Position" wert={zeige} setzen={setZeige}
          optionen={[["tag", `Tag${tagDatum ? `, ${datum(tagDatum, false)}` : ""}`], ["seit", "Seit Kauf"], ["gewicht", "Anteil"]]} /></div>
        <div class="pos-kopf kapital" aria-hidden="true"><span>Position</span><span>1 Monat</span><span>Wert</span><span>Tag</span><span>Seit Kauf</span><span>Anteil</span></div>
        <ul class={`positionen zeige-${zeige}`}>
          {zeilen.map(({ p, tag, spark }) => {
            const c = callZu(daten.calls, p);
            return (
              <li key={p.saxo}>
                <button class="pos-zeile" onClick={() => setPos(p)}>
                  <span class="pos-name"><b title={p.name}>{kurzName(p.name)}</b><span class="meta">{p.thema}{p.art === "CFD" ? ", CFD" : ""}{c ? ", Call der Redaktion" : ""}</span></span>
                  <Spark werte={spark} />
                  <span class="pos-wert">{chf(p.wert_chf)}</span>
                  <span class="pos-zahl tag"><Betrag x={tag?.chf} /><span class="meta">{tag ? <Veraenderung x={tag.pct} /> : geladen ? "kein Kurs" : "…"}</span></span>
                  <span class="pos-zahl seit"><Betrag x={gvVon(p).chf} /><span class="meta">{gvVon(p).pct == null ? "–" : <Veraenderung x={gvVon(p).pct} />}</span></span>
                  <span class="pos-zahl gewicht">{p.art === "CFD"
                    ? <><span>CFD</span><span class="meta">bewegt {chf(p.engagement_chf)}</span></>
                    : <><span>{anteil(anteilAmDepot(p, d.depotwert_chf))}</span><span class="meta">{p.hebel > 1 ? `Hebel ${p.hebel}×` : chf(p.wert_chf)}</span></>}</span>
                </button>
              </li>
            );
          })}
          <li class="cash-zeile">
            <span class="pos-name"><b>Cash</b><span class="meta">verfügbar bei Saxo</span></span>
            <span class="spark" aria-hidden="true" />
            <span class="pos-wert">{chf(d.cash_chf)}</span>
            <span class="pos-zahl tag"><span class="cash-betrag">{chf(d.cash_chf)}</span><span class="cash-strich meta">–</span></span>
            <span class="pos-zahl seit"><span class="cash-betrag">{chf(d.cash_chf)}</span><span class="cash-strich meta">–</span></span>
            <span class="pos-zahl gewicht"><span>{anteil(d.cash_quote)}</span><span class="meta">{chf(d.cash_chf)}</span></span>
          </li>
        </ul>
      </section>

      <section class="aufteilung abstand-gross" aria-labelledby="aufteilung">
        <h2 id="aufteilung" class="abschnitt-titel">Aufteilung</h2>
        <Segmente<Sicht> etikett="Aufteilung nach" wert={sicht} setzen={setSicht}
          optionen={[["thema", "Thema"], ["region", "Region"], ["waehrung", "Währung"], ["art", "Art"]]} />
        <Aufteilung key={sicht} {...anteileNach(d.positionen, d.cash_chf, sicht)} />
        <p class="meta">Wo dein Geld im Markt steckt, zusammen 100 %: Hebel-ETF und CFD zählen mit dem ganzen Betrag, den sie bewegen. {hebelSatz(d) || ""}</p>
      </section>

      <Anfragen />
      {pos && <PositionBlatt p={pos} tag={zeilen.find((z) => z.p.saxo === pos.saxo)?.tag ?? null} stand={d.stand} depotwert={d.depotwert_chf} zu={schliessen} />}
      {gvOffen && <GvBlatt ps={d.positionen} s={gs} zu={() => setGvOffen(false)} oeffne={(p) => { setGvOffen(false); setPos(p); }} />}
      {rueckOffen && d.rueckschau && <RueckschauBlatt r={d.rueckschau} v={v} n={d.anzahl} zu={() => setRueckOffen(false)} />}
    </div>
  );
}

/** Rückschau seit Kontoeröffnung: Kontowert minus Einzahlungen, woher der Gewinn kommt (offene Positionen, verkaufte
 *  Titel, Zinsen, Übriges), Gebühren, Finanzierung und Dividenden quer dazu, die verkauften Titel einzeln. */
function RueckschauBlatt({ r, v, n, zu }: { r: Rueckschau; v: DepotAnalyse["verlauf"]; n: number; zu: () => void }) {
  const [alle, setAlle] = useState(false);
  const b = bereich(v, "MAX");
  const liste = r.abgeschlossen || [];
  const zeige = alle ? liste : liste.slice(0, 8);
  const kennzahl = (etikett: string, x: number | null | undefined, j: number | null | undefined) =>
    <Kennzahl wert={<Veraenderung x={x} />} etikett={etikett} zusatz={j != null ? `${pct(j)} pro Jahr` : undefined} />;
  return (
    <Blatt titel="Rückschau seit Eröffnung" zu={zu}>
      <div class="pos-blatt-kopf">
        <span class="depot-wert klein"><Betrag x={r.gewinn_chf} stellen={2} /></span>
        <span class="meta">Kontowert {chf(r.wert_chf, 2)} minus Einzahlungen {chf(r.einzahlungen_chf, 2)}, seit {datum(r.seit)}</span>
      </div>
      {b && <div class="kennzahlen abstand-o">
        {kennzahl("Depot, zeitgewichtet", b.rendite.depot, b.proJahr.depot)}
        {kennzahl("Welt, gleiche Zahlungen", b.rendite.welt, b.proJahr.welt)}
        {b.rendite.kern != null && kennzahl("Kern CL2, gleiche Zahlungen", b.rendite.kern, b.proJahr.kern)}
        {b.vorsprungChf != null && <Kennzahl wert={<Betrag x={b.vorsprungChf} />} etikett={b.vorsprungChf >= 0 ? "Vorsprung gegen die Welt" : "Rückstand gegen die Welt"} />}
      </div>}
      <h3 class="kapital abstand-o">Woher der Gewinn kommt</h3>
      <dl class="gv-tabelle">
        <div><dt>Offene Positionen<span class="meta">{n} Titel, mit Gebühren, Dividenden und Finanzierung</span></dt><dd><Betrag x={r.offen_chf} stellen={2} /></dd></div>
        <div><dt>Verkaufte Titel<span class="meta">{liste.length} Titel, realisiert</span></dt><dd><Betrag x={r.abgeschlossen_chf} stellen={2} /></dd></div>
        <div><dt>Zinsen auf dem Konto<span class="meta">Haben- und Sollzinsen, Verrechnungssteuer</span></dt><dd><Betrag x={r.zinsen_chf} stellen={2} /></dd></div>
        {Math.abs(r.kontogebuehren_chf || 0) >= 0.005 && <div><dt>Kontogebühren</dt><dd><Betrag x={r.kontogebuehren_chf} stellen={2} /></dd></div>}
        <div><dt>Übriges<span class="meta">Wechselkurs auf Fremdwährungs-Cash, Kosten, die Saxo erst abgegrenzt hat</span></dt><dd><Betrag x={r.rest_chf} stellen={2} /></dd></div>
        <div class="gv-total"><dt>Gewinn seit Eröffnung{r.pct_auf_einzahlungen != null && <span class="meta">auf die Einzahlungen</span>}</dt>
          <dd><Betrag x={r.gewinn_chf} stellen={2} />{r.pct_auf_einzahlungen != null && <span class="meta"><Veraenderung x={r.pct_auf_einzahlungen} /></span>}</dd></div>
      </dl>
      <ul class="nebenzahlen">
        <li><span class="kapital">Gebühren</span><Betrag x={r.gebuehren_chf} /><span class="meta">Courtage, Stempel, Börse</span></li>
        <li><span class="kapital">CFD-Finanzierung</span><Betrag x={r.finanzierung_chf} /><span class="meta">Zinsen über Nacht</span></li>
        <li><span class="kapital">Dividenden</span><Betrag x={r.dividenden_chf} /><span class="meta">netto, mit Ausgleich auf CFD</span></li>
      </ul>
      {liste.length > 0 && <>
        <h3 class="kapital abstand-o">Verkaufte Titel</h3>
        <ul class="gv-liste">
          {zeige.map((x) => (
            <li key={`${x.symbol}|${x.asset}`}><div class="gv-zeile">
              <span class="gv-name">{kurzName(x.name, x.symbol)}</span>
              <span class="gv-wert"><Betrag x={x.total_chf} /></span>
              <span class="meta">{x.cfd ? "CFD, " : ""}{datum(x.von, x.von.slice(0, 4) !== x.bis.slice(0, 4))} bis {datum(x.bis)}</span>
              <span class="meta gv-wert">{x.pct == null ? "" : <Veraenderung x={x.pct} />}</span>
            </div></li>
          ))}
        </ul>
        {liste.length > 8 && <button type="button" class="knopf leise klein abstand-o" aria-expanded={alle ? "true" : "false"} onClick={() => setAlle(!alle)}>{alle ? "Weniger zeigen" : `Alle ${liste.length} zeigen`}</button>}
      </>}
      <p class="meta abstand-o">Aus allen Saxo-Buchungen, in Franken zum Kurs am Buchungstag. Zeitgewichtet: Ein- und Auszahlungen zählen nicht als Rendite.</p>
    </Blatt>
  );
}

/** Mini-Chart des letzten Monats wie in Broker-Apps; Farbe nach der Richtung über den Monat. */
function Spark({ werte }: { werte: number[] | null }) {
  if (!werte || werte.length < 3) return <span class="spark" aria-hidden="true" />;
  const lo = Math.min(...werte), hi = Math.max(...werte), w = 72, h = 26;
  const pts = werte.map((x, i) => `${((i / (werte.length - 1)) * w).toFixed(1)},${(hi > lo ? h - 2 - ((x - lo) / (hi - lo)) * (h - 4) : h / 2).toFixed(1)}`).join(" ");
  const r = werte[werte.length - 1] >= werte[0] ? "plus" : "minus";
  return <svg class={`spark ${r}`} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" preserveAspectRatio="none"><polyline points={pts} /></svg>;
}

/** Aufteilung kompakt: auf dem Handy ein kleiner Ring neben der Legende, am Laptop ein schmales Band über der Legende.
 *  Die fünf grössten Teile in eigenen Farben, der Rest als «Weitere» (aufklappbar), Cash schraffiert. Ring und Band
 *  sind Bild, die Legende ist der Inhalt. */
function Aufteilung({ teile, cash }: { teile: { name: string; gewicht: number | null }[]; cash: number | null }) {
  const [alle, setAlle] = useState(false);
  const { liste, rest } = aufteilung(teile, cash);
  if (!liste.length) return <p class="meta abstand-o">Keine Positionen.</p>;
  const summe = liste.reduce((s, x) => s + x.g, 0) || 1, r = 40, u = 2 * Math.PI * r, luecke = liste.length > 1 ? 2 : 0;
  let lauf = 0;
  return (
    <figure class="aufteilung-flaeche">
      <svg class="aufteilung-ring" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <pattern id="aufteilung-schraffur" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect class="schraffur-grund" width="4" height="4" /><rect class="schraffur-strich" width="1.6" height="4" />
          </pattern>
        </defs>
        {liste.map((t, i) => {
          const l = (t.g / summe) * u, el = (
            <circle key={i} class={t.k} cx="50" cy="50" r={r} stroke-dasharray={`${Math.max(0.6, l - luecke).toFixed(2)} ${u.toFixed(2)}`} stroke-dashoffset={(-lauf).toFixed(2)}>
              <title>{`${t.name}: ${anteil(t.g)}`}</title>
            </circle>
          );
          lauf += l;
          return el;
        })}
      </svg>
      <div class="aufteilung-band" aria-hidden="true">
        {liste.map((t, i) => <span key={i} class={t.k} style={`flex-grow:${t.g.toFixed(4)}`} title={`${t.name}: ${anteil(t.g)}`} />)}
      </div>
      <ul class="aufteilung-legende">
        {liste.map((t, i) => (
          <li key={i}>
            <span class={`farbe ${t.k}`} aria-hidden="true" />
            {t.weitere
              ? <button type="button" class="weitere-knopf" aria-expanded={alle ? "true" : "false"} onClick={() => setAlle(!alle)}>Weitere ({rest.length})</button>
              : <span class="aufteilung-name">{t.name}</span>}
            <span class="aufteilung-prozent">{anteil(t.g)}</span>
          </li>
        ))}
      </ul>
      {alle && rest.length > 0 && <p class="meta aufteilung-weitere">{rest.map((t) => `${t.name}\u00a0${anteil(t.gewicht).replace(/ /g, "\u00a0")}`).join(" · ")}</p>}
    </figure>
  );
}

/** Franken mit Vorzeichen und Farbe (Gewinn/Verlust). */
export function Betrag({ x, stellen = 0 }: { x: number | null | undefined; stellen?: number }) {
  const g = stellen === 2 ? 0.005 : 0.5;
  return <span class={x == null || Math.abs(x) < g ? undefined : x > 0 ? "zahl-plus" : "zahl-minus"}>{chfDiff(x, stellen)}</span>;
}

const fx4 = (x?: number) => (x == null ? "–" : x.toLocaleString("de-CH", { minimumFractionDigits: 4, maximumFractionDigits: 4 }));

/** Bilanz einer Position aus den Saxo-Buchungen seit dem ersten Kauf, wie in einer Depotabrechnung: Kurs (bei
 *  Fremdwährung getrennt von der Währung), Courtage und Abgaben, Dividenden netto, bei CFD die Finanzierung über Nacht,
 *  Total = was die Position auf dem Konto gebracht oder gekostet hat. */
function BilanzTabelle({ p, b }: { p: Position; b: Bilanz }) {
  const cfd = p.art === "CFD", fremd = (p.waehrung || "CHF").toUpperCase() !== "CHF";
  const geteilt = !cfd && fremd && b.kurs_chf != null && b.waehrung_chf != null;
  const kursText = cfd ? "offener und realisierter Gewinn laut Saxo" : "Wert heute plus Verkäufe minus Käufe, wie gebucht";
  const div = Math.abs(b.dividenden_chf) >= 0.005;
  return (
    <dl class="gv-tabelle">
      {geteilt ? <>
        <div><dt>Kurs<span class="meta">Kursveränderung, zum Wechselkurs beim Kauf</span></dt><dd><Betrag x={b.kurs_chf} stellen={2} /></dd></div>
        <div><dt>Währung<span class="meta">{p.zerlegung ? waehrungText(p, p.zerlegung) : "Wechselkurs seit Kauf"}, mit Wechselspesen</span></dt><dd><Betrag x={b.waehrung_chf} stellen={2} /></dd></div>
      </> : <div><dt>{cfd || !fremd ? "Kurs" : "Kurs und Währung"}<span class="meta">{kursText}</span></dt><dd><Betrag x={b.kurs_und_waehrung_chf} stellen={2} /></dd></div>}
      <div><dt>Courtage und Abgaben<span class="meta">{cfd ? "Courtage" : "Courtage, Stempel, Börsengebühr"}</span></dt><dd><Betrag x={b.gebuehren_chf} stellen={2} /></dd></div>
      {(div || !cfd) && <div><dt>{cfd ? "Dividendenausgleich" : "Dividenden"}<span class="meta">{cfd ? "auf dem CFD, netto" : div ? "netto nach Quellensteuer" : "keine ausbezahlt"}</span></dt><dd><Betrag x={b.dividenden_chf} stellen={2} /></dd></div>}
      {cfd && <div><dt>Finanzierung<span class="meta">Zinsen über Nacht{b.finanzierung_30t_chf ? `, in den letzten 30 Tagen ${chf(-b.finanzierung_30t_chf, 2)}` : ""}</span></dt><dd><Betrag x={b.finanzierung_chf} stellen={2} /></dd></div>}
      {Math.abs(b.uebrige_chf) >= 0.005 && <div><dt>Übrige Buchungen</dt><dd><Betrag x={b.uebrige_chf} stellen={2} /></dd></div>}
      <div class="gv-total"><dt>Total in Franken<span class="meta">seit {datum(b.von)}{b.eingesetzt_chf ? `, auf ${chf(b.eingesetzt_chf, 2)} eingesetzt` : ""}</span></dt>
        <dd><Betrag x={b.total_chf} stellen={2} />{b.pct != null && <span class="meta"><Veraenderung x={b.pct} /></span>}</dd></div>
    </dl>
  );
}

/** Kurz für die Liste: die Teile der Bilanz in ganzen Franken. */
function bilanzText(p: Position, b: Bilanz): string {
  const f = (x: number) => chfDiff(x).replace(" ", "\u00a0");
  return [p.art === "CFD" ? "CFD" : null, `Kurs ${f(b.kurs_und_waehrung_chf)}`, `Kosten ${f(b.gebuehren_chf)}`,
    Math.abs(b.dividenden_chf) >= 0.5 ? `Dividenden ${f(b.dividenden_chf)}` : null,
    p.art === "CFD" ? `Finanzierung ${f(b.finanzierung_chf)}` : null].filter(Boolean).join(" · ");
}

function waehrungText(p: Position, z: Zerlegung): string {
  if (!z.vollstaendig) return "Kaufdaten unvollständig";
  if ((p.waehrung || "CHF").toUpperCase() === "CHF") return "Franken-Titel, kein Währungseffekt";
  return `${p.waehrung}/CHF ${fx4(z.fx_kauf)} beim Kauf, heute ${fx4(z.fx_jetzt)}`;
}

/** Offene G/V aufgeschlüsselt: Summe über das Depot und je Position (antippen öffnet die Position). */
function GvBlatt({ ps, s, zu, oeffne }: { ps: Position[]; s: GvSumme; zu: () => void; oeffne: (p: Position) => void }) {
  const zeilen = ps.slice().sort((a, b) => Math.abs(gvVon(b).chf) - Math.abs(gvVon(a).chf));
  const saxo = ps.reduce((n, p) => n + (p.gv_chf || 0), 0);
  return (
    <Blatt titel="Gewinn/Verlust seit Kauf" zu={zu}>
      <div class="pos-blatt-kopf">
        <span class="depot-wert klein"><Betrag x={s.total} stellen={2} /></span>
        <span class="meta">Heutiger Wert minus bezahlte Franken</span>
      </div>
      {s.bilanz
        ? <dl class="gv-tabelle">
            <div><dt>Kurs und Währung<span class="meta">Wert heute minus Kaufbetrag, wie gebucht</span></dt><dd><Betrag x={s.kurs + s.waehrung} stellen={2} /></dd></div>
            <div><dt>Courtage und Abgaben<span class="meta">Courtage, Stempel, Börsengebühr</span></dt><dd><Betrag x={-s.kosten} stellen={2} /></dd></div>
            <div><dt>Dividenden<span class="meta">netto nach Quellensteuer, mit Ausgleich auf CFD</span></dt><dd><Betrag x={s.dividenden} stellen={2} /></dd></div>
            {s.cfd.n > 0 && <div><dt>CFD-Finanzierung<span class="meta">Zinsen über Nacht</span></dt><dd><Betrag x={-s.finanzierung} stellen={2} /></dd></div>}
            <div class="gv-total"><dt>Total in Franken</dt><dd><Betrag x={s.total} stellen={2} /></dd></div>
          </dl>
        : <p class="meta abstand-o">Aufschlüsselung nach dem nächsten Abendlauf; bis dahin Saxos Zahlen (nur Kurs).</p>}
      <ul class="nebenzahlen">
        <li><span class="kapital">Aktien und ETF</span><span><Betrag x={s.kasse.total} /> {s.kasse.pct != null && <span class="meta"><Veraenderung x={s.kasse.pct} /></span>}</span>
          <span class="meta">auf {chf(s.kasse.investiert)} {s.bilanz ? "eingesetzt" : "bezahlt"}</span></li>
        {s.cfd.n > 0 && <li><span class="kapital">CFD ({s.cfd.n})</span><Betrag x={s.cfd.total} /><span class="meta">{s.bilanz ? `mit ${chf(s.cfd.finanzierung)} Finanzierung` : "ohne Zinsen"}</span></li>}
      </ul>
      <h3 class="kapital abstand-o">Je Position</h3>
      <ul class="gv-liste">
        {zeilen.map((p) => {
          const g = gvVon(p);
          return (
            <li key={p.saxo}><button type="button" onClick={() => oeffne(p)}>
              <span class="gv-name">{kurzName(p.name)}</span>
              <span class="gv-wert"><Betrag x={g.chf} /></span>
              <span class="meta">{p.bilanz ? bilanzText(p, p.bilanz) : "Saxo-Zahl, nur Kurs"}</span>
              <span class="meta gv-wert">{g.pct == null ? "" : <Veraenderung x={g.pct} />}</span>
            </button></li>
          );
        })}
      </ul>
      <p class="meta abstand-o">{s.bilanz
        ? <>Aus den Saxo-Buchungen seit dem ersten Kauf je Titel: Courtage, Stempel, Dividenden nach Quellensteuer und CFD-Finanzierung sind enthalten. Saxo zeigt nur den Kurs (zusammen {chfDiff(saxo)}).</>
        : <>Saxo zeigt nur den Kurs (zusammen {chfDiff(saxo)}).</>}</p>
    </Blatt>
  );
}

/** Call zum selben Titel wie eine Position (Yahoo-Symbol, sonst Saxo-Kürzel vor dem Doppelpunkt). */
function callZu(calls: CallVoll[], p: Position): CallVoll | undefined {
  const k = (x: string) => x.split(/[.:]/)[0].toUpperCase();
  return calls.slice().reverse().find((c) => p.yahoo ? c.symbol === p.yahoo : k(c.symbol) === k(p.saxo));
}

function PositionBlatt({ p, tag, stand, depotwert, zu }: { p: Position; tag: Tag | null; stand: string | null; depotwert: number; zu: () => void }) {
  const { daten, order, setzeDaten } = useApp();
  const [thema, setThema] = useState(p.thema);
  const [gespeichert, setGespeichert] = useState("");
  const [zeilen, setZeilen] = useState<Kurszeile[] | null>(null);
  const c = callZu(daten.calls, p);
  const g = gvVon(p), z = p.zerlegung;
  // Kurse bis fünf Jahre zurück (so weit holt das Werk für Depotpositionen); der Chart beginnt «seit Kauf»
  useEffect(() => {
    if (!p.yahoo) { setZeilen([]); return; }
    kurseLaden([p.yahoo], tageZurueck(stand, 5 * 366)).then((k) => setZeilen((k[p.yahoo!] || []).filter((x) => !stand || x.datum <= stand))).catch(() => setZeilen([]));
  }, [p.saxo]);
  const ins = p.yahoo ? daten.insider?.[p.yahoo] : undefined;
  const bench = p.benchmark ? marktName(p.benchmark, daten.instrumente.find((i) => i.symbol === p.benchmark)?.name) : null;
  const inZeitung = imBlatt(daten, p);
  const ek = z?.einstandskurs ?? null;
  const stufen: Stufe[] = ek ? [{ wert: ek, name: "Einstand", art: "ein" }] : [];
  const marken: Marke[] = z?.kauf_von ? [{ d: z.kauf_von, text: `${z.kauf_bis && z.kauf_bis !== z.kauf_von ? "Erster Kauf" : "Kauf"}${ek ? `, Einstand ${kurs(ek, p.waehrung)}` : ""}`, art: "ein" }] : [];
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
      <div class="pos-blatt-kopf">
        <span class="depot-wert klein">{chf(p.wert_chf)}</span>
        {tag && <span class="depot-tag"><Betrag x={tag.chf} /> <Veraenderung x={tag.pct} /> <span class="meta">am {datum(tag.datum, false)}</span></span>}
        <span class="meta">{p.menge} Stück zu {kurs(p.kurs, p.waehrung)}{ek ? `, Einstand ${kurs(ek, p.waehrung)} (${pct(p.kurs / ek - 1)})` : ""}{p.art === "CFD" ? `, Engagement ${chf(p.engagement_chf)}` : ""}</span>
      </div>
      <div class="abstand-o">
        {zeilen === null ? <p class="meta">Kurse werden geladen.</p> : zeilen.length > 1
          ? <Kurschart titel={`${kurzName(p.name)}, Tageskurse in ${p.waehrung}`} zeilen={zeilen} stufen={stufen} marken={marken} waehrung={p.waehrung} kauf={z?.kauf_von} />
          : <p class="meta">Für diesen Titel liegen noch keine Kurse im Archiv.</p>}
      </div>
      <div class="kennzahlen abstand-o">
        <Kennzahl wert={<Betrag x={g.chf} />} etikett="Seit Kauf" zusatz={<>{g.pct == null ? "" : <Veraenderung x={g.pct} />} {p.bilanz?.eingesetzt_chf ? `Eingesetzt ${chf(p.bilanz.eingesetzt_chf)}` : z?.investiert_chf ? `Bezahlt ${chf(z.investiert_chf)}` : p.art === "CFD" ? (p.bilanz ? "mit Finanzierung" : "") : `Einstand ${chf(p.einstand_chf)}`}</>} />
        {p.art === "CFD"
          ? <Kennzahl wert={chf(p.engagement_chf)} etikett="Bewegt am Markt" zusatz={`CFD, ${anteil(p.engagement_chf / depotwert).replace(" ", "\u00a0")} deines Depotwerts`} />
          : <Kennzahl wert={anteil(anteilAmDepot(p, depotwert))} etikett="Anteil am Depot" zusatz={p.hebel > 1 ? `Hebel ${p.hebel}×, bewegt ${chf(p.engagement_chf)}` : chf(p.wert_chf)} />}
        <Kennzahl wert={p.seit || p.bilanz?.von ? datum(p.seit || p.bilanz?.von) : "–"} etikett="Im Bestand seit" />
        {p.seit && <Kennzahl wert={<Veraenderung x={p.welt_seit_kauf} />} etikett="Welt seit Kauf" zusatz={bench ? <>{bench} <Veraenderung x={p.thema_seit_kauf} /></> : undefined} />}
      </div>
      {(ins || inZeitung.length > 0) && <ul class="zeilen abstand-o pos-hinweise">
        {ins && <li><span>Insider, {Math.round((Date.parse(ins.datum) - Date.parse(ins.seit)) / 864e5)} Tage</span><span><a href={ins.url} target="_blank" rel="noopener">{insiderText(ins)}</a></span></li>}
        {inZeitung.map((x) => <li key={x.href}><span>In der Zeitung</span><span><a href={x.href} onClick={zu}>{x.text}</a></span></li>)}
      </ul>}
      <section class="abstand-o" aria-labelledby="gv-pos">
        <h3 id="gv-pos" class="kapital">Gewinn/Verlust seit Kauf</h3>
        {p.bilanz ? <><BilanzTabelle p={p} b={p.bilanz} />
          <p class="meta">{p.bilanz.fruehere_verkaeufe ? "Enthält auch Stücke, die du schon verkauft hast. " : ""}Saxo zeigt {chfDiff(p.gv_chf, 2)}, nur den Kurs{p.art === "CFD" ? ", ohne Courtage und Finanzierung" : ""}.</p></>
          : <p class="meta">Aufschlüsselung nach dem nächsten Abendlauf; bis dahin Saxos Zahl (nur Kurs).</p>}
      </section>
      {c && <p class="abstand-o"><a href={`#/call/${c.id}`} onClick={zu}>Zum Call {c.id} der Redaktion ({c.art === "kauf" ? "Kauf" : "Warnung"}, {offen(c) ? "offen" : "abgeschlossen"})</a></p>}
      <div class="knopfreihe">
        <button class="knopf" onClick={() => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "kauf", thema: p.thema }); }}>Kauf rechnen</button>
        <button class="knopf leise" onClick={() => { zu(); order({ symbol: p.yahoo || "", name: p.name, waehrung: p.waehrung, saxo: p.saxo, richtung: "verkauf", thema: p.thema }); }}>Verkauf rechnen</button>
      </div>
      <details class="mehr abstand-o">
        <summary>Thema ändern</summary>
        <label class="feld">Thema dieser Position
          <input value={thema} onInput={(e) => setThema((e.target as HTMLInputElement).value)} maxLength={60} />
        </label>
        <div class="knopfreihe"><button class="knopf leise" onClick={speichern} disabled={!p.yahoo || thema === p.thema}>Thema speichern</button></div>
        {gespeichert && <p class="meta" role="status">{gespeichert}</p>}
      </details>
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
  const z = daten.stand.zeugnis_anfragen as Zeugnis | undefined;
  return (
    <Klapp titel="Anfrage-Analyse" klasse="abstand-gross" vorschau={daten.anfragen.length ? `${daten.anfragen.length} ${daten.anfragen.length === 1 ? "Anfrage" : "Anfragen"}${inArbeit ? `, ${inArbeit} in Arbeit` : ""}` : "Einen Titel im Reinraum prüfen lassen"}>
      <p class="meta">Eine eigene Instanz prüft einen Titel im Reinraum: Sie erfährt nur das Symbol, nicht wer fragt oder warum. Ihr Urteil wird gemessen wie ein Call; die Redaktion sieht es nie.
        {z && z.n_calls > 0 && z.alle.mittel_relativ_welt != null && ` Bisher ${z.n_calls} gemessen, im Mittel ${pct(z.alle.mittel_relativ_welt)} gegen die Welt${z.zwischenstand ? " (vorläufig)" : ""}.`}</p>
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

/** Insider-Geschäfte am offenen Markt (SEC Form 4) in einem Satz. */
function insiderText(i: Insider): string {
  if (!i.kaeufe && !i.verkaeufe) return "keine Käufe oder Verkäufe";
  const mio = (x: number) => `${(x / 1e6).toLocaleString("de-CH", { maximumFractionDigits: x >= 1e7 ? 0 : 1 })} Mio. USD`;
  const teile = [i.verkaeufe ? `${i.verkaeufe} ${i.verkaeufe === 1 ? "Verkauf" : "Verkäufe"} (${mio(i.verkauf_usd)})` : "", i.kaeufe ? `${i.kaeufe} ${i.kaeufe === 1 ? "Kauf" : "Käufe"} (${mio(i.kauf_usd)})` : ""];
  return teile.filter(Boolean).join(", ");
}

/** Wo die Zeitung diese Position zuletzt erwähnt hat (höchstens drei Ausgaben). */
function imBlatt(d: Daten, p: Position): { href: string; text: string }[] {
  const aus: { href: string; text: string }[] = [];
  for (const a of d.ausgaben) {
    const e = erwaehnungen(a, [p], d.calls.filter((c) => c.ausgabe_id === a.id).length)[0];
    if (e) aus.push({ href: `#/ausgabe/${a.id}/${e.kapitel}`, text: `${a.art === "ausgabe" ? `Nr. ${a.nummer}` : "Eilmeldung"}, ${datum(a.veroeffentlicht_at, false)}: ${e.titel}` });
    if (aus.length >= 3) break;
  }
  return aus;
}
