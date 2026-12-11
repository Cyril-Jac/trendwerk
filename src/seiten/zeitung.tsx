// Heute: ein Briefing auf einem Bildschirm (Kernsätze der Ausgabe, was zu tun ist, Märkte, Duell) und das
// Inhaltsverzeichnis. Gelesen wird kapitelweise (#/ausgabe/<id>/<n>, Wischen zwischen den Kapiteln), am Stück unter
// #/ausgabe/<id>/ganz. Die Ausgabe selbst: Artikel mit Belegen, Haltungen, bester Kandidat, neue Calls, Entstehung.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { call as callVon, duell, offen, useApp } from "../kontext.js";
import { datum, datumLang, HALTUNG, heuteIso, kurs, laenge, marktName, pct, quellen, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import type { Belegliste } from "../text.js";
import { Art, Blatt, fahrplanStand, Haltungsmarke, Kursleiter, Leer, Merkmale, NaechsterPunkt, Veraenderung, Zeichen } from "../ui.js";
import type { Ausgabe, CallVoll, Daten, Fakt, Markt } from "../typen.js";
import { Boersenuhr } from "../boersenuhr.js";
import { alsGelesen, entscheidTexte, gelesen, kandidatenKapitel, kandidatenVon, kapitelVon, kernsaetze, lesezeit, vorschau } from "../kapitel.js";
import type { KandidatKurz } from "../kapitel.js";

const ART: Record<string, string> = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
const titelzeile = (a: Ausgabe) => [ART[a.art] + (a.art === "ausgabe" || a.art === "quartal" ? ` Nr. ${a.nummer}` : ""), datumLang(a.veroeffentlicht_at)].join(" · ");
const uebersicht = (d: Daten, a: Ausgabe) => d.ausgaben[0]?.id === a.id ? "#/" : `#/ausgabe/${a.id}`;

export function Zeitung() {
  const { daten } = useApp();
  const [erste, ...rest] = daten.ausgaben;
  if (!erste) {
    return <Leer titel="Die erste Ausgabe erscheint am nächsten Montag, Mittwoch oder Freitag um 7 Uhr.">
      Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie veröffentlicht hat, steht die Ausgabe hier.
    </Leer>;
  }
  return (
    <div class="briefing">
      <AusgabeKopf a={erste} />
      <div class="b-rechts"><Heute /><Nebenbei /></div>
      <Inhalt a={erste} />
      {rest.length > 0 && (
        <section class="archiv" aria-labelledby="archiv-titel">
          <h2 id="archiv-titel" class="abschnitt-titel">Frühere Ausgaben</h2>
          <ul class="liste-schlicht">
            {rest.slice(0, 6).map((a) => (
              <li key={a.id}><a class="block" href={`#/ausgabe/${a.id}`}><div class="meta">{titelzeile(a)}</div><h3>{a.titel}</h3></a></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Kopf und Inhaltsverzeichnis
function AusgabeKopf({ a }: { a: Ausgabe }) {
  const { daten } = useApp();
  const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
  const min = k.reduce((s, x) => s + lesezeit(x.text), 0);
  return (
    <header class="ausgabe-kopf b-kopf">
      <div class="ausgabe-zeile">
        {(a.art === "ausgabe" || a.art === "quartal") ? <span class="ausgabe-nr">Nr. {a.nummer}</span> : <span class="marke achtung">{ART[a.art]}</span>}
        <span>{datumLang(a.veroeffentlicht_at)}, {zeit(a.veroeffentlicht_at)} Uhr · {min} Min.</span>
      </div>
      <h1 id={`t-${a.id}`} class="ausgabe-titel">{a.titel}</h1>
      <ul class="kernsaetze">{kernsaetze(a).map((s, i) => <li key={i}>{s}</li>)}</ul>
    </header>
  );
}

function Inhalt({ a }: { a: Ausgabe }) {
  const { daten } = useApp();
  const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
  const g = gelesen(a.id);
  return (
    <section class="inhalt" aria-labelledby={`i-${a.id}`}>
      <h2 id={`i-${a.id}`} class="abschnitt-titel">Die Ausgabe in {k.length} Kapiteln</h2>
      <ol class="kapitel-liste">
        {k.map((x, i) => (
          <li key={i}>
            <a href={`#/ausgabe/${a.id}/${i + 1}`} class={g.has(i + 1) ? "gelesen" : ""}>
              <span class="kap-nr" aria-label={g.has(i + 1) ? "gelesen" : undefined}>{g.has(i + 1) ? <Zeichen n="haken" /> : i + 1}</span>
              <span class="kap-text"><b>{x.titel}</b><span class="meta">{x.art === "entscheide" ? entscheidVorschau(a) : vorschau(x.text)}</span></span>
              <span class="meta kap-zeit">{lesezeit(x.text)} Min.</span>
            </a>
          </li>
        ))}
      </ol>
      <p class="meta abstand-o"><a href={`#/ausgabe/${a.id}/ganz`}>Ganze Ausgabe am Stück lesen</a></p>
    </section>
  );
}
function entscheidVorschau(a: Ausgabe): string {
  const t: string[] = [];
  if ((a.haltungen || []).length) t.push(`${a.haltungen.length} ${a.haltungen.length === 1 ? "Haltung" : "Haltungen"} zu offenen Calls`);
  if (a.bester_kandidat) t.push(`bester Kandidat ${a.bester_kandidat.name}: ${a.bester_kandidat.kaufen ? "kaufen" : "nicht jetzt"}`);
  if (a.diesmal_nichts) t.push("diesmal nichts Neues");
  return t.join(" · ") || "Neue Calls dieser Ausgabe";
}

// ------------------------------------------------------------------ Heute (was zu tun ist)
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
  return t.filter((x) => x.d >= heute).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3);
}

function Heute() {
  const { daten } = useApp();
  const e = entscheid(daten);
  const offene = daten.calls.filter(offen).slice().reverse();
  const orders = offene.filter((c) => c.stand?.zustand === "order_offen");
  const markt = daten.stand.markt as Markt | undefined;
  return (
    <section class="heute" aria-labelledby="heute-titel">
      <div class="heute-kopf"><h2 id="heute-titel">Zu tun</h2><span class="meta">{datumLang(heuteIso())}</span></div>
      <p class="heute-entscheid">{e.satz}</p>
      <ul class="heute-punkte">
        {e.punkte.map((p) => <li key={p}>{p}</li>)}
        {orders.map((c) => <li key={c.id}>Order offen: {c.name}{c.ausfuehrung.typ === "limit" ? `, Limit ${kurs(c.ausfuehrung.limit, c.waehrung)}` : ""}</li>)}
      </ul>

      {offene.length > 0 && <ul class="zeilen heute-calls">
        {offene.map((c) => {
          const r = ergebnisAnzeige(c);
          return (
            <li key={c.id}><a href={`#/call/${c.id}`}>
              <span class="hc-name"><Art art={c.art} /> <b title={c.name}>{c.name}</b></span>
              <span>{r.wert != null ? <Veraenderung x={r.wert} neutral={r.neutral} /> : <span class="meta">{r.etikett}</span>}</span>
            </a></li>
          );
        })}
      </ul>}

      {markt && markt.werte.length > 0 && (
        <ul class="maerkte-leiste" tabIndex={0} aria-label={`Märkte, Schluss ${datum(markt.stand, false)}, seitlich verschiebbar`}>
          {markt.werte.slice(0, 8).map((m) => <li key={m.symbol}><span title={m.name}>{marktName(m.symbol, m.name)}</span> <Veraenderung x={m.d1} /></li>)}
        </ul>
      )}

    </section>
  );
}

// Duell, Termine und Börsenuhr: auf dem Handy nach dem Inhaltsverzeichnis, am Laptop rechts unter «Zu tun»
function Nebenbei() {
  const { daten } = useApp();
  const du = duell(daten);
  const tl = termine(daten);
  return (
    <section class="nebenbei" aria-label="Duell, Termine und Börsen">
      {du && du.autor.n + du.du.n > 0 && (
        <a class="duell-streifen" href="#/duell" aria-label={`Duell: Autor ${pct(du.autor.mittel_relativ_welt)}, du ${pct(du.du.mittel_relativ_welt)}, je Idee gegen die Welt`}>
          <span><span class="kapital">Autor</span><span class="zahl"><Veraenderung x={du.autor.mittel_relativ_welt} /></span></span>
          <span><span class="kapital">Du</span><span class="zahl"><Veraenderung x={du.du.mittel_relativ_welt} /></span></span>
        </a>
      )}

      {tl.length > 0 && <><h3 class="abstand-o">Nächste Termine</h3><ul class="zeilen termine">{tl.map((x, i) => <li key={i}><span>{datum(x.d)}</span><span>{x.was}</span></li>)}</ul></>}
      <Boersenuhr />
    </section>
  );
}

// ------------------------------------------------------------------ Einzelne Ausgabe: Übersicht oder am Stück
export function AusgabeSeite({ id, ganz }: { id: string; ganz?: boolean }) {
  const { daten } = useApp();
  const a = daten.ausgaben.find((x) => x.id === id);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!a) return <Leer titel="Diese Ausgabe gibt es nicht.">Vielleicht ist der Link alt. <a href="#/">Zur neuesten Ausgabe</a></Leer>;
  const i = daten.ausgaben.indexOf(a);
  const neuer = daten.ausgaben[i - 1], aelter = daten.ausgaben[i + 1];
  const wischen = (e: TouchEvent) => {
    const s = start.current, t = e.changedTouches[0];
    start.current = null;
    if ((e.target as Element).closest?.(".blatt")) return;   // Wischen in einem Blatt blättert nicht die Ausgabe dahinter
    if (!s || !t || Math.abs(t.clientY - s.y) > 50) return;
    const ziel = t.clientX - s.x > 80 ? neuer : t.clientX - s.x < -80 ? aelter : null;
    if (ziel) location.hash = uebersicht(daten, ziel);
  };
  return (
    <div class="spalte" onTouchStart={(e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }} onTouchEnd={ganz ? undefined : wischen}>
      <p><a href={ganz ? uebersicht(daten, a) : "#/"} class="meta">{ganz ? "← Übersicht dieser Ausgabe" : "← Zur neuesten Ausgabe"}</a></p>
      {ganz ? <AusgabeAnsicht a={a} /> : <>
        <AusgabeKopf a={a} />
        <Inhalt a={a} />
        {(neuer || aelter) && (
          <nav class="blaettern" aria-label="Weitere Ausgaben">
            {neuer && <a class="neuer" href={uebersicht(daten, neuer)}><span class="kapital">← Neuer</span><b>{neuer.titel}</b></a>}
            {aelter && <a class="frueher" href={`#/ausgabe/${aelter.id}`}><span class="kapital">Früher →</span><b>{aelter.titel}</b></a>}
          </nav>
        )}
      </>}
    </div>
  );
}

// ------------------------------------------------------------------ Kapitel lesen
export function KapitelSeite({ id, n }: { id: string; n: number }) {
  const { daten, chat } = useApp();
  const a = daten.ausgaben.find((x) => x.id === id);
  const neue = a ? daten.calls.filter((c) => c.ausgabe_id === a.id) : [];
  const k = a ? kapitelVon(a, neue.length) : [];
  const i = Math.min(Math.max(1, n || 1), Math.max(1, k.length)) - 1;
  const x = k[i];
  const [quelle, setQuelle] = useState<string | null>(null);
  const [faktKarte, setFaktKarte] = useState<Map<string, Fakt>>(new Map());
  const belege = useMemo(() => belegliste(!x ? [] : x.art === "entscheide" ? entscheidTexte(a!) : [x.text]), [id, i]);
  const start = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!a || !x) return;
    alsGelesen(a.id, i + 1);
    setQuelle(null);
    faktenLaden(belege.reihenfolge.filter((b) => b.startsWith("F-")), a.id).then(setFaktKarte).catch(() => {});
  }, [id, i]);
  if (!a || !x) return <Leer titel="Dieses Kapitel gibt es nicht.">Vielleicht ist der Link alt. <a href="#/">Zur neuesten Ausgabe</a></Leer>;
  const hin = (j: number) => `#/ausgabe/${a.id}/${j + 1}`;
  const kand = kandidatenVon(a);
  const mitListe = kand && kandidatenKapitel(k) === i;
  const wischen = (e: TouchEvent) => {
    const s = start.current, t = e.changedTouches[0];
    start.current = null;
    if ((e.target as Element).closest?.(".blatt")) return;
    if (!s || !t || Math.abs(t.clientY - s.y) > 50) return;
    if (t.clientX - s.x < -80 && i + 1 < k.length) location.hash = hin(i + 1);
    else if (t.clientX - s.x > 80 && i > 0) location.hash = hin(i - 1);
  };
  return (
    <div class="spalte kapitel-seite" onTouchStart={(e) => { const t = e.touches[0]; start.current = t ? { x: t.clientX, y: t.clientY } : null; }} onTouchEnd={wischen}>
      <p><a href={uebersicht(daten, a)} class="meta">← {a.titel}</a></p>
      <nav class="fortschritt" aria-label="Kapitel dieser Ausgabe">
        {k.map((y, j) => <a key={j} href={hin(j)} class={j <= i ? "da" : ""} aria-current={j === i ? "page" : undefined} aria-label={`Kapitel ${j + 1}: ${y.titel}`} />)}
      </nav>
      <p class="meta">Kapitel {i + 1} von {k.length} · {lesezeit(x.text)} Min.</p>
      <h1 class={`kapitel-titel ${laenge(x.titel)}`}>{x.titel}</h1>

      {mitListe && <Kandidatenliste k={kand!} />}
      {x.art === "text" && (mitListe
        ? <details class="mehr"><summary>Ganze Prüfung lesen</summary><Text text={x.text} belege={belege} oeffnen={setQuelle} /></details>
        : <Text text={x.text} belege={belege} oeffnen={setQuelle} />)}
      {x.art === "entscheide" && <><Entscheide a={a} belege={belege} oeffnen={setQuelle} /><Entstehung a={a} /></>}

      <div class="knopfreihe">
        <button class="knopf leise" onClick={() => chat({ art: "ausgabe", id: a.id, titel: a.titel })}><Zeichen n="frage" />Frage zu dieser Ausgabe</button>
        {belege.reihenfolge.length > 0 && <button class="knopf leise" onClick={() => setQuelle(belege.reihenfolge[0])}>{quellen(belege.reihenfolge.length)}</button>}
      </div>
      <nav class="blaettern" aria-label="Weitere Kapitel">
        {i > 0 && <a class="neuer" href={hin(i - 1)}><span class="kapital">← Zurück</span><b>{k[i - 1].titel}</b></a>}
        {i + 1 < k.length ? <a class="frueher" href={hin(i + 1)}><span class="kapital">Weiter →</span><b>{k[i + 1].titel}</b></a>
          : <a class="frueher" href={uebersicht(daten, a)}><span class="kapital">Fertig</span><b>Zur Übersicht</b></a>}
      </nav>
      {quelle && <Quellen belege={belege.reihenfolge} aktiv={quelle} fakten={faktKarte} zu={() => setQuelle(null)} />}
    </div>
  );
}

const URTEIL: Record<string, string> = { ja: "Ja", nein: "Nein", bedingt: "Bedingt" };
function Kandidatenliste({ k }: { k: KandidatKurz[] }) {
  return (
    <ul class="kandidaten">
      {k.map((x, j) => (
        <li key={j}>
          <div class="zeile"><b>{x.name}{x.symbol ? <span class="meta"> {x.symbol}</span> : null}</b><span class={`urteil ${x.urteil}`}>{URTEIL[x.urteil] || x.urteil}</span></div>
          <p class="meta">{x.grund.replace(/\s*\[[^\]]+\]/g, "")}</p>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ Bausteine der Ausgabe
function Entscheide({ a, belege, oeffnen }: { a: Ausgabe; belege: Belegliste; oeffnen: (id: string) => void }) {
  const { daten } = useApp();
  const neue = daten.calls.filter((c) => c.ausgabe_id === a.id);
  return <>
    {a.bester_kandidat && (
      <aside class="kasten" aria-label="Bester Kandidat">
        <h3>Bester geprüfter Kandidat</h3>
        <div class="entscheid">
          <span class={`entscheid-wort ${a.bester_kandidat.kaufen ? "ja" : ""}`}>{a.bester_kandidat.kaufen ? "Ja, kaufen" : "Nein, nicht jetzt"}</span>
          <span class="meta">{a.bester_kandidat.name} ({a.bester_kandidat.symbol})</span>
        </div>
        <Text text={a.bester_kandidat.begruendung} belege={belege} oeffnen={oeffnen} />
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
                <Text text={h.begruendung} belege={belege} oeffnen={oeffnen} />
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
  </>;
}

function Entstehung({ a }: { a: Ausgabe }) {
  const k = a.kennzahlen || {};
  return (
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
  );
}

function AusgabeAnsicht({ a }: { a: Ausgabe }) {
  const { chat } = useApp();
  const [quelle, setQuelle] = useState<string | null>(null);
  const [faktKarte, setFaktKarte] = useState<Map<string, Fakt>>(new Map());
  const texte = useMemo(() => [a.lead || "", ...a.inhalt.abschnitte.map((x) => x.text), ...entscheidTexte(a)], [a.id]);
  const belege = useMemo(() => belegliste(texte), [a.id]);
  useEffect(() => {
    faktenLaden(belege.reihenfolge.filter((x) => x.startsWith("F-")), a.id).then(setFaktKarte).catch(() => {});
  }, [a.id]);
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
      <Entscheide a={a} belege={belege} oeffnen={setQuelle} />
      <div class="knopfreihe">
        <button class="knopf leise" onClick={() => chat({ art: "ausgabe", id: a.id, titel: a.titel })}><Zeichen n="frage" />Frage zu dieser Ausgabe</button>
        {belege.reihenfolge.length > 0 && <button class="knopf leise" onClick={() => setQuelle(belege.reihenfolge[0])}>{quellen(belege.reihenfolge.length)}</button>}
      </div>
      <Entstehung a={a} />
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

