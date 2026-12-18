// Betrieb: oben, was auf dich wartet (Statut-Vorschlag, fehlende Schlüssel), dann der Stand (letzter Lauf je Art,
// Datenqualität, Qualität der Redaktion), dann die Einstellungen. Tokens und Modelle bleiben im Hintergrund gespeichert.
import { useEffect, useState } from "preact/hooks";
import { useApp, zeugnis as zeugnisVon } from "../kontext.js";
import { einstellungSetzen, quellenSchluesselSetzen, quellenSchluesselStand, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import type { QuelleSchluessel } from "../daten.js";
import { anteil, chf, datum, wann } from "../format.js";
import { Blatt, Hinweis, Klapp } from "../ui.js";
import type { Lauf, Statut } from "../typen.js";

const LAUF: Record<string, string> = { ausgabe: "Redaktion: Ausgabe", eilmeldung: "Redaktion: Eilmeldung", quartal: "Ombudsmann", these: "Redaktion: These",
  auskunft: "Auskunft", "werk-alles": "Werk: Kurse, Bewertung, Depot", "werk-markt": "Werk: Kurse und Bewertung", "werk-depot": "Werk: Depot", "werk-daten": "Werk: Datenfakten" };
const STATUS: Record<string, string> = { ok: "erledigt", teilweise: "teilweise", fehler: "Fehler", nichts: "nichts zu tun", laeuft: "läuft" };

const QUELLE: Record<string, string> = {
  ok: "läuft", nicht_gebraucht: "heute nicht gebraucht", schluessel_fehlt: "ohne Schlüssel",
  schluessel_abgelehnt: "Schlüssel abgelehnt", tageslimit: "Tageslimit erreicht", keine_antwort: "keine Antwort", leer: "ohne Daten",
};
// Reihenfolge und Beschriftung der Zweitquellen (werk/zweitquellen.py); fehlende Einträge stammen aus älteren Läufen
const QUELLEN: [string, string][] = [["ezb_devisen", "EZB (Devisen)"], ["six", "SIX (Schweiz)"], ["cboe", "Cboe (S&P 500, VIX, US-Zins)"],
  ["stoxx", "STOXX (Euro Stoxx 50)"], ["fred", "FRED (Nasdaq-100)"], ["massive", "Massive (US-Aktien)"], ["eodhd", "EODHD (Europa, Kanada)"],
  ["stooq", "Stooq"], ["stooq_aktien", "Stooq"]];

function quelleText(q?: { geprueft?: number; status?: string }): string {
  if (!q) return "kein Stand";
  const s = QUELLE[q.status || ""] || q.status || "kein Stand";
  const n = q.geprueft ?? 0;
  return q.status === "ok" ? `${n} ${n === 1 ? "Reihe" : "Reihen"} geprüft` : s;
}

export function Betrieb() {
  const { daten, neuLaden } = useApp();
  const [statut, setStatut] = useState<Statut | null>(null);
  const inKraft = daten.statut.find((s) => s.status === "in_kraft");
  const vorschlaege = daten.statut.filter((s) => s.status === "vorgeschlagen");
  const dq = daten.stand.datenqualitaet as { stand?: string; reihen?: number; ohne_yahoo?: number; gegengeprueft?: number; abweichung_ueber_2_prozent?: number;
    quellen?: Record<string, { geprueft?: number; status?: string }>; auffaellig?: { symbol: string; datum: string; abw: number; quelle: string }[];
    luecken_gefuellt?: number; luecken?: { symbol: string; datum: string; grund: string }[] } | undefined;
  const einsatz = (daten.einstellungen.einsatz_chf as Record<string, number>) || {};
  const [e, setE] = useState({ klein: String(einsatz.klein ?? ""), normal: String(einsatz.normal ?? ""), gross: String(einsatz.gross ?? "") });
  const [meldung, setMeldung] = useState("");
  const speichern = async (ev: Event) => {
    ev.preventDefault();
    const w = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Number(v) || 0]));
    try { await einstellungSetzen("einsatz_chf", w); setMeldung("Gespeichert."); await neuLaden(); } catch (x) { setMeldung(`Nicht gespeichert: ${(x as Error).message}`); }
  };
  // Je Art nur der letzte Lauf; Fehler der letzten sieben Tage zusätzlich
  const letzte: Lauf[] = [];
  for (const l of daten.laeufe) if (!letzte.some((x) => x.art === l.art)) letzte.push(l);
  const woche = Date.now() - 7 * 864e5;
  const fehler = daten.laeufe.filter((l) => l.status === "fehler" && !letzte.includes(l) && Date.parse(l.start_at) > woche);
  const za = zeugnisVon(daten), q = za?.probe.qualitaet || za?.offiziell.qualitaet;
  // Ein Fehler ist behoben, wenn danach ein Lauf derselben Familie (Werk, Redaktion …) erfolgreich war
  const familie = (a: string) => a.split("-")[0];
  const behoben = (l: Lauf) => daten.laeufe.some((x) => familie(x.art) === familie(l.art) && x.status === "ok" && x.start_at > l.start_at);
  return (
    <div class="spalte">
      <div class="seitentitel"><h1>Betrieb</h1><button class="knopf leise klein" onClick={() => neuLaden()}>Neu laden</button></div>

      {vorschlaege.map((s) => (
        <div key={s.version} class="abschnitt">
          <Hinweis achtung>Der Ombudsmann schlägt Statut {s.version} vor: {s.begruendung}
            <div class="knopfreihe"><button class="knopf" onClick={() => setStatut(s)}>Vorschlag lesen und entscheiden</button></div>
          </Hinweis>
        </div>
      ))}

      {!einsatz.klein && !einsatz.normal && !einsatz.gross && (
        <div class="abschnitt"><Hinweis>Die Einsatzbeträge fehlen. Ohne sie schlägt die Ordermaske keinen Betrag vor.
          <div class="knopfreihe"><button class="knopf leise klein" onClick={() => document.getElementById("einst")?.scrollIntoView({ block: "start" })}>Beträge festlegen</button></div>
        </Hinweis></div>
      )}

      <section aria-labelledby="laeufe">
        <h2 id="laeufe" class="abschnitt-titel">Letzte Läufe</h2>
        <ul class="liste-schlicht">
          {[...letzte, ...fehler].map((l) => (
            <li key={l.id}>
              <div class="zeile"><strong>{LAUF[l.art] || l.art}</strong><span class={`marke${l.status === "fehler" ? " verlust" : l.status === "teilweise" ? " achtung" : ""}`}>{STATUS[l.status] || l.status}</span></div>
              <div class="meta">{wann(l.start_at)}{l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : ""}{l.status === "fehler" ? `; ${behoben(l) ? "der nächste Lauf lief wieder durch" : "läuft beim nächsten Mal erneut"}` : l.text ? `; ${l.text}` : ""}</div>
              {l.status === "fehler" && l.text && <details class="mehr"><summary>Technische Meldung</summary><pre class="fehler-text">{l.text}</pre></details>}
            </li>
          ))}
          {!daten.laeufe.length && <li class="meta">Noch keine Läufe.</li>}
        </ul>
        <p class="meta">Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an Börsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-Börsenschluss.</p>
      </section>

      <div class="klapp-liste abstand-gross">
        <Klapp titel="Datenqualität" vorschau={dq ? `${dq.gegengeprueft} von ${dq.reihen} Kursreihen mit Zweitquelle geprüft, ${dq.abweichung_ueber_2_prozent ? `${dq.abweichung_ueber_2_prozent} mit Abweichung über 2 %` : "keine Abweichung über 2 %"}` : "Noch kein Werk-Lauf"}>
          {dq && <p class="meta">Stand {datum(dq.stand)}; {dq.ohne_yahoo} Reihen ohne Antwort von Yahoo{dq.luecken_gefuellt ? `; ${dq.luecken_gefuellt} fehlende Schlusskurse aus Zweitquellen ergänzt` : ""}.</p>}
          {dq?.quellen ? <ul class="zeilen abstand-o">{QUELLEN.filter(([k]) => dq.quellen![k]).map(([k, n]) =>
            <li key={k}><span>{n}</span><span>{quelleText(dq.quellen![k])}</span></li>)}</ul> : null}
          {dq?.auffaellig?.length ? <>
            <h3 class="abstand-o">Abweichungen über 0.5 %</h3>
            <ul class="zeilen">{dq.auffaellig.map((a) => <li key={a.symbol + a.datum}><span>{a.symbol}, {datum(a.datum)}, {a.quelle}</span><span>{a.abw > 0 ? "+" : ""}{a.abw.toFixed(2)} %</span></li>)}</ul>
          </> : null}
          {dq?.luecken?.length ? <>
            <h3 class="abstand-o">Fehlende Schlusskurse</h3>
            <p class="meta">Holt der nächste Werk-Lauf nach, sobald Yahoo den Tag liefert.</p>
            <ul class="zeilen">{dq.luecken.map((l) => <li key={l.symbol + l.datum}><span>{l.symbol}, {datum(l.datum)}</span><span>{l.grund}</span></li>)}</ul>
          </> : null}
        </Klapp>
        {q && <Klapp titel="Qualität der Redaktion" vorschau={`${anteil(q.halluzinationsrate)} der Aussagen beanstandet, ${q.haltungen_fehlend ? `${q.haltungen_fehlend} Haltungen fehlen` : "keine Haltung fehlt"}`}>
          <ul class="zeilen">
            <li><span>Beanstandete Aussagen</span><span>{q.aussagen_gestrichen} von {q.aussagen_geprueft} ({anteil(q.halluzinationsrate)})</span></li>
            <li><span>Fehlende Haltungen</span><span>{q.haltungen_fehlend} von {q.haltungen_noetig} ({anteil(q.laehmungsrate)})</span></li>
            <li><span>Klarer Entscheid zum besten Kandidaten</span><span>{anteil(q.kandidat_klar_quote)}</span></li>
            <li><span>Ausgaben ohne neuen Kauf</span><span>{anteil(q.diesmal_nichts_quote)}</span></li>
          </ul>
        </Klapp>}
        <Klapp titel="Statut" vorschau={inKraft ? `Fassung ${inKraft.version}${inKraft.version.startsWith("0.") ? ", Probebetrieb" : ""}, seit ${datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at)}` : "Kein Statut in Kraft"}>
          {inKraft && <button class="knopf leise" onClick={() => setStatut(inKraft)}>Statut {inKraft.version} lesen</button>}
        </Klapp>
      </div>

      <section aria-labelledby="einst" class="abstand-gross">
        <h2 id="einst" class="abschnitt-titel">Einsatz in der Ordermaske</h2>
        <p class="meta">Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschlägt.</p>
        <form onSubmit={speichern} class="felder drei">
          {(["klein", "normal", "gross"] as const).map((k) => (
            <label class="feld" key={k}>{k} (CHF)<input inputMode="numeric" value={e[k]} onInput={(x) => setE({ ...e, [k]: (x.target as HTMLInputElement).value })} /></label>
          ))}
          <button class="knopf" type="submit">Speichern</button>
        </form>
        {meldung && <p class="meta" role="status">{meldung}</p>}
        <p class="meta">Gespeichert: klein {chf(einsatz.klein)}, normal {chf(einsatz.normal)}, gross {chf(einsatz.gross)}.</p>
      </section>

      <QuellenSchluessel wirkung={{
        massive: dq?.quellen?.massive?.status === "ok" ? `heute ${dq.quellen.massive.geprueft} Kursreihen gegengeprüft` : dq?.quellen?.massive ? quelleText(dq.quellen.massive) : null,
        eodhd: dq?.quellen?.eodhd?.status === "ok" ? `heute ${dq.quellen.eodhd.geprueft} Kursreihen gegengeprüft (Gratis-Limit)` : dq?.quellen?.eodhd ? quelleText(dq.quellen.eodhd) : null,
        sec: Object.keys(daten.insider || {}).length ? `Insider-Geschäfte für ${Object.keys(daten.insider!).length} US-Titel` : "Insider-Daten ab dem nächsten Abendlauf",
      }} />

      <hr class="trenner" />
      <section>
        <p class="meta">Daten geladen {wann(daten.geladen)}. Trendwerk 4.0.</p>
        {!TEST && <button class="knopf leise" onClick={async () => { try { await client().auth.signOut(); } catch { /* offline */ } vergessen(); location.reload(); }}>Abmelden</button>}
      </section>

      {statut && <StatutBlatt s={statut} zu={() => setStatut(null)} />}
    </div>
  );
}

function StatutBlatt({ s, zu }: { s: Statut; zu: () => void }) {
  const { neuLaden } = useApp();
  const [meldung, setMeldung] = useState("");
  const entscheiden = async (ja: boolean) => {
    try { await statutEntscheiden(s.version, ja); setMeldung(ja ? `Statut ${s.version} ist in Kraft.` : "Abgelehnt."); await neuLaden(); }
    catch (e) { setMeldung(`Nicht gespeichert: ${(e as Error).message}`); }
  };
  return (
    <Blatt titel={`Statut ${s.version}`} zu={zu}>
      {s.status === "vorgeschlagen" && <Hinweis achtung>Vorschlag des Ombudsmanns. Er tritt nur mit deinem Ja in Kraft und gilt ab der nächsten Ausgabe.</Hinweis>}
      <div class="statut-text">{s.text}</div>
      {s.status === "vorgeschlagen" && (
        <div class="knopfreihe"><button class="knopf" onClick={() => entscheiden(true)}>Ja, in Kraft setzen</button><button class="knopf leise" onClick={() => entscheiden(false)}>Ablehnen</button></div>
      )}
      {meldung && <p class="meta" role="status">{meldung}</p>}
    </Blatt>
  );
}

// Schlüssel für die Zweitquellen der Kurse. Eingefügt wird hier, gelesen nur vom nächtlichen Werk-Lauf;
// die App zeigt danach nur noch, seit wann ein Schlüssel da ist.
const SCHLUESSEL: { n: QuelleSchluessel; k: "massive" | "eodhd" | "sec"; name: string; wo: string; url: string }[] = [
  { n: "massive_apikey", k: "massive", name: "Massive (US-Aktien)", wo: "Dashboard → Keys → «Copy to Clipboard»", url: "https://massive.com/dashboard/keys" },
  { n: "eodhd_apikey", k: "eodhd", name: "EODHD (Europa, Kanada, SMI)", wo: "Dashboard → «API token» markieren und kopieren", url: "https://eodhd.com/cp/dashboard" },
  { n: "sec_kontakt", k: "sec", name: "Kontakt für die SEC", wo: "Regeln der SEC: Abrufe brauchen eine Absenderadresse, eine Wegwerfadresse genügt", url: "https://www.sec.gov/os/accessing-edgar-data" },
];
function QuellenSchluessel({ wirkung }: { wirkung: Partial<Record<"massive" | "eodhd" | "sec", string | null>> }) {
  const [stand, setStand] = useState<{ massive?: string | null; eodhd?: string | null; sec?: string | null } | null>(null);
  const [wert, setWert] = useState<Record<string, string>>({});
  const [meldung, setMeldung] = useState("");
  useEffect(() => { quellenSchluesselStand().then(setStand).catch(() => setStand({})); }, []);
  const speichern = async (ev: Event, n: QuelleSchluessel) => {
    ev.preventDefault();
    try {
      await quellenSchluesselSetzen(n, wert[n] || "");
      setWert({ ...wert, [n]: "" });
      setStand(await quellenSchluesselStand());
      setMeldung("Gespeichert.");
    } catch (e) {
      setMeldung((e as Error).message);
    }
  };
  return (
    <section aria-labelledby="qs" class="abstand-gross">
      <h2 id="qs" class="abschnitt-titel">Schlüssel für Datenquellen</h2>
      <p class="meta">Massive und EODHD prüfen die Kurse still gegen eine zweite Quelle. Mit der SEC-Adresse holt der Abendlauf Insider-Geschäfte deiner US-Titel; sie stehen im Positionsblatt. Gelesen werden die Schlüssel nur vom Abendlauf, angezeigt nie.</p>
      {SCHLUESSEL.map((s) => (
        <form key={s.n} class="felder abstand-o" onSubmit={(e) => speichern(e, s.n)}>
          <label class="feld">{s.name}: {stand === null ? "…" : stand[s.k] ? `hinterlegt seit ${datum(stand[s.k]!)}${wirkung[s.k] ? `, ${wirkung[s.k]}` : ""}` : "fehlt"}
            <span class="reihe">
              <input type={s.k === "sec" ? "email" : "password"} autoComplete="off" spellcheck={false} placeholder={s.k === "sec" ? "E-Mail-Adresse" : "Schlüssel einfügen"} value={wert[s.n] || ""}
                onInput={(x) => setWert({ ...wert, [s.n]: (x.target as HTMLInputElement).value })} />
              {(wert[s.n] || "").trim() && <button class="knopf" type="submit">Speichern</button>}
            </span>
          </label>
          <p class="meta"><a href={s.url} target="_blank" rel="noopener noreferrer">{s.wo}</a></p>
        </form>
      ))}
      {meldung && <p class="meta" role="status">{meldung}</p>}
    </section>
  );
}
