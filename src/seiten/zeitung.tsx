// Zeitung: die neueste Ausgabe ganz, darunter das Archiv. Ausgabe: Artikel mit Belegen, Haltungen, bester Kandidat,
// neue Calls, und offen gelegt, was Gegenleser und Faktenprüfer beigetragen haben.
import { useEffect, useMemo, useState } from "preact/hooks";
import { useApp, call as callVon } from "../kontext.js";
import { datum, datumLang, HALTUNG, kurs, pct, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Art, Blatt, Faktenlage, Leer, Lebenslauf, Ueberzeugung, Veraenderung, Zeichen } from "../ui.js";
import type { Ausgabe, CallVoll, Fakt } from "../typen.js";

const ART: Record<string, string> = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };

export function Zeitung() {
  const { daten } = useApp();
  const [erste, ...rest] = daten.ausgaben;
  if (!erste) {
    return <Leer titel="Die erste Ausgabe erscheint am nächsten Montag, Mittwoch oder Freitag um 7 Uhr.">
      Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie veröffentlicht hat, steht die Ausgabe hier.
    </Leer>;
  }
  return (
    <div class="spalte">
      <AusgabeAnsicht a={erste} />
      {rest.length > 0 && (
        <section aria-labelledby="archiv-titel">
          <hr class="trenner" />
          <h2 id="archiv-titel" style="font-size:var(--t-h3);margin-bottom:8px">Frühere Ausgaben</h2>
          <ul class="liste-schlicht">
            {rest.map((a) => (
              <li key={a.id}>
                <a href={`#/ausgabe/${a.id}`} style="color:inherit;text-decoration:none;display:block">
                  <div class="meta">{ART[a.art]} {a.art === "ausgabe" || a.art === "quartal" ? `Nr. ${a.nummer}` : ""}, {datumLang(a.veroeffentlicht_at)}</div>
                  <h3 style="margin-top:4px">{a.titel}</h3>
                  {a.lead && <p class="meta" style="margin:4px 0 0;font-size:var(--t-ui)">{a.lead.length > 180 ? a.lead.slice(0, 178) + "…" : a.lead}</p>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function AusgabeSeite({ id }: { id: string }) {
  const { daten } = useApp();
  const a = daten.ausgaben.find((x) => x.id === id);
  if (!a) return <Leer titel="Diese Ausgabe gibt es nicht.">Vielleicht ist der Link alt. <a href="#/">Zur neuesten Ausgabe</a></Leer>;
  return <div class="spalte"><p><a href="#/" class="meta">Zur neuesten Ausgabe</a></p><AusgabeAnsicht a={a} /></div>;
}

function AusgabeAnsicht({ a }: { a: Ausgabe }) {
  const { daten, chat } = useApp();
  const [quelle, setQuelle] = useState<string | null>(null);
  const [faktKarte, setFaktKarte] = useState<Map<string, Fakt>>(new Map());
  const texte = useMemo(() => [a.lead || "", ...a.inhalt.abschnitte.map((x) => x.text), ...(a.haltungen || []).map((h) => h.begruendung), a.bester_kandidat?.begruendung || ""], [a.id]);
  const belege = useMemo(() => belegliste(texte), [a.id]);
  const neue = daten.calls.filter((c) => c.ausgabe_id === a.id);
  useEffect(() => {
    const ids = belege.reihenfolge.filter((x) => x.startsWith("F-"));
    faktenLaden(ids, a.id).then(setFaktKarte).catch(() => {});
  }, [a.id]);
  const k = a.kennzahlen || {};
  return (
    <article aria-labelledby={`t-${a.id}`}>
      <header class="ausgabe-kopf">
        <div class="ausgabe-zeile">
          {(a.art === "ausgabe" || a.art === "quartal") && <span class="ausgabe-nr">Nr. {a.nummer}</span>}
          <span>{datumLang(a.veroeffentlicht_at)}, {zeit(a.veroeffentlicht_at)} Uhr</span>
          {a.art !== "ausgabe" && <span class="marke">{ART[a.art]}</span>}
          {a.probe && <span class="marke probe" title="Calls aus dem Probebetrieb zählen im Zeugnis getrennt">Probebetrieb</span>}
        </div>
        {a.dachzeile && <p class="dachzeile">{a.dachzeile}</p>}
        <h1 id={`t-${a.id}`} class="ausgabe-titel" style={a.dachzeile ? "" : "margin-top:16px"}>{a.titel}</h1>
        {a.lead && <Text text={a.lead} belege={belege} oeffnen={setQuelle} klasse="lead" />}
      </header>

      {a.inhalt.abschnitte.map((s, i) => (
        <section class="abschnitt" key={i}>{s.titel && <h2>{s.titel}</h2>}<Text text={s.text} belege={belege} oeffnen={setQuelle} /></section>
      ))}

      {a.bester_kandidat && (
        <aside class="kasten" aria-label="Bester Kandidat">
          <h3>Bester geprüfter Kandidat</h3>
          <div class="entscheid">
            <span class={`entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : "nein"}`}>{a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt"}</span>
            <span class="meta">{a.bester_kandidat.name} ({a.bester_kandidat.symbol})</span>
          </div>
          <Text text={a.bester_kandidat.begruendung} belege={belege} oeffnen={setQuelle} />
        </aside>
      )}

      {a.diesmal_nichts && <aside class="kasten" aria-label="Diesmal nichts"><h3>Diesmal nichts</h3><p class="lese" style="margin:0">Die Redaktion kauft in dieser Ausgabe nichts Neues.</p></aside>}

      {(a.haltungen || []).length > 0 && (
        <section class="abschnitt" aria-labelledby={`h-${a.id}`}>
          <h2 id={`h-${a.id}`}>Haltung zu den offenen Calls</h2>
          <ul class="liste-schlicht">
            {a.haltungen.map((h) => {
              const c = callVon(daten, h.call);
              return (
                <li key={h.call}>
                  <div class="zeile"><a href={`#/call/${h.call}`} class="call-name" style="color:inherit">{c?.name || h.call}</a><span class="marke">{HALTUNG[h.haltung] || h.haltung}</span></div>
                  <Text text={h.begruendung} belege={belege} oeffnen={setQuelle} />
                  {h.aenderung && Object.keys(h.aenderung).length > 0 && (
                    <p class="meta">Neu: {Object.entries(h.aenderung).map(([k2, v]) => `${k2 === "horizont_bis" ? "Horizont" : k2 === "kursziel" ? "Ziel" : k2 === "stopp" ? "Stopp" : "Plan"} ${typeof v === "number" ? kurs(v) : k2 === "horizont_bis" ? datum(String(v)) : String(v)}`).join(", ")}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {neue.length > 0 && (
        <section class="abschnitt" aria-labelledby={`n-${a.id}`}>
          <h2 id={`n-${a.id}`}>{neue.length === 1 ? "Neuer Call" : "Neue Calls"}</h2>
          {neue.map((c) => <CallKarte key={c.id} c={c} />)}
        </section>
      )}

      <section class="abschnitt" aria-label="So entstand diese Ausgabe">
        <details class="mehr">
          <summary>So entstand diese Ausgabe</summary>
          <div class="lese" style="font-size:1rem">
            <p>Statut {a.statut_version}. Faktenprüfung: {String(k.aussagen_geprueft ?? a.faktenpruefung?.geprueft ?? "–")} Aussagen geprüft, {String(k.aussagen_gestrichen ?? (a.faktenpruefung?.gestrichen || []).length)} beanstandet und gestrichen oder neu belegt.</p>
            {(a.faktenpruefung?.gestrichen || []).length > 0 && <ul>{a.faktenpruefung.gestrichen!.map((g, i) => <li key={i}><s>{g.satz}</s>{g.grund ? ` – ${g.grund}` : ""}</li>)}</ul>}
            {(a.gegenlesung || []).length > 0 && <>
              <p><strong>Einwände des Gegenlesers und Antworten des Autors</strong></p>
              {a.gegenlesung.map((g, i) => <p key={i}>{i + 1}. {g.einwand}<br /><em>Antwort:</em> {g.antwort}{g.geaendert ? " (geändert)" : ""}</p>)}
            </>}
            {Object.keys(a.modelle || {}).length > 0 && <p class="meta">Modelle: {Object.entries(a.modelle).map(([r, m]) => `${r} ${m}`).join(", ")}.
              {Object.keys(a.tokens || {}).length > 0 && ` Gemessene Tokens: ${Object.entries(a.tokens).map(([r, t]) => `${r} ${t.toLocaleString("de-CH")}`).join(", ")}.`}</p>}
          </div>
        </details>
      </section>

      <div class="knopfreihe">
        <button class="knopf leise" onClick={() => chat({ art: "ausgabe", id: a.id, titel: a.titel })}><Zeichen n="frage" />Frage zu dieser Ausgabe</button>
        {belege.reihenfolge.length > 0 && <button class="knopf leise" onClick={() => setQuelle(belege.reihenfolge[0])}>Alle {belege.reihenfolge.length} Quellen</button>}
      </div>

      {quelle && <Quellen belege={belege.reihenfolge} aktiv={quelle} fakten={faktKarte} zu={() => setQuelle(null)} />}
    </article>
  );
}

export function Quellen({ belege, aktiv, fakten, zu }: { belege: string[]; aktiv: string; fakten: Map<string, Fakt>; zu: () => void }) {
  useEffect(() => { document.getElementById(`q-${aktiv}`)?.scrollIntoView({ block: "center" }); }, [aktiv]);
  return (
    <Blatt titel="Quellen" zu={zu}>
      <ol class="quellen">
        {belege.map((id, i) => {
          const f = fakten.get(id);
          const d = id.startsWith("D:") ? id.split(":") : null;
          return (
            <li key={id} id={`q-${id}`} class={id === aktiv ? "aktiv" : ""}>
              <span class="nr">{i + 1}</span>
              <div>
                {d ? <div class="aussage">{d[1] === "KURS" ? `Kurs von ${d[2]} am ${datum(d[3])}` : `Datenreihe ${d[2]} (${d[1]}) am ${datum(d[3])}`}, aus dem Kursarchiv gerechnet.</div>
                  : f ? <>
                    <div class="aussage">{f.aussage}</div>
                    {f.original && <p class="meta" style="margin:4px 0">Original: «{f.original}»{f.uebersetzung ? ` – ${f.uebersetzung}` : ""}</p>}
                    <div class="meta" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
                      <span class={`stufe ${f.stufe}`} title={f.stufe === "A" ? "Primärquelle" : f.stufe === "B" ? "Etabliertes Medium oder Datenanbieter" : "Übrige Quelle"}>Stufe {f.stufe}</span>
                      <a href={f.quelle_url} target="_blank" rel="noopener noreferrer">{f.quelle_titel || new URL(f.quelle_url).hostname}</a>
                      <span>{datum(f.quelle_datum)}</span>
                    </div>
                  </> : <div class="meta">Beleg {id} wird geladen.</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </Blatt>
  );
}

export function CallKarte({ c }: { c: CallVoll }) {
  const s = c.stand, e = s?.ergebnis;
  return (
    <a class="karte" href={`#/call/${c.id}`}>
      <div class="karte-kopf">
        <div>
          <div class="call-name">{c.name}</div>
          <div class="call-symbol">{c.symbol}, {c.id}</div>
        </div>
        <div class="call-ergebnis">
          {e ? <><div class="wert"><Veraenderung x={e.relativ_welt} /></div><div class="meta">gegen die Welt</div></>
            : s?.verpasst ? <><div class="wert"><Veraenderung x={s.verpasst.relativ_welt} /></div><div class="meta">verpasst</div></>
            : <div class="meta">{s ? zustandKurz(s.zustand) : "noch nicht bewertet"}</div>}
        </div>
      </div>
      <div class="call-zeile"><Art art={c.art} /><Ueberzeugung w={c.ueberzeugung} /><Faktenlage w={c.faktenlage} /></div>
      <Lebenslauf c={c} />
      {e && <p class="meta" style="margin:10px 0 0">Ergebnis nach Kosten {pct(e.netto_chf)}, Welt {pct(e.welt_netto_chf)}, Thema {pct(e.thema_netto_chf)}; {e.art === "realisiert" ? "abgeschlossen" : `Stand ${datum(s?.letzter?.datum)}`}</p>}
    </a>
  );
}

export function zustandKurz(z: string): string {
  return ({ wartet: "wartet auf die Eröffnung", order_offen: "Order offen", nicht_ausgefuehrt: "nicht ausgeführt", zurueckgezogen: "zurückgezogen",
    verfallen: "verfallen", laufend: "läuft", faellig: "fällig", geschlossen: "abgeschlossen" } as Record<string, string>)[z] || z;
}
