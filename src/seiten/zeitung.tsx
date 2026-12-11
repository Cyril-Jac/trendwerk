// Heute: zuerst die Antwort auf «Muss ich etwas tun?» (Entscheid, offene Calls mit Kursleiter, Duell, Termine, Märkte),
// dann die neueste Ausgabe ganz und das Archiv. Ausgabe: Artikel mit Belegen, Haltungen, bester Kandidat, neue Calls,
// und offen gelegt, was Gegenleser und Faktenprüfer beigetragen haben.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { call as callVon, duell, offen, useApp } from "../kontext.js";
import { datum, datumLang, HALTUNG, heuteIso, kurs, laenge, marktName, pct, quellen, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import { Art, Blatt, fahrplanStand, Haltungsmarke, Kursleiter, Leer, Merkmale, NaechsterPunkt, Veraenderung, Zeichen } from "../ui.js";
import type { Ausgabe, CallVoll, Daten, Fakt, Markt } from "../typen.js";
import { Boersenuhr } from "../boersenuhr.js";

const ART: Record<string, string> = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
const titelzeile = (a: Ausgabe) => [ART[a.art] + (a.art === "ausgabe" || a.art === "quartal" ? ` Nr. ${a.nummer}` : ""), datumLang(a.veroeffentlicht_at)].join(" · ");

export function Zeitung() {
  const { daten } = useApp();
  const [erste, ...rest] = daten.ausgaben;
  if (!erste) {
    return <Leer titel="Die erste Ausgabe erscheint am nächsten Montag, Mittwoch oder Freitag um 7 Uhr.">
      Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie veröffentlicht hat, steht die Ausgabe hier.
    </Leer>;
  }
  return (
    <div class="heute-raster">
      <Heute />
      <div class="heute-haupt">
        <AusgabeAnsicht a={erste} ohneBlaettern />
        {rest.length > 0 && (
          <section class="archiv" aria-labelledby="archiv-titel">
            <hr class="trenner" />
            <h2 id="archiv-titel">Frühere Ausgaben</h2>
            <ul class="liste-schlicht">
              {rest.map((a) => (
                <li key={a.id}>
                  <a class="block" href={`#/ausgabe/${a.id}`}>
                    <div class="meta">{titelzeile(a)}</div>
                    <h3>{a.titel}</h3>
                    {a.lead && <p class="meta">{a.lead.length > 180 ? a.lead.slice(0, 178) + "…" : a.lead}</p>}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Heute
function entscheid(d: Daten) {
  // Was seit der letzten regulären Ausgabe erschienen ist (Eilmeldungen danach eingeschlossen)
  const bis = d.ausgaben.findIndex((a) => a.art === "ausgabe");
  const neu = d.ausgaben.slice(0, bis < 0 ? 1 : bis + 1);
  const haupt = neu.find((a) => a.art === "ausgabe") || neu[0];
  const ids = new Set(neu.map((a) => a.id));
  const kaeufe = d.calls.filter((c) => ids.has(c.ausgabe_id) && c.art === "kauf" && offen(c));
  // je Call nur die neueste Haltung (eine Eilmeldung nach der Ausgabe ersetzt deren Haltung)
  const gesehen = new Set<string>();
  const haltungen = neu.flatMap((a) => a.haltungen || []).filter((h) => !gesehen.has(h.call) && !!gesehen.add(h.call));
  const istKauf = (id: string) => callVon(d, id)?.art !== "warnung";
  const raus = haltungen.filter((h) => h.haltung === "raus" && istKauf(h.call)).map((h) => callVon(d, h.call)?.name || h.call);
  const zurueck = haltungen.filter((h) => h.haltung === "raus" && !istKauf(h.call)).map((h) => callVon(d, h.call)?.name || h.call);
  const anders = haltungen.filter((h) => h.haltung !== "bleibt" && h.haltung !== "raus");
  const nRaus = raus.length + zurueck.length;
  const bleibt = haltungen.filter((h) => h.haltung === "bleibt").length;
  const satz = kaeufe.length ? `Neuer Kauf: ${kaeufe.map((c) => c.name).join(", ")}`
    : raus.length ? `Verkaufen: ${raus.join(", ")}`
    : haupt?.bester_kandidat?.kaufen ? `Kaufen: ${haupt.bester_kandidat.name}` : "Kein neuer Kauf";
  const punkte: string[] = [];
  if (haltungen.length) {
    punkte.push(anders.length || nRaus
      ? `Haltungen: ${bleibt} bleiben${nRaus ? `, ${nRaus} raus` : ""}${anders.length ? `, ${anders.length} geändert` : ""}`
      : bleibt === 1 ? "Der offene Call bleibt wie er ist" : `Alle ${bleibt} offenen Calls bleiben, wie sie sind`);
  }
  if (zurueck.length) punkte.push(`Warnung zurückgenommen: ${zurueck.join(", ")}`);
  const k = haupt?.bester_kandidat;
  if (k && !k.kaufen) punkte.push(`Bester Kandidat ${k.name}: nicht jetzt`);
  if (haupt?.diesmal_nichts) punkte.push("Die Redaktion kauft diesmal nichts Neues");
  return { satz, punkte };
}

function termine(d: Daten) {
  const heute = heuteIso();
  const t: { d: string; was: string }[] = [];
  for (const c of d.calls.filter(offen)) {
    if (c.stand?.zustand === "order_offen" && c.ausfuehrung.gueltig_bis) t.push({ d: c.ausfuehrung.gueltig_bis, was: `${c.name}: Order läuft ab` });
    for (const f of fahrplanStand(c)) if (f.urteil === "offen" || f.urteil === "faellig") t.push({ d: f.erwartet_bis, was: `${c.name}: ${f.ereignis}` });
    t.push({ d: c.stand?.horizont_bis || c.horizont_bis, was: `${c.name}: Horizont` });
  }
  return t.filter((x) => x.d >= heute).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 4);
}

function Heute() {
  const { daten } = useApp();
  const e = entscheid(daten);
  const offene = daten.calls.filter(offen).slice().reverse();
  const orders = offene.filter((c) => c.stand?.zustand === "order_offen");
  const du = duell(daten);
  const markt = daten.stand.markt as Markt | undefined;
  const tl = termine(daten);
  return (
    <section class="heute" aria-labelledby="heute-titel">
      <div class="heute-kopf"><h2 id="heute-titel">Heute</h2><span class="meta">{datumLang(heuteIso())}</span></div>
      <Boersenuhr />
      <p class="heute-entscheid">{e.satz}</p>
      <ul class="heute-punkte">
        {e.punkte.map((p) => <li key={p}>{p}</li>)}
        {orders.map((c) => <li key={c.id}>Order offen: {c.name}{c.ausfuehrung.typ === "limit" ? `, Limit ${kurs(c.ausfuehrung.limit, c.waehrung)}` : ""}</li>)}
      </ul>

      {offene.length > 0 && <>
        <h3>Offene Calls</h3>
        {offene.map((c) => {
          const r = ergebnisAnzeige(c);
          return (
            <a class="heute-call" key={c.id} href={`#/call/${c.id}`}>
              <div class="zeile"><b>{c.name}</b><span>{r.wert != null ? <Veraenderung x={r.wert} neutral={r.neutral} /> : <span class="meta">{r.etikett}</span>}</span></div>
              <div class="zeile meta"><Art art={c.art} /><span>{r.wert != null ? r.etikett : ""}</span></div>
              <Kursleiter c={c} klein />
            </a>
          );
        })}
      </>}

      {du && du.autor.n + du.du.n > 0 && (
        <a class="duell-streifen" href="#/duell" aria-label={`Duell: Autor ${pct(du.autor.mittel_relativ_welt)}, du ${pct(du.du.mittel_relativ_welt)}, je Idee gegen die Welt`}>
          <span><span class="kapital">Autor</span><span class="zahl"><Veraenderung x={du.autor.mittel_relativ_welt} /></span></span>
          <span><span class="kapital">Du</span><span class="zahl"><Veraenderung x={du.du.mittel_relativ_welt} /></span></span>
        </a>
      )}
      {du && <p class="meta">Duell: im Mittel je Idee gegen die Welt, nach Kosten</p>}

      {tl.length > 0 && <>
        <h3>Nächste Termine</h3>
        <ul class="zeilen termine">{tl.map((x, i) => <li key={i}><span>{datum(x.d)}</span><span>{x.was}</span></li>)}</ul>
      </>}

      {markt && markt.werte.length > 0 && <>
        <h3>Märkte · Schluss {datum(markt.stand, false)}</h3>
        <ul class="zeilen maerkte">{markt.werte.slice(0, 6).map((m) => <li key={m.symbol}><span title={m.name}>{marktName(m.symbol, m.name)}</span><Veraenderung x={m.d1} /></li>)}</ul>
      </>}
    </section>
  );
}

// ------------------------------------------------------------------ Einzelne Ausgabe (mit Blättern)
export function AusgabeSeite({ id }: { id: string }) {
  const { daten } = useApp();
  const a = daten.ausgaben.find((x) => x.id === id);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!a) return <Leer titel="Diese Ausgabe gibt es nicht.">Vielleicht ist der Link alt. <a href="#/">Zur neuesten Ausgabe</a></Leer>;
  const i = daten.ausgaben.indexOf(a);
  const wischen = (e: TouchEvent) => {
    const s = start.current, t = e.changedTouches[0];
    start.current = null;
    if ((e.target as Element).closest?.(".blatt")) return;   // Wischen in einem Blatt blättert nicht die Ausgabe dahinter
    if (!s || !t || Math.abs(t.clientY - s.y) > 50) return;
    const ziel = t.clientX - s.x > 80 ? daten.ausgaben[i - 1] : t.clientX - s.x < -80 ? daten.ausgaben[i + 1] : null;
    if (ziel) location.hash = i - 1 === 0 && ziel === daten.ausgaben[0] ? "#/" : `#/ausgabe/${ziel.id}`;
  };
  return (
    <div class="spalte" onTouchStart={(e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }} onTouchEnd={wischen}>
      <p><a href="#/" class="meta">Zur neuesten Ausgabe</a></p>
      <AusgabeAnsicht a={a} />
    </div>
  );
}

function AusgabeAnsicht({ a, ohneBlaettern }: { a: Ausgabe; ohneBlaettern?: boolean }) {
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
  const i = daten.ausgaben.indexOf(a), neuer = daten.ausgaben[i - 1], aelter = daten.ausgaben[i + 1];
  return (
    <article aria-labelledby={`t-${a.id}`}>
      <header class="ausgabe-kopf">
        <div class="ausgabe-zeile">
          {(a.art === "ausgabe" || a.art === "quartal") ? <span class="ausgabe-nr">Nr. {a.nummer}</span> : <span class="marke achtung">{ART[a.art]}</span>}
          <span>{datumLang(a.veroeffentlicht_at)}, {zeit(a.veroeffentlicht_at)} Uhr</span>
        </div>
        {a.dachzeile && a.dachzeile !== ART[a.art] && <p class="dachzeile">{a.dachzeile}</p>}
        <h1 id={`t-${a.id}`} class="ausgabe-titel">{a.titel}</h1>
        {a.lead && <Text text={a.lead} belege={belege} oeffnen={setQuelle} klasse="lead" />}
      </header>

      {a.inhalt.abschnitte.map((s, j) => (
        <section class="abschnitt" key={j}>{s.titel && <h2>{s.titel}</h2>}<Text text={s.text} belege={belege} oeffnen={setQuelle} /></section>
      ))}

      {a.bester_kandidat && (
        <aside class="kasten" aria-label="Bester Kandidat">
          <h3>Bester geprüfter Kandidat</h3>
          <div class="entscheid">
            <span class={`entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : ""}`}>{a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt"}</span>
            <span class="meta">{a.bester_kandidat.name} ({a.bester_kandidat.symbol})</span>
          </div>
          <Text text={a.bester_kandidat.begruendung} belege={belege} oeffnen={setQuelle} />
        </aside>
      )}

      {a.diesmal_nichts && <aside class="kasten" aria-label="Diesmal nichts"><h3>Diesmal nichts</h3><p class="lese">Die Redaktion kauft in dieser Ausgabe nichts Neues.</p></aside>}

      {(a.haltungen || []).length > 0 && (
        <section class="abschnitt" aria-labelledby={`h-${a.id}`}>
          <h2 id={`h-${a.id}`}>Haltung zu den offenen Calls</h2>
          <ul class="liste-schlicht">
            {a.haltungen.map((h) => {
              const c = callVon(daten, h.call);
              return (
                <li key={h.call}>
                  <div class="zeile"><a href={`#/call/${h.call}`} class="call-link">{c?.name || h.call}</a><Haltungsmarke h={h.haltung} text={HALTUNG[h.haltung] || h.haltung} /></div>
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
          <ul class="call-liste">{neue.map((c) => <li key={c.id}><CallEintrag c={c} /></li>)}</ul>
        </section>
      )}

      <div class="knopfreihe">
        <button class="knopf leise" onClick={() => chat({ art: "ausgabe", id: a.id, titel: a.titel })}><Zeichen n="frage" />Frage zu dieser Ausgabe</button>
        {belege.reihenfolge.length > 0 && <button class="knopf leise" onClick={() => setQuelle(belege.reihenfolge[0])}>{quellen(belege.reihenfolge.length)}</button>}
      </div>

      <details class="mehr abstand-o">
        <summary>So entstand diese Ausgabe</summary>
        <div class="lese klein">
          <p>Statut {a.statut_version}. Faktenprüfung: {String(k.aussagen_geprueft ?? a.faktenpruefung?.geprueft ?? "–")} Aussagen geprüft, {String(k.aussagen_gestrichen ?? (a.faktenpruefung?.gestrichen || []).length)} beanstandet und gestrichen oder neu belegt.</p>
          {(a.faktenpruefung?.gestrichen || []).length > 0 && <ul>{a.faktenpruefung.gestrichen!.map((g, j) => <li key={j}><s>{g.satz}</s>{g.grund ? ` – ${g.grund}` : ""}</li>)}</ul>}
          {(a.gegenlesung || []).length > 0 && <>
            <p><strong>Einwände des Gegenlesers und Antworten des Autors</strong></p>
            {a.gegenlesung.map((g, j) => <p key={j}>{j + 1}. {g.einwand}<br /><em>Antwort:</em> {g.antwort}{g.geaendert ? " (geändert)" : ""}</p>)}
          </>}
          {Object.keys(a.modelle || {}).length > 0 && <p class="meta">Modelle: {Object.entries(a.modelle).map(([r, m]) => `${r} ${m}`).join(", ")}.
            {Object.keys(a.tokens || {}).length > 0 && ` Gemessene Tokens: ${Object.entries(a.tokens).map(([r, t]) => `${r} ${t.toLocaleString("de-CH")}`).join(", ")}.`}</p>}
        </div>
      </details>

      {!ohneBlaettern && (neuer || aelter) && (
        <nav class="blaettern" aria-label="Weitere Ausgaben">
          {neuer && <a class="neuer" href={i === 1 ? "#/" : `#/ausgabe/${neuer.id}`}><span class="kapital">← Neuer</span><b>{neuer.titel}</b></a>}
          {aelter && <a class="frueher" href={`#/ausgabe/${aelter.id}`}><span class="kapital">Früher →</span><b>{aelter.titel}</b></a>}
        </nav>
      )}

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
                    {f.original && <p class="meta">Original: «{f.original}»{f.uebersetzung ? ` – ${f.uebersetzung}` : ""}</p>}
                    <div class="meta zeile">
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

// ------------------------------------------------------------------ Call in Listen
/** Die eine Zahl, die bei einem Call zählt, mit eindeutiger Bedeutung. Entgangenes ist neutral, nie grün. */
export function ergebnisAnzeige(c: CallVoll): { wert: number | null; etikett: string; neutral?: boolean; zusatz?: string } {
  const s = c.stand, e = s?.ergebnis;
  const fertig = e?.art === "realisiert";
  if (e && c.art === "kauf") return { wert: e.netto_chf ?? e.brutto_chf, etikett: fertig ? "Ergebnis nach Kosten" : "seit Einstieg, nach Kosten", zusatz: `gegen die Welt ${pct(e.relativ_welt)}` };
  if (e) {
    const recht = (e.relativ_welt ?? 0) >= 0;
    return { wert: e.relativ_welt ?? null, etikett: `Warnung ${fertig ? "lag" : "liegt"} ${recht ? "richtig" : "falsch"}`, zusatz: `Titel in CHF ${pct(e.brutto_chf)}` };
  }
  if (s?.verpasst) return { wert: s.verpasst.instrument, neutral: true, etikett: s.zustand === "order_offen" ? "entgangen, Limit nicht erreicht" : "entgangen, nicht ausgeführt" };
  return { wert: null, etikett: s ? zustandKurz(s.zustand) : "noch nicht bewertet" };
}

export function CallEintrag({ c }: { c: CallVoll }) {
  const r = ergebnisAnzeige(c);
  return (
    <a class="call-eintrag" href={`#/call/${c.id}`}>
      <div class="call-kopf">
        <div>
          <div class="etiketten"><Art art={c.art} /><span class="marke">{c.stand ? zustandKurz(c.stand.zustand) : "neu"}</span></div>
          <h2 class={`call-name ${laenge(c.name)}`} title={c.name}>{c.name}</h2>
          <div class="call-symbol">{c.symbol} · seit {datum(c.veroeffentlicht_at)}</div>
        </div>
        <div class="call-ergebnis">
          {r.wert != null && <div class="wert"><Veraenderung x={r.wert} neutral={r.neutral} /></div>}
          <div class="etikett">{r.etikett}</div>
          {r.zusatz && <div class="etikett">{r.zusatz}</div>}
        </div>
      </div>
      <Kursleiter c={c} klein />
      <NaechsterPunkt c={c} />
      <Merkmale c={c} />
    </a>
  );
}

export function zustandKurz(z: string): string {
  return ({ wartet: "wartet auf die Eröffnung", order_offen: "Order offen", nicht_ausgefuehrt: "nicht ausgeführt", zurueckgezogen: "zurückgezogen",
    verfallen: "verfallen", laufend: "läuft", faellig: "fällig", geschlossen: "abgeschlossen" } as Record<string, string>)[z] || z;
}

