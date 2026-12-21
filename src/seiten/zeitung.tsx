// Heute: zuerst «Für dich» (was zu tun ist, dein Depot am letzten Handelstag, deine Titel in der Ausgabe), dann die Ausgabe mit Titel,
// Kurzfassung und Kapiteln, daneben oder darunter die letzten Ausgaben. Märkte und Kennzahlen stehen nicht hier.
// dafür gibt es die Reiter. Gelesen wird kapitelweise (#/ausgabe/<id>/<n>, Wischen), am Stück unter #/ausgabe/<id>/ganz.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ausgabeName, ausgabeVon, call as callVon, depot as depotVon, offen, useApp } from "../kontext.js";
import { anteil, chfDiff, datum, datumLang, HALTUNG, kurs, kurzName, laenge, pct, quellen, zeit } from "../format.js";
import { fakten as faktenLaden } from "../daten.js";
import { belegliste, Text } from "../text.js";
import type { Belegliste } from "../text.js";
import { Blatt, CallZeile, Haltungsmarke, Leer, Veraenderung, Zeichen } from "../ui.js";
import { Betrag, useDepotZeilen } from "./depot.js";
import { depotTag } from "../depotrechnen.js";
import { erwaehnungen } from "../erwaehnung.js";
import type { Ausgabe, CallVoll, Daten, Fakt } from "../typen.js";
import { abstandZumLimit, ausgabeGesehen } from "../lage.js";
import { alsGelesen, entscheidTexte, gelesen, kandidatenKapitel, kandidatenVon, kapitelVon, kernsaetze, lesezeit } from "../kapitel.js";
import type { KandidatKurz } from "../kapitel.js";

const ART: Record<string, string> = { ausgabe: "Ausgabe", eilmeldung: "Eilmeldung", these: "These", quartal: "Quartalsrückblick" };
const nameVon = (a: Ausgabe) => ART[a.art] + (a.art === "ausgabe" || a.art === "quartal" ? ` Nr. ${a.nummer}` : "");
const titelzeile = (a: Ausgabe) => `${nameVon(a)}, ${datumLang(a.veroeffentlicht_at)}`;
const uebersicht = (d: Daten, a: Ausgabe) => d.ausgaben[0]?.id === a.id ? "#/" : `#/ausgabe/${a.id}`;

// Quellenarten (Statut 0.10, 3.2); Fakten vor dem 22.12.2026 tragen die Stufe in der alten Bedeutung (B Medium, C übrige)
const STUFE: Record<string, string> = { A: "Primärquelle oder amtlich", B: "Marktpreis mit Geld dahinter (bis Statut 0.9: etabliertes Medium)",
  C: "Journalismus oder Fachdienst (bis Statut 0.9: übrige Quelle)", D: "Aufmerksamkeit, kein Beleg für eine Tatsache" };

export function Zeitung() {
  const { daten } = useApp();
  const [erste, ...rest] = daten.ausgaben;
  useEffect(() => { if (erste) ausgabeGesehen(erste.id); }, [erste?.id]);
  if (!erste) {
    return <Leer titel="Die erste Ausgabe erscheint am nächsten Montag, Mittwoch oder Freitag um 7 Uhr.">
      Die Redaktion arbeitet ab 4:47 Uhr. Sobald sie veröffentlicht hat, steht die Ausgabe hier.
    </Leer>;
  }
  // Antwort zuerst: was zu tun ist, dann die Ausgabe; am Laptop stehen «Zu tun» und die früheren Ausgaben rechts
  return (
    <div class="briefing">
      <div class="b-rechts">
        <FuerDich />
        {rest.length > 0 && (
          <section class="archiv" aria-labelledby="archiv-titel">
            <h2 id="archiv-titel" class="abschnitt-titel">Frühere Ausgaben</h2>
            <ul class="liste-schlicht">
              {rest.slice(0, 4).map((a) => (
                <li key={a.id}><a class="block" href={`#/ausgabe/${a.id}`}><div class="meta">{titelzeile(a)}</div><h3>{a.titel}</h3></a></li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <AusgabeKopf a={erste} />
      <Inhalt a={erste} />
    </div>
  );
}

// ------------------------------------------------------------------ Kopf und Inhaltsverzeichnis
function AusgabeKopf({ a }: { a: Ausgabe }) {
  return (
    <header class="ausgabe-kopf b-kopf">
      <p class="ausgabe-zeile schlicht">{titelzeile(a)}</p>
      <h1 id={`t-${a.id}`} class="ausgabe-titel">{a.titel}</h1>
      <ul class="kernsaetze">{kernsaetze(a).map((s, i) => <li key={i}>{s.replace(/([;:,])(?=\p{L})/gu, "$1 ")}</li>)}</ul>
    </header>
  );
}

function Inhalt({ a }: { a: Ausgabe }) {
  const { daten } = useApp();
  const k = kapitelVon(a, daten.calls.filter((c) => c.ausgabe_id === a.id).length);
  const g = gelesen(a.id);
  const min = k.reduce((s, x) => s + lesezeit(x.text), 0);
  return (
    <section class="inhalt" aria-labelledby={`i-${a.id}`}>
      <div class="zeile"><h2 id={`i-${a.id}`}>Kapitel</h2><span class="meta">{g.size ? `${g.size} von ${k.length} gelesen` : `${min} Min.`}</span></div>
      <ol class="kapitel-liste">
        {k.map((x, i) => (
          <li key={i}>
            <a href={`#/ausgabe/${a.id}/${i + 1}`} class={g.has(i + 1) ? "gelesen" : ""}>
              <span class="kap-nr" aria-label={g.has(i + 1) ? "gelesen" : undefined}>{g.has(i + 1) ? <Zeichen n="haken" /> : i + 1}</span>
              <span class="kap-text"><b>{x.titel}</b></span>
              {lesezeit(x.text) > 1 && <span class="meta kap-zeit">{lesezeit(x.text)} Min.</span>}
            </a>
          </li>
        ))}
      </ol>
      <a class="ganz-lesen meta" href={`#/ausgabe/${a.id}/ganz`}>Ganze Ausgabe am Stück lesen</a>
    </section>
  );
}

// ------------------------------------------------------------------ Für dich (was zu tun ist, dein Depot, deine Titel in der Ausgabe)
const name = (d: Daten, id: string) => kurzName(callVon(d, id)?.name) || id;
/** Was die Haltungen der neuesten Ausgabe für dich heissen, in Alltagssprache; je Call nur die neueste Haltung. */
export function entscheid(d: Daten) {
  const bis = d.ausgaben.findIndex((a) => a.art === "ausgabe");
  const neu = d.ausgaben.slice(0, bis < 0 ? 1 : bis + 1);
  const haupt = neu.find((a) => a.art === "ausgabe") || neu[0];
  const ids = new Set(neu.map((a) => a.id));
  const kaeufe = d.calls.filter((c) => ids.has(c.ausgabe_id) && c.art === "kauf" && offen(c));
  const gesehen = new Set<string>();
  const haltungen = neu.flatMap((a) => a.haltungen || []).filter((h) => !gesehen.has(h.call) && !!gesehen.add(h.call));
  const istKauf = (id: string) => callVon(d, id)?.art !== "warnung";
  const rausCalls = haltungen.filter((h) => h.haltung === "raus" && istKauf(h.call)).map((h) => callVon(d, h.call)).filter((c): c is CallVoll => !!c);
  const satz = kaeufe.length ? `Neuer Kauf: ${kaeufe.map((c) => c.name).join(", ")}`
    : rausCalls.length ? `Verkaufen: ${rausCalls.map((c) => c.name).join(", ")}`
    : haupt?.bester_kandidat?.kaufen ? `Kaufen: ${haupt.bester_kandidat.name}` : "Heute nichts zu tun";
  const WAS: Record<string, string> = {
    bedingung_faellt: "Kauf abgesagt, die Bedingung ist nicht erfüllt", bedingung_erfuellt: "Bedingung erfüllt, der Kauf gilt",
    aendert: "Call angepasst", raus: "Warnung zurückgenommen",
  };
  const gruende = haltungen.filter((h) => h.haltung !== "bleibt" && !(h.haltung === "raus" && istKauf(h.call)))
    .map((h) => ({ id: h.call, text: `${name(d, h.call)}: ${WAS[h.haltung] || HALTUNG[h.haltung] || h.haltung}` }));
  const bleiben = haltungen.filter((h) => h.haltung === "bleibt").length;
  return { satz, kaeufe, rausCalls, gruende, bleiben };
}

function FuerDich() {
  const { daten, order } = useApp();
  const e = entscheid(daten);
  const offene = daten.calls.filter(offen);
  const orders = offene.filter((c) => c.stand?.zustand === "order_offen" && !e.kaeufe.includes(c));
  const vorschlag = daten.statut.find((s) => s.status === "vorgeschlagen");
  const d = depotVon(daten);
  const zeilen = useDepotZeilen(d);
  const t = zeilen ? depotTag(zeilen) : null;
  const a = daten.ausgaben[0];
  const erw = a && d ? erwaehnungen(a, d.positionen, daten.calls.filter((c) => c.ausgabe_id === a.id).length) : [];
  const schritte = e.kaeufe.length > 0 || e.rausCalls.length > 0 || orders.length > 0 || !!vorschlag || e.gruende.length > 0;
  return (
    <section class="heute" aria-labelledby="heute-titel">
      <h2 id="heute-titel" class="unsichtbar">Für dich heute</h2>
      <p class="heute-entscheid">{e.satz}</p>
      {schritte && (
        <ul class="heute-schritte">
          {e.kaeufe.map((c) => (
            <li key={c.id}><a href={`#/call/${c.id}`}>Kauf <b>{c.name}</b></a>
              <button class="knopf klein" onClick={() => order({ symbol: c.symbol, name: c.name, waehrung: c.waehrung, einsatz: c.einsatz, limit: c.ausfuehrung.typ === "limit" ? c.ausfuehrung.limit : null })}><Zeichen n="order" />Order</button></li>
          ))}
          {e.rausCalls.map((c) => <li key={c.id}><a href={`#/call/${c.id}`}>Verkaufen <b>{c.name}</b></a></li>)}
          {orders.map((c) => {
            const x = abstandZumLimit(c);
            return (
              <li key={c.id}><a href={`#/call/${c.id}`}>Order offen <b>{c.name}</b>
                <span class="meta">{[c.ausfuehrung.typ === "limit" ? `Limit ${kurs(c.ausfuehrung.limit, c.waehrung)}` : "", x != null && x > 0 ? `Kurs noch ${anteil(x)} darüber` : "",
                  c.ausfuehrung.gueltig_bis ? `gilt bis ${datum(c.ausfuehrung.gueltig_bis, false)}` : ""].filter(Boolean).join(", ")}</span></a></li>
            );
          })}
          {e.gruende.map((g) => <li key={g.id}><a href={`#/call/${g.id}`}>{g.text}</a></li>)}
          {vorschlag && <li><a href="#/betrieb">Statut {vorschlag.version} <b>wartet auf dein Ja</b></a></li>}
        </ul>
      )}
      {d && <a class="heute-depot" href="#/depot">
        <span class="kapital">Dein Depot{t ? ` am ${datumLang(t.datum).replace(/ \d{4}$/, "")}` : ""}</span>
        {t ? <span class="heute-depot-zahl"><Betrag x={t.chf} /> <Veraenderung x={t.pct} /></span> : <span class="meta">Kurse laden …</span>}
        {t && (t.hoch || t.tief) && <span class="meta">{[t.hoch && `${kurzName(t.hoch.p.name)} ${chfDiff(t.hoch.tag!.chf)}`, t.tief && `${kurzName(t.tief.p.name)} ${chfDiff(t.tief.tag!.chf)}`].filter(Boolean).join(", ")}</span>}
      </a>}
      {erw.length > 0 && a && (
        <p class="heute-erwaehnt"><span class="kapital">Deine Titel in dieser Ausgabe</span>
          {erw.map((x, i) => <span key={x.p.saxo}>{i ? ", " : ""}<a href={`#/ausgabe/${a.id}/${x.kapitel}`}>{kurzName(x.p.name)}</a></span>)}</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ Einzelne Ausgabe: Übersicht oder am Stück
export function AusgabeSeite({ id, ganz }: { id: string; ganz?: boolean }) {
  const { daten } = useApp();
  const a = ausgabeVon(daten, id);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!a) return <Leer titel="Diese Ausgabe gibt es nicht.">Vielleicht ist der Link alt. <a href="#/">Zur neuesten Ausgabe</a></Leer>;
  const i = daten.ausgaben.indexOf(a);
  const neuer = i < 0 ? undefined : daten.ausgaben[i - 1], aelter = i < 0 ? undefined : daten.ausgaben[i + 1];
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
      {a.ersetzt_durch && <p class="lese klein">Diese Ausgabe gilt nicht mehr. Ersetzt durch <a href={`#/ausgabe/${a.ersetzt_durch}`}>{ausgabeName(daten, a.ersetzt_durch)}</a>.</p>}
      {ganz ? <AusgabeAnsicht a={a} /> : <>
        <AusgabeKopf a={a} />
        <Inhalt a={a} />
        {(neuer || aelter) && (
          <nav class="blaettern" aria-label="Weitere Ausgaben">
            {neuer && <a class="neuer" href={uebersicht(daten, neuer)}><span class="kapital">Neuere Ausgabe</span><b>{neuer.titel}</b></a>}
            {aelter && <a class="frueher" href={`#/ausgabe/${aelter.id}`}><span class="kapital">Frühere Ausgabe</span><b>{aelter.titel}</b></a>}
          </nav>
        )}
      </>}
    </div>
  );
}

// ------------------------------------------------------------------ Kapitel lesen
export function KapitelSeite({ id, n }: { id: string; n: number }) {
  const { daten, chat } = useApp();
  const a = ausgabeVon(daten, id);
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
      <p><a href={uebersicht(daten, a)} class="meta">← {nameVon(a)}</a></p>
      <nav class="fortschritt" aria-label="Kapitel dieser Ausgabe">
        {k.map((y, j) => <a key={j} href={hin(j)} class={j <= i ? "da" : ""} aria-current={j === i ? "page" : undefined} aria-label={`Kapitel ${j + 1}: ${y.titel}`} />)}
      </nav>
      <p class="meta">Kapitel {i + 1} von {k.length}{lesezeit(x.text) > 1 ? `, ${lesezeit(x.text)} Min.` : ""}</p>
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
        {i + 1 < k.length ? <a class="frueher weiter" href={hin(i + 1)}><span class="kapital">Weiter mit Kapitel {i + 2}</span><b>{k[i + 1].titel}</b></a>
          : <a class="frueher weiter" href={uebersicht(daten, a)}><span class="kapital">Fertig</span><b>Zurück zur Ausgabe</b></a>}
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
        {gekippt(a) && <p class="meta">Ursprünglich «Ja, kaufen», nach der Gegenlesung verworfen{a.bester_kandidat.gekippt_weil
          ? `: ${a.bester_kandidat.gekippt_weil}` : ". Die Einwände stehen unter «So entstand diese Ausgabe»."}</p>}
        {!a.bester_kandidat.kaufen && a.diesmal_nichts && <VerzichtStand a={a} />}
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
        <ul class="call-liste">{neue.map((c) => <li key={c.id}><CallZeile c={c} /></li>)}</ul>
      </section>
    )}
  </>;
}

// Hat die Gegenlesung ein Ja gekippt? Ab 17.12.2026 sagt es der Autor (urteil_vorher); ältere Ausgaben erkennt man an der
// Antwort, dass der Kauf-Call entfällt.
export function gekippt(a: Ausgabe): boolean {
  const bk = a.bester_kandidat;
  if (!bk || bk.kaufen) return false;
  if (bk.urteil_vorher === "kauf") return true;
  return (a.gegenlesung || []).some((g) => g.geaendert && /\bCall\b[^.]*\bentf(ä|ae)llt\b/i.test(g.antwort || ""));
}

// Verzicht = Prognose: gemessen wie eine Warnung ab der nächsten Eröffnung (positiv = der Titel blieb hinter der Welt).
function VerzichtStand({ a }: { a: Ausgabe }) {
  const { daten } = useApp();
  const st = daten.verzicht_stand?.[`V-${a.id}`];
  const e = st?.ergebnis;
  if (!st) return <p class="meta">Der Verzicht wird gemessen: drei Monate ab der nächsten Eröffnung gegen die Welt.</p>;
  if (!st.einstieg || !e || e.relativ_welt == null) return <p class="meta">Der Verzicht wird ab der nächsten Eröffnung gemessen.</p>;
  return (
    <p class="meta">Verzicht gemessen seit {datum(st.einstieg.datum)}: {a.bester_kandidat!.name} {pct(e.brutto_chf ?? null)} in Franken,
      {" "}{pct(-e.relativ_welt)} gegen die Welt. {e.relativ_welt >= 0 ? "Der Verzicht war bisher richtig." : "Der Verzicht war bisher zu vorsichtig."}</p>
  );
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
                      <span class={`stufe ${f.stufe}`} title={STUFE[f.stufe] || "Quelle"}>Stufe {f.stufe}</span>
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
