// Betrieb: Läufe mit Modellen und gemessenen Tokens, Statut (in Kraft, Vorschläge mit Ja/Nein), Datenqualität, Einstellungen.
import { useEffect, useState } from "preact/hooks";
import { useApp } from "../kontext.js";
import { einstellungSetzen, quellenSchluesselSetzen, quellenSchluesselStand, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import type { QuelleSchluessel } from "../daten.js";
import { chf, datum, wann } from "../format.js";
import { Blatt, Hinweis } from "../ui.js";
import type { Statut } from "../typen.js";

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
  return q.status === "ok" ? `${q.geprueft ?? 0} Reihen geprüft` : s;
}

export function Betrieb() {
  const { daten, neuLaden } = useApp();
  const [statut, setStatut] = useState<Statut | null>(null);
  const inKraft = daten.statut.find((s) => s.status === "in_kraft");
  const vorschlaege = daten.statut.filter((s) => s.status === "vorgeschlagen");
  const dq = daten.stand.datenqualitaet as { stand?: string; reihen?: number; ohne_yahoo?: number; gegengeprueft?: number; abweichung_ueber_2_prozent?: number;
    quellen?: Record<string, { geprueft?: number; status?: string }>; auffaellig?: { symbol: string; datum: string; abw: number; quelle: string }[] } | undefined;
  const einsatz = (daten.einstellungen.einsatz_chf as Record<string, number>) || {};
  const [e, setE] = useState({ klein: String(einsatz.klein ?? ""), normal: String(einsatz.normal ?? ""), gross: String(einsatz.gross ?? "") });
  const [meldung, setMeldung] = useState("");
  const speichern = async (ev: Event) => {
    ev.preventDefault();
    const w = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, Number(v) || 0]));
    try { await einstellungSetzen("einsatz_chf", w); setMeldung("Gespeichert."); await neuLaden(); } catch (x) { setMeldung(`Nicht gespeichert: ${(x as Error).message}`); }
  };
  const tokensSumme = (t: Record<string, number>) => Object.values(t || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return (
    <div class="spalte">
      <div class="seitentitel"><h1>Betrieb</h1><button class="knopf leise" onClick={() => neuLaden()}>Neu laden</button></div>

      {vorschlaege.map((s) => (
        <div key={s.version} class="abschnitt">
          <Hinweis achtung>Der Ombudsmann schlägt Statut {s.version} vor: {s.begruendung}
            <div class="knopfreihe"><button class="knopf" onClick={() => setStatut(s)}>Vorschlag lesen und entscheiden</button></div>
          </Hinweis>
        </div>
      ))}

      <section aria-labelledby="laeufe">
        <h2 id="laeufe" class="abschnitt-titel">Läufe</h2>
        <p class="meta">Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an Börsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-Börsenschluss.</p>
        <ul class="liste-schlicht">
          {daten.laeufe.map((l) => (
            <li key={l.id}>
              <div class="zeile"><strong>{LAUF[l.art] || l.art}</strong><span class={`marke${l.status === "fehler" ? " verlust" : l.status === "teilweise" ? " achtung" : ""}`}>{STATUS[l.status] || l.status}</span></div>
              <div class="meta">{wann(l.start_at)}{l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : ""}{l.text ? `; ${l.text}` : ""}</div>
              {tokensSumme(l.tokens) > 0 && <div class="meta">Gemessene Tokens: {Object.entries(l.tokens).map(([r, t]) => `${r} ${Number(t).toLocaleString("de-CH")}`).join(", ")}</div>}
            </li>
          ))}
          {!daten.laeufe.length && <li class="meta">Noch keine Läufe.</li>}
        </ul>
      </section>

      <hr class="trenner" />
      <section aria-labelledby="statut">
        <h2 id="statut" class="abschnitt-titel">Statut</h2>
        {inKraft ? <p>In Kraft: Fassung {inKraft.version}{inKraft.version.startsWith("0.") ? " (Probebetrieb)" : ""}, seit {datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at)}. <button class="knopf leise klein" onClick={() => setStatut(inKraft)}>Lesen</button></p> : <p class="meta">Kein Statut in Kraft.</p>}
      </section>

      <hr class="trenner" />
      <section aria-labelledby="dq">
        <h2 id="dq" class="abschnitt-titel">Datenqualität</h2>
        {dq ? <p>Stand {datum(dq.stand)}: {dq.reihen} Kursreihen, {dq.gegengeprueft} mit Zweitquelle geprüft, {dq.abweichung_ueber_2_prozent} mit Abweichung über 2 %, {dq.ohne_yahoo} ohne Antwort von Yahoo.</p> : <p class="meta">Noch kein Werk-Lauf.</p>}
        {dq?.quellen ? <ul class="zeilen abstand-o">{QUELLEN.filter(([k]) => dq.quellen![k]).map(([k, n]) =>
          <li key={k}><span>{n}</span><span>{quelleText(dq.quellen![k])}</span></li>)}</ul> : null}
        {dq?.auffaellig?.length ? <>
          <h3>Abweichungen über 0.5 %</h3>
          <ul class="zeilen">{dq.auffaellig.map((a) => <li key={a.symbol + a.datum}><span>{a.symbol} · {datum(a.datum)} · {a.quelle}</span><span>{a.abw > 0 ? "+" : ""}{a.abw.toFixed(2)} %</span></li>)}</ul>
        </> : dq?.quellen ? <p class="meta">Keine Abweichung über 0.5 % zwischen Yahoo und den Zweitquellen.</p> : null}
      </section>

      <hr class="trenner" />
      <section aria-labelledby="einst">
        <h2 id="einst" class="abschnitt-titel">Einsatz in der Ordermaske</h2>
        <p class="meta">Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschlägt.</p>
        <form onSubmit={speichern} class="felder drei">
          {(["klein", "normal", "gross"] as const).map((k) => (
            <label class="feld" key={k}>{k} (CHF)<input inputMode="numeric" value={e[k]} onInput={(x) => setE({ ...e, [k]: (x.target as HTMLInputElement).value })} /></label>
          ))}
          <button class="knopf" type="submit">Speichern</button>
        </form>
        {meldung && <p class="meta" role="status">{meldung}</p>}
        <p class="meta">Aktuell: klein {chf(einsatz.klein)}, normal {chf(einsatz.normal)}, gross {chf(einsatz.gross)}.</p>
      </section>

      <hr class="trenner" />
      <QuellenSchluessel />

      <hr class="trenner" />
      <section>
        <p class="meta">Daten geladen {wann(daten.geladen)}. Trendwerk 3.4.</p>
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
  { n: "sec_kontakt", k: "sec", name: "SEC-Kontakt", wo: "deine E-Mail; die SEC verlangt einen Absender", url: "https://www.sec.gov/os/accessing-edgar-data" },
];
function QuellenSchluessel() {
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
    <section aria-labelledby="qs">
      <h2 id="qs" class="abschnitt-titel">Schlüssel für Datenquellen</h2>
      <p class="meta">Zweitquellen für die Kurse und der Absender für die SEC; nie angezeigt.</p>
      {SCHLUESSEL.map((s) => (
        <form key={s.n} class="felder abstand-o" onSubmit={(e) => speichern(e, s.n)}>
          <label class="feld">{s.name}: {stand?.[s.k] ? `hinterlegt seit ${datum(stand[s.k]!)}` : "fehlt"}
            <input type={s.k === "sec" ? "email" : "password"} autoComplete="off" spellcheck={false} placeholder={s.k === "sec" ? "E-Mail-Adresse" : "Schlüssel einfügen"} value={wert[s.n] || ""}
              onInput={(x) => setWert({ ...wert, [s.n]: (x.target as HTMLInputElement).value })} />
          </label>
          <p class="meta">Wo: <a href={s.url} target="_blank" rel="noopener noreferrer">{s.wo}</a></p>
          <button class="knopf" type="submit" disabled={!(wert[s.n] || "").trim()}>Speichern</button>
        </form>
      ))}
      {meldung && <p class="meta" role="status">{meldung}</p>}
    </section>
  );
}
