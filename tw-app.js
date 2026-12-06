/* Trendwerk – eigenständige App: was ausserhalb von Claude anders läuft.
   Läuft nach dem Hauptskript und teilt dessen globale Namen (D, db, uid, SB, SITZUNGEN, AUFTRAEGE, blase, setze, tun, kontextFuer, fakten …).
   - Analyst: Fragen gehen in den Briefkasten (Tabelle tw_doks, Sammlung «fragen»); der nächste Lauf beantwortet sie mit demselben Kontext,
     den der Analyst in Claude bekommen hätte, und darf zusätzlich im Web suchen. Kein API-Schlüssel, keine Zusatzkosten.
   - Schwarm-Sitzung: wird als Auftrag eingereicht; der nächste Lauf hält sie mit denselben vier Rollen ab und legt das Urteil ab.
   - Neue Daten: beim Zurückkehren in die App wird geprüft, ob ein Lauf etwas Neues geliefert hat. */
"use strict";
let FRAGEN = [], CHAT_DOK = null;

/* ---------- Nächster Lauf (Tageslauf Mo–Fr 19:17, Wochenlauf Mo 05:43, Zeit Zürich) ---------- */
function naechsterLauf(jetzt = new Date()) {
  for (let i = 0; i < 9; i++) {
    const d = new Date(jetzt); d.setDate(d.getDate() + i);
    const wt = d.getDay(), slots = [];
    if (wt === 1) slots.push([5, 43]);
    if (wt >= 1 && wt <= 5) slots.push([19, 17]);
    for (const [h, m] of slots) { const t = new Date(d); t.setHours(h, m, 0, 0); if (t > jetzt) return t; }
  }
  return null;
}
function laufText(t = naechsterLauf()) {
  if (!t) return "mit dem nächsten Lauf";
  const heute = new Date(); heute.setHours(0, 0, 0, 0);
  const tag = new Date(t); tag.setHours(0, 0, 0, 0);
  const diff = Math.round((tag - heute) / 864e5), zeit = t.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
  const wann = diff === 0 ? "heute" : diff === 1 ? "morgen" : ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"][t.getDay()];
  return `${wann} ab ${zeit}`;
}
function warteText(f) {
  return `Wartet auf den nächsten Lauf (${laufText()}). Die Antwort kommt meist innert 20 Minuten nach Laufbeginn und erscheint hier.` +
    (f && f.erstellt ? `\nGestellt ${new Date(f.erstellt).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}.` : "");
}
function twAnalystHinweis() {
  const offen = FRAGEN.filter((f) => f.status !== "beantwortet").length;
  tun(offen ? `${offen} ${offen === 1 ? "Frage wartet" : "Fragen warten"} auf den nächsten Lauf (${laufText()}).`
    : `Fragen gehen an den nächsten Lauf (${laufText()}). Der Analyst antwortet dann mit deinen Daten und darf für aktuelle News im Web suchen.`);
}

/* ---------- Analyst: Fragen in den Briefkasten ---------- */
function frageVerlauf() {
  const geleert = (CHAT_DOK && CHAT_DOK.geleert) || "";
  return FRAGEN.filter((f) => !geleert || String(f.erstellt) > geleert).sort((a, b) => String(a.erstellt).localeCompare(String(b.erstellt)));
}
async function fragen(text) {
  if (laeuft || !String(text).trim() || !D) return;
  if (!kannSpeichern()) { tun("Die Datenbank ist gerade nicht erreichbar. Lade die App neu und frag nochmals."); return; }
  text = String(text).trim(); $("#frage").value = "";
  const vorher = frageVerlauf().filter((f) => f.antwort).slice(-3).map((f) => ({ frage: f.frage, antwort: String(f.antwort).slice(0, 2500) }));
  let kontext = "";
  try { kontext = kontextFuer(text); } catch (e) { kontext = ""; }
  const f = { id: "f-" + Date.now(), typ: "frage", frage: text.slice(0, 2000), status: "offen", erstellt: new Date().toISOString(),
    gruendlich: !!($("#gruendlich") && $("#gruendlich").checked), kontext: kontext.slice(0, 120000), vorher, stand_daten: D.stand || null, app: TW.CFG.version };
  blase(text, "ich"); const aus = blase("", "ki wartet"); setze(aus, warteText(f));
  try {
    await db.collection("fragen").doc(f.id).set(f);
    FRAGEN.push(f); twAnalystHinweis(); twMarke();
  } catch (e) {
    aus.remove(); tun("Speichern hat nicht geklappt. Prüf die Verbindung und frag nochmals."); $("#frage").value = text;
  }
}
async function twFragenLaden(d) {
  try {
    const [fr, chat] = await Promise.all([d.collection("fragen").get(), d.doc("data/users/x/chat").get()]);
    FRAGEN = fr.docs.map((x) => x.data()).filter(Boolean);
    CHAT_DOK = chat.exists ? chat.data() : null;
    twChatZeigen(); twAnalystHinweis(); twMarke();
  } catch (e) { /* ohne Briefkasten bleibt der Chat leer */ }
}
function twChatZeigen() {
  document.querySelectorAll(".msg.tw-frage").forEach((x) => x.remove());
  for (const f of frageVerlauf()) {
    const a = blase(f.frage, "ich tw-frage");
    const b = blase("", f.antwort ? "ki tw-frage" : "ki wartet tw-frage");
    setze(b, f.antwort ? f.antwort + (f.beantwortet ? `\n\n(${f.lauf || "Lauf"}, ${new Date(f.beantwortet).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})` : "") : warteText(f));
    a.dataset.id = f.id; b.dataset.id = f.id;
  }
}
function chatLeeren() {
  if (laeuft) return;
  verlauf = []; $("#chat").innerHTML = "";
  CHAT_DOK = { typ: "chat", stand: new Date().toISOString(), nachrichten: [], geleert: new Date().toISOString() };
  if (kannSpeichern()) db.collection("data/users/" + uid).doc("chat").set(CHAT_DOK).catch(() => {});
  twAnalystHinweis();
}
/* Marke auf dem Tab «Analyst», wenn eine Antwort neu ist */
function twMarke() {
  const gesehen = TW.ablage.get("tw-gesehen") || "";
  const neu = FRAGEN.filter((f) => f.beantwortet && f.beantwortet > gesehen).length;
  const tab = document.querySelector('.tab[data-v="analyst"]');
  if (tab) tab.classList.toggle("tw-neu", neu > 0 && location.hash.replace("#", "") !== "analyst");
  if (location.hash.replace("#", "") === "analyst" && neu) {
    const max = FRAGEN.reduce((m, f) => (f.beantwortet && f.beantwortet > m ? f.beantwortet : m), gesehen);
    TW.ablage.set("tw-gesehen", max);
  }
}
window.addEventListener("hashchange", twMarke);

/* ---------- Schwarm-Sitzung als Auftrag ---------- */
const SITZ_STIL = " Deutsch in Schweizer Schreibweise (ss statt Eszett), hoechstens 110 Woerter, nur Fakten aus dem Faktenblatt, mit Zahlen, keine Tabellen, keine Hoeflichkeiten, keine Haftungshinweise.";
const SITZ_ROLLEN = [
  { name: "Bulle", auftrag: "Du bist der BULLE im Anlageausschuss. Baue den staerksten ehrlichen Fall FUER die Position: drei Argumente, das wichtigste zuerst, und die eine Zahl, die dich am meisten ueberzeugt." },
  { name: "Bär", auftrag: "ARGUMENTE DES BULLEN: {bulle}\n\nDu bist der BAER. Zerlege die Argumente des Bullen und nenne die drei staerksten Gruende GEGEN die Position, inklusive Kosten und Zeit (bei CFD die Finanzierung)." },
  { name: "Risiko-Agent", auftrag: "BULLE: {bulle}\n\nBAER: {baer}\n\nDu bist der RISIKO-AGENT. Beurteile nicht die Firma, sondern die Wirkung auf den ganzen Topf: Risikobeitrag, Hebel, Klumpen, Regeln des Topfs, Haltefrist, und was im schlechten Szenario in CHF verloren geht. Nenne die eine Massnahme, die das Risiko am staerksten senkt." },
];
function sitzVorsitz(wahl) {
  return `Du bist der VORSITZ des Anlageausschusses. Waege ab und entscheide. Antworte NUR mit einem JSON-Objekt, Deutsch in Schweizer Schreibweise:\n{"empfehlung": eine von ${JSON.stringify(wahl)}, "sicherheit_pct": Zahl 50 bis 95 (wie sicher du bist, kalibriert und eher vorsichtig), "begruendung": "2 bis 3 Saetze mit der entscheidenden Zahl", "dafuer": ["2 bis 3 kurze Punkte"], "dagegen": ["2 bis 3 kurze Punkte"], "kippt_wenn": "konkrete, pruefbare Bedingung, bei der du anders entscheiden wuerdest", "pruefpunkt": "Datum oder Ereignis", "fehlende_infos": ["0 bis 3 Dinge, die im Faktenblatt fehlen"]}`;
}
async function sitzungStarten() {
  if (SITZ.laeuft) return;
  const st = $("#sitz-status");
  if (!kannSpeichern()) { if (st) st.textContent = "Die Datenbank ist gerade nicht erreichbar. Lade die App neu."; return; }
  const sym = SITZ.sym, e = universum().get(sym); if (!e) return;
  if (AUFTRAEGE.some((a) => a.art === "sitzung" && a.sym === sym && a.status !== "erledigt")) { st.textContent = "Für diesen Titel ist schon eine Sitzung eingereicht."; return; }
  SITZ.laeuft = true; $("#sitz-start").disabled = true;
  const wahl = e.pos ? (e.pos.cfd ? ["Halten", "Halten mit Marke", "Schliessen"] : ["Halten", "Reduzieren", "Verkaufen"]) : ["Einsteigen", "Beobachten", "Kein Einstieg"];
  const frage = e.pos ? (e.pos.cfd ? `Wuerde der Ausschuss den CFD auf ${e.name} zum heutigen Kurs neu eingehen? Wenn nein: schliessen. Soll der Anleger halten oder schliessen?` : `Wuerde der Ausschuss ${e.name} zum heutigen Kurs neu kaufen? Der Einstand ist versunken und zaehlt nicht. Soll der Anleger halten, reduzieren oder verkaufen?`) : `Soll der Anleger bei ${e.name} einsteigen?`;
  let F = ""; try { F = fakten(sym); } catch (err) { F = ""; }
  const a = { id: "a-" + Date.now(), art: "sitzung", titel: `Schwarm-Sitzung: ${e.name}`, frage: `Sitzung mit Bulle, Bär, Risiko-Agent und Vorsitz: ${frage}`, status: "offen",
    erstellt: heuteISO(), quelle: "sitzung", sym, name: e.name, kurs: e.kurs ?? null, cur: e.cur || "",
    sitzung: { frage, wahl, faktenblatt: F.slice(0, 60000), stil: SITZ_STIL, rollen: SITZ_ROLLEN, vorsitz: sitzVorsitz(wahl), modell: { rollen: "default", vorsitz: "complex" } } };
  try {
    await db.collection("auftraege").doc(a.id).set(a);
    AUFTRAEGE.unshift(a);
    st.textContent = `Eingereicht. Der Schwarm hält die Sitzung im nächsten Lauf ab (${laufText()}), das Urteil erscheint dann unten.`;
  } catch (err) { st.textContent = "Einreichen hat nicht geklappt. Nochmals versuchen."; }
  SITZ.laeuft = false; $("#sitz-start").disabled = false; twSitzungOffen(); renderMehr();
}
function twSitzungOffen() {
  const el = $("#sitz-lauf"); if (!el) return;
  const offen = AUFTRAEGE.filter((a) => a.art === "sitzung" && a.status !== "erledigt");
  el.innerHTML = offen.length ? `<div class="karte"><h3>Eingereicht</h3>${offen.map((a) => `<div class="agent"><b>${esc(a.name || a.titel)}</b><span class="pill warn">wartet</span><span class="leise" style="grid-column:1/-1">seit ${esc(datumCH(a.erstellt))} · nächster Lauf ${esc(laufText())}</span></div>`).join("")}</div>` : "";
}
{
  const vorher = renderSitzung;
  renderSitzung = function () { vorher(); twSitzungOffen(); };
}

/* ---------- Mehr: App, Konto, Aktualisieren ---------- */
function twMehrZusatz() {
  const s = TW.stand, dat = s.dateien ? new Date(s.dateien).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "–";
  return `<h2>App</h2><div class="karte"><p style="margin:0 0 6px">Trendwerk läuft als eigene App, die Daten liegen geschützt in Supabase (nur mit deinem Login). Gedächtnis zuletzt geschrieben: ${esc(dat)}${s.offline ? " (offline, letzter Stand)" : ""}.</p>
    <p class="klein leise" style="margin:0 0 8px">Nächster Lauf ${esc(laufText())}. Auf dem iPhone: in Safari öffnen, Teilen, «Zum Home-Bildschirm».${TW.email() ? ` Angemeldet als ${esc(TW.email())}.` : ""} Version ${esc(TW.CFG.version)}.</p>
    <div class="knopfzeile" style="margin:0"><button class="knopf zweit" id="tw-neu-laden">Neu laden</button>${TW.TEST ? "" : `<button class="knopf zweit" id="tw-abmelden">Abmelden</button>`}</div></div>`;
}
document.addEventListener("click", (e) => {
  if (e.target.id === "tw-neu-laden") location.reload();
  if (e.target.id === "tw-abmelden") TW.abmelden();
  if (e.target.closest && e.target.closest("#stand")) location.reload();
});

/* ---------- Neue Daten nach einem Lauf ---------- */
let twLetztePruefung = Date.now(), twDoksStand = null;
async function twAufNeuesPruefen() {
  if (TW.TEST || !navigator.onLine || Date.now() - twLetztePruefung < 120e3) return;
  twLetztePruefung = Date.now();
  try {
    const n = await TW.neuesteAenderung();
    if (twDoksStand === null) { twDoksStand = n.doks; }
    const dateienNeu = n.dateien && TW.stand.dateien && n.dateien > TW.stand.dateien;
    const doksNeu = n.doks && twDoksStand && n.doks > twDoksStand;
    if (!dateienNeu && !doksNeu) return;
    const tippt = document.activeElement && /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement.tagName);
    if (dateienNeu && !tippt) { location.reload(); return; }
    if (doksNeu && db) { twDoksStand = n.doks; await twFragenLaden(db); }
    if (dateienNeu) twHinweis("Neue Daten vom Lauf. Tippe hier zum Laden.", () => location.reload());
  } catch (e) { /* nächstes Mal */ }
}
function twHinweis(text, tun) {
  let el = document.getElementById("tw-hinweis");
  if (!el) { el = document.createElement("button"); el.id = "tw-hinweis"; document.body.appendChild(el); }
  el.textContent = text; el.hidden = false; el.onclick = () => { el.hidden = true; if (tun) tun(); };
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") twAufNeuesPruefen(); });
setInterval(() => { if (document.visibilityState === "visible") twAufNeuesPruefen(); }, 5 * 60e3);
TW.bereit.then(async () => { try { const n = await TW.neuesteAenderung(); twDoksStand = n.doks; } catch (e) { /* egal */ } });
