// Betrieb: Läufe mit Modellen und gemessenen Tokens, Statut (in Kraft, Vorschläge mit Ja/Nein), Datenqualität, Einstellungen.
import { useState } from "preact/hooks";
import { useApp } from "../kontext.js";
import { einstellungSetzen, statutEntscheiden, vergessen, client, TEST } from "../daten.js";
import { chf, datum, wann } from "../format.js";
import { Blatt, Hinweis } from "../ui.js";
import type { Statut } from "../typen.js";

const LAUF: Record<string, string> = { ausgabe: "Redaktion: Ausgabe", eilmeldung: "Redaktion: Eilmeldung", quartal: "Ombudsmann", these: "Redaktion: These",
  auskunft: "Auskunft", "werk-alles": "Werk: Kurse, Bewertung, Depot", "werk-markt": "Werk: Kurse und Bewertung", "werk-depot": "Werk: Depot", "werk-daten": "Werk: Datenfakten" };
const STATUS: Record<string, string> = { ok: "erledigt", teilweise: "teilweise", fehler: "Fehler", nichts: "nichts zu tun", laeuft: "läuft" };

const QUELLE: Record<string, string> = {
  ok: "läuft", nicht_gebraucht: "heute nicht gebraucht", schluessel_fehlt: "ohne Schlüssel, Stooq verlangt seit 2026 einen",
  schluessel_abgelehnt: "Schlüssel abgelehnt", tageslimit: "Tageslimit erreicht", keine_antwort: "keine Antwort", leer: "ohne Daten",
};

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
    quellen?: Record<string, { geprueft?: number; status?: string }> } | undefined;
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
        <div key={s.version} style="margin-bottom:16px">
          <Hinweis achtung>Der Ombudsmann schlägt Statut {s.version} vor: {s.begruendung}
            <div class="knopfreihe" style="margin-top:8px"><button class="knopf" onClick={() => setStatut(s)}>Vorschlag lesen und entscheiden</button></div>
          </Hinweis>
        </div>
      ))}

      <section aria-labelledby="laeufe">
        <h2 id="laeufe" style="font-size:var(--t-h3);margin-bottom:6px">Läufe</h2>
        <p class="meta" style="margin-top:0">Redaktion Mo, Mi, Fr ab 4:47; Eilmeldung an Börsentagen um 23:53; Auskunft um 7:41, 12:41, 18:41 und 21:41; Werk nach US-Börsenschluss.</p>
        <ul class="liste-schlicht">
          {daten.laeufe.map((l) => (
            <li key={l.id}>
              <div class="zeile"><strong style="font-weight:500">{LAUF[l.art] || l.art}</strong><span class="marke">{STATUS[l.status] || l.status}</span></div>
              <div class="meta">{wann(l.start_at)}{l.ende_at ? ` bis ${wann(l.ende_at).replace(/^.*, /, "")}` : ""}{l.text ? `; ${l.text}` : ""}</div>
              {tokensSumme(l.tokens) > 0 && <div class="meta">Gemessene Tokens: {Object.entries(l.tokens).map(([r, t]) => `${r} ${Number(t).toLocaleString("de-CH")}`).join(", ")}</div>}
            </li>
          ))}
          {!daten.laeufe.length && <li class="meta">Noch keine Läufe.</li>}
        </ul>
      </section>

      <hr class="trenner" />
      <section aria-labelledby="statut">
        <h2 id="statut" style="font-size:var(--t-h3)">Statut</h2>
        {inKraft ? <p>In Kraft: Fassung {inKraft.version}{inKraft.version.startsWith("0.") ? " (Probebetrieb)" : ""}, seit {datum(inKraft.entschieden_at || inKraft.vorgeschlagen_at)}. <button class="knopf leise" style="min-height:36px" onClick={() => setStatut(inKraft)}>Lesen</button></p> : <p class="meta">Kein Statut in Kraft.</p>}
      </section>

      <hr class="trenner" />
      <section aria-labelledby="dq">
        <h2 id="dq" style="font-size:var(--t-h3)">Datenqualität</h2>
        {dq ? <p>Stand {datum(dq.stand)}: {dq.reihen} Kursreihen, {dq.gegengeprueft} mit Zweitquelle geprüft, {dq.abweichung_ueber_2_prozent} mit Abweichung über 2 %, {dq.ohne_yahoo} ohne Antwort von Yahoo.</p> : <p class="meta">Noch kein Werk-Lauf.</p>}
        {dq?.quellen ? <p class="meta">Zweitquellen: Devisen gegen die Referenzkurse der EZB ({quelleText(dq.quellen.ezb_devisen)}), Aktien und ETF gegen Stooq ({quelleText(dq.quellen.stooq_aktien)}).</p> : null}
      </section>

      <hr class="trenner" />
      <section aria-labelledby="einst">
        <h2 id="einst" style="font-size:var(--t-h3)">Einsatz in der Ordermaske</h2>
        <p class="meta" style="margin-top:4px">Der Autor nennt den Einsatz in Worten, weil er dein Depot nicht kennt. Hier legst du fest, welcher Betrag die Ordermaske vorschlägt.</p>
        <form onSubmit={speichern} style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;align-items:end">
          {(["klein", "normal", "gross"] as const).map((k) => (
            <label class="feld" key={k}>{k} (CHF)<input inputMode="numeric" value={e[k]} onInput={(x) => setE({ ...e, [k]: (x.target as HTMLInputElement).value })} /></label>
          ))}
          <button class="knopf" type="submit" style="grid-column:1/-1;justify-self:start">Speichern</button>
        </form>
        {meldung && <p class="meta" role="status">{meldung}</p>}
        <p class="meta">Aktuell: klein {chf(einsatz.klein)}, normal {chf(einsatz.normal)}, gross {chf(einsatz.gross)}.</p>
      </section>

      <hr class="trenner" />
      <section>
        <p class="meta">Daten geladen {wann(daten.geladen)}. Trendwerk 3.</p>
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
      <div class="statut-text" style="margin-top:12px">{s.text}</div>
      {s.status === "vorgeschlagen" && (
        <div class="knopfreihe"><button class="knopf" onClick={() => entscheiden(true)}>Ja, in Kraft setzen</button><button class="knopf leise" onClick={() => entscheiden(false)}>Ablehnen</button></div>
      )}
      {meldung && <p class="meta" role="status">{meldung}</p>}
    </Blatt>
  );
}
