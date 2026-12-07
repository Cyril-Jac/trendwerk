/* Trendwerk – Modul-Rahmen (Kern).
   Läuft nach tw-app.js und teilt die globalen Namen des Hauptskripts (ANSICHTEN, TABS, zeige, geheZu, renderMehr, oeffneTitel, D).
   - Registry: app/module/registry.json nennt die Module; je Modul liegt app/module/<name>.registry.json daneben (fehlt sie, fehlt das Modul, sonst nichts).
   - Navigation: Tab «Zentrale», Karten unter «Mehr», je Modul eine Ansicht #m-<name>.
   - Kommandozentrale: ein Blick über Alarme, Märkte, Module, Termine, Schlagzeilen und Datenquellen.
   - Inbox: Regel-Alarme aller Module, nur in der App (keine Pushes). Gelesen/Erledigt liegt in tw_doks (Sammlung «ich», Dokument «modul-inbox»).
   Diese Datei enthält keine Daten. Alles Angezeigte kommt nach dem Login aus Supabase (tw_dateien) und wird vor der Ausgabe maskiert. */
(function (wurzel) {
  "use strict";
  const VERSION = "1.3.0";

  /* ================================================================ reine Logik (auch in Node getestet) */
  const NAME = /^[a-z][a-z0-9-]{1,30}$/;
  const DATEI = /^[a-z][a-z0-9_-]{1,40}\.json$/;
  const ALARM_ID = /^[a-z0-9-]{2,24}:[A-Za-z0-9_.:^=\-]{1,120}$/;
  const STUFEN = ["krit", "warn", "info"];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* Registry-Eintrag prüfen und auf bekannte Felder kürzen. Rückgabe: Eintrag oder null. */
  function eintragPruefen(e, erwartet) {
    if (!e || typeof e !== "object") return null;
    const name = String(e.name || e.id || "");   // ältere Einträge nennen das Feld «id»
    if (!NAME.test(name)) return null;
    if (erwartet && name !== erwartet) return null;
    const text = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "");
    const titel = text(e.titel, 40);
    if (!titel) return null;
    const dateien = (Array.isArray(e.dateien) ? e.dateien : []).filter((d) => typeof d === "string" && DATEI.test(d)).slice(0, 20);
    const unter = (Array.isArray(e.unteransichten) ? e.unteransichten : [])
      .filter((u) => u && NAME.test(String(u.id || "")) && text(u.titel, 40)).slice(0, 8)
      .map((u) => ({ id: u.id, titel: text(u.titel, 40), kurz: text(u.kurz, 140) }));
    /* ansicht: das Modul zeichnet eine eigene Ansicht (z. B. «thesen») und hängt sich selbst ein; der Rahmen verlinkt nur dorthin.
       tab: eigener Reiter in der unteren Leiste, {titel, nach} (nach = Reiter, hinter dem er steht). */
    const ansicht = typeof e.ansicht === "string" && NAME.test(e.ansicht) && !e.ansicht.startsWith("m-") ? e.ansicht : null;
    const tab = e.tab && typeof e.tab === "object" && text(e.tab.titel, 12)
      ? { titel: text(e.tab.titel, 12), nach: NAME.test(String(e.tab.nach || "")) ? e.tab.nach : null } : null;
    return {
      name, titel, kurz: text(e.kurz, 140), version: text(e.version, 20) || "0",
      reihenfolge: Number.isFinite(e.reihenfolge) ? e.reihenfolge : 100,
      skript: e.skript === false ? null : name + ".js", stil: e.stil === true || e.stil === name + ".css" ? name + ".css" : null,
      dateien, alarme: typeof e.alarme === "string" && DATEI.test(e.alarme) ? e.alarme : null, unteransichten: ansicht ? [] : unter,
      ansicht, tab, fest: false,
    };
  }
  function ansichtenVon(e) { return e.ansicht ? [e.ansicht] : ["m-" + e.name].concat(e.unteransichten.map((u) => "m-" + e.name + "-" + u.id)); }
  function zielVon(e) { return e.ansicht || "m-" + e.name; }

  function alarmGueltig(a) {
    return !!a && typeof a === "object" && typeof a.id === "string" && ALARM_ID.test(a.id) && STUFEN.includes(a.stufe)
      && typeof a.zeit === "string" && a.zeit.length >= 10 && typeof a.titel === "string" && a.titel.trim() !== "" && typeof a.modul === "string";
  }
  /* Alarme aller Quellen zusammenführen: {dateiname: inhalt}. Doppelte ids einmal, neueste zuerst. */
  function alarmeSammeln(quellen) {
    const karte = new Map();
    for (const inhalt of Object.values(quellen || {})) {
      const liste = inhalt && Array.isArray(inhalt.alarme) ? inhalt.alarme : [];
      for (const a of liste) if (alarmGueltig(a) && !karte.has(a.id)) karte.set(a.id, a);
    }
    return [...karte.values()].sort((a, b) => (a.zeit < b.zeit ? 1 : a.zeit > b.zeit ? -1 : a.id < b.id ? -1 : 1));
  }
  function zustandLeer() { return { typ: "modul-inbox", gelesen: {}, erledigt: {}, stand: null }; }
  function zustandLesen(z) {
    const o = zustandLeer();
    if (z && typeof z === "object") for (const k of ["gelesen", "erledigt"]) if (z[k] && typeof z[k] === "object") for (const [id, t] of Object.entries(z[k])) if (ALARM_ID.test(id)) o[k][id] = String(t).slice(0, 30);
    return o;
  }
  /* Einträge zu Alarmen, die es nicht mehr gibt, fallen weg (das Dokument wächst nicht endlos). */
  function zustandKuerzen(z, alarme) {
    const da = new Set(alarme.map((a) => a.id)), o = zustandLeer();
    for (const k of ["gelesen", "erledigt"]) for (const [id, t] of Object.entries(z[k] || {})) if (da.has(id)) o[k][id] = t;
    o.stand = z.stand || null;
    return o;
  }
  function offen(alarme, z) { return alarme.filter((a) => !z.erledigt[a.id]); }
  function ungelesen(alarme, z) { return alarme.filter((a) => !z.erledigt[a.id] && !z.gelesen[a.id]); }
  function zaehlen(alarme, z) {
    const u = ungelesen(alarme, z), o = { gesamt: u.length, krit: 0, warn: 0, info: 0 };
    for (const a of u) o[a.stufe]++;
    return o;
  }
  const fmt = {
    pct(x, d = 1) { return x == null || !Number.isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x * 100).toFixed(d) + " %"; },
    zahl(x, d) {
      if (x == null || !Number.isFinite(x)) return "–";
      const st = d != null ? d : Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 20 ? 2 : Math.abs(x) >= 1 ? 3 : 4;
      const [g, n] = Math.abs(x).toFixed(st).split(".");
      return (x < 0 ? "−" : "") + g.replace(/\B(?=(\d{3})+(?!\d))/g, "’") + (n ? "." + n : "");
    },
    punkte(x) { return x == null || !Number.isFinite(x) ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(Math.abs(x) >= 10 ? 0 : 1); },
    datum(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? `${m[3]}.${m[2]}.` : "–"; },
    zeit(s) {
      const d = new Date(s); if (!s || isNaN(d)) return "–";
      const p = (n) => String(n).padStart(2, "0");
      return `${p(d.getDate())}.${p(d.getMonth() + 1)}. ${p(d.getHours())}:${p(d.getMinutes())}`;
    },
    alter(s, jetzt = Date.now()) {
      const d = new Date(s); if (!s || isNaN(d)) return "–";
      const min = Math.max(0, Math.round((jetzt - d) / 60000));
      if (min < 1) return "gerade eben";
      if (min < 60) return `vor ${min} Min.`;
      if (min < 48 * 60) return `vor ${Math.round(min / 60)} Std.`;
      return `vor ${Math.round(min / 1440)} Tagen`;
    },
    ton(x) { return x > 0 ? "plus" : x < 0 ? "minus" : ""; },
  };
  const sichereAdresse = (u) => (typeof u === "string" && /^https?:\/\/[^\s"'<>]{4,600}$/.test(u) ? u : null);
  function tageBis(datum, heute = new Date()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(datum || "")); if (!m) return null;
    return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate())) / 864e5);
  }
  const LOGIK = { VERSION, NAME, DATEI, esc, eintragPruefen, ansichtenVon, zielVon, alarmGueltig, alarmeSammeln, zustandLeer, zustandLesen, zustandKuerzen,
    offen, ungelesen, zaehlen, fmt, sichereAdresse, tageBis };
  if (typeof module !== "undefined" && module.exports) { module.exports = LOGIK; return; }

  /* ================================================================ Rahmen im Browser */
  const TW = wurzel.TW, doc = wurzel.document;
  if (!TW || !doc) return;
  const $ = (s, r = doc) => r.querySelector(s);
  const BASIS = "app/module/";
  const KERN = {   // fest eingebaute Ansichten des Kerns
    name: "kern", titel: "Kern", kurz: "Kommandozentrale, Inbox, Märkte und Schlagzeilen", version: VERSION, reihenfolge: 0, skript: null, stil: null, fest: true,
    dateien: ["kern_kurse.json", "kern_kalender.json", "kern_polymarket.json", "kern_fred.json", "kern_insider.json", "kern_news.json", "kern_status.json"],
    alarme: "kern_inbox.json",
    unteransichten: [{ id: "maerkte", titel: "Märkte und Makro", kurz: "Indizes, Währungen, Zinsen, Prognosemärkte, Insider" }, { id: "news", titel: "Schlagzeilen", kurz: "Nachrichten zu Depot und Watchlist" }],
  };
  const Z = { eintraege: [KERN], impl: new Map(), fehlt: new Set(), geladen: new Set(), dateien: new Map(), alarme: [], zustand: zustandLeer(), zustandGeladen: false,
    inboxFilter: "offen", newsFilter: "alle", bereit: false };

  /* ---------- Daten: Laufdateien aus tw_dateien (nur mit Login lesbar) ---------- */
  const FRISCH = 120e3;
  async function dateienHolen(namen, zwingend = false) {
    namen = [...new Set(namen)].filter((n) => DATEI.test(n));
    const jetzt = Date.now(), fehlen = namen.filter((n) => zwingend || !Z.dateien.has(n) || jetzt - Z.dateien.get(n).geholt > FRISCH);
    if (fehlen.length) {
      const neu = new Map(fehlen.map((n) => [n, null]));
      try {
        if (TW.TEST) {
          await Promise.all(fehlen.map(async (n) => { try { const r = await fetch("../testdaten/" + n); if (r.ok) neu.set(n, await r.json()); } catch (e) { /* fehlt */ } }));
        } else if (TW.sb) {
          const { data, error } = await TW.sb.from("tw_dateien").select("name,inhalt,aktualisiert").in("name", fehlen);
          if (error) throw error;
          for (const r of data || []) neu.set(r.name, r.inhalt);
        }
        for (const [n, inhalt] of neu) Z.dateien.set(n, { inhalt, geholt: jetzt });
      } catch (e) {   // offline oder Fehler: was schon da ist, bleibt
        for (const n of fehlen) if (!Z.dateien.has(n)) Z.dateien.set(n, { inhalt: null, geholt: 0 });
      }
    }
    const out = {};
    for (const n of namen) out[n] = Z.dateien.has(n) ? Z.dateien.get(n).inhalt : null;
    return out;
  }
  async function datei(name) { return (await dateienHolen([name]))[name]; }

  /* ---------- Dokumente der Module in tw_doks (Sammlung «ich», id «modul-<name>») ---------- */
  function dok(name) {
    const d = TW.db.doc("data/users/x/modul-" + name);
    return {
      async lesen() { try { const s = await d.get(); return s.exists ? s.data() : null; } catch (e) { return null; } },
      async schreiben(v) { await d.set(Object.assign({ typ: "modul-" + name }, v)); },
    };
  }

  /* ---------- Registry ---------- */
  async function jsonHolen(pfad) {
    try { const r = await fetch(BASIS + pfad + "?v=" + VERSION, { cache: "no-cache" }); return r.ok ? await r.json() : null; } catch (e) { return null; }
  }
  async function registryLaden() {
    const reg = await jsonHolen("registry.json");
    const namen = reg && Array.isArray(reg.module) ? reg.module.filter((n) => typeof n === "string" && NAME.test(n) && n !== "kern").slice(0, 40) : [];
    const gefunden = await Promise.all(namen.map(async (n) => eintragPruefen(await jsonHolen(n + ".registry.json"), n)));
    const liste = gefunden.filter(Boolean).sort((a, b) => a.reihenfolge - b.reihenfolge || a.titel.localeCompare(b.titel));
    Z.eintraege = [KERN].concat(liste);
    await Promise.all(liste.map((e) => new Promise((fertig) => {
      if (e.stil) { const l = doc.createElement("link"); l.rel = "stylesheet"; l.href = BASIS + e.stil + "?v=" + encodeURIComponent(e.version); doc.head.appendChild(l); }
      if (!e.skript) return fertig();
      const s = doc.createElement("script"); s.src = BASIS + e.skript + "?v=" + encodeURIComponent(e.version);
      s.onload = () => { Z.geladen.add(e.name); fertig(); }; s.onerror = () => { Z.fehlt.add(e.name); fertig(); };
      doc.body.appendChild(s);
    })));
    // Module mit eigener Ansicht melden sich nicht beim Rahmen an: geladen genügt
    for (const e of liste) if (e.skript && !Z.impl.has(e.name) && !(e.ansicht && Z.geladen.has(e.name))) Z.fehlt.add(e.name);
  }

  /* ---------- Ansichten anlegen und in die Navigation des Hauptskripts einhängen ---------- */
  function ansichtAnlegen(id) {
    if (!ANSICHTEN.includes(id)) ANSICHTEN.push(id);
    let el = doc.getElementById("v-" + id);
    if (!el) { el = doc.createElement("section"); el.id = "v-" + id; el.hidden = true; $(".app").appendChild(el); }
    return el;
  }
  function reiterAnlegen(leiste, v, html, nach) {
    if (!leiste || doc.querySelector(`.tab[data-v="${v}"]`)) return; /* Knopf kann auch in der Kopfleiste stehen */
    const t = doc.createElement("button");
    t.className = "tab twm-tab"; t.setAttribute("role", "tab"); t.dataset.v = v;
    t.innerHTML = html;
    t.addEventListener("click", () => geheZu(v));
    const davor = nach && $(`.tab[data-v="${nach}"]`, leiste);
    leiste.insertBefore(t, davor ? davor.nextSibling : $('.tab[data-v="mehr"]', leiste));
    if (!TABS.includes(v)) TABS.push(v);
  }
  function navigationBauen() {
    ["zentrale", "inbox"].forEach(ansichtAnlegen);
    for (const e of Z.eintraege) ansichtenVon(e).slice(e.fest ? 1 : 0).forEach(ansichtAnlegen);
    const leiste = $('nav [role="tablist"]');
    for (const e of Z.eintraege) if (e.tab && !Z.fehlt.has(e.name)) reiterAnlegen(leiste, zielVon(e), esc(e.tab.titel), e.tab.nach);
    reiterAnlegen(leiste, "zentrale", 'Zentrale<span class="twm-zahl" id="twm-zahl" hidden></span>', null);
    if (leiste) { const n = leiste.querySelectorAll(".tab").length; leiste.style.gridTemplateColumns = `repeat(${n},minmax(0,1fr))`; leiste.classList.toggle("twm-eng", n >= 7); }
    const vorher = renderMehr;
    renderMehr = function () {
      vorher();
      const el = doc.getElementById("v-mehr"); if (!el) return;
      const k = (v, t, s) => `<button class="karte menue" data-geh="${esc(v)}"><h3>${esc(t)} <span style="color:var(--akzent)">›</span></h3><span class="leise klein">${esc(s)}</span></button>`;
      const z = zaehlen(Z.alarme, Z.zustand);
      const karten = [k("zentrale", "Kommandozentrale", "Alarme, Märkte, Module und Datenquellen auf einen Blick"),
        k("inbox", "Inbox", z.gesamt ? `${z.gesamt} ungelesen` : "Regel-Alarme aller Module, nur hier in der App")];
      for (const e of Z.eintraege) {
        if (e.ansicht && el.querySelector(`[data-geh="${e.ansicht}"]`)) continue;   // das Modul hat seine Karte schon selbst gesetzt
        if (!e.fest) karten.push(k(zielVon(e), e.titel, Z.fehlt.has(e.name) ? "Modul konnte nicht geladen werden" : e.kurz));
        for (const u of e.unteransichten) karten.push(k("m-" + e.name + "-" + u.id, u.titel, u.kurz));
      }
      const block = doc.createElement("div");
      block.innerHTML = `<h2>Module</h2><div class="stapel">${karten.join("")}</div>`;
      const anker = [...el.querySelectorAll("h2")].find((h) => h.textContent.trim() === "App");
      el.insertBefore(block, anker || null);
    };
  }

  /* ---------- Bausteine ---------- */
  const kopf = (titel, zusatz = "") => `<button class="zurueck" data-geh="zurueck">‹ Zurück</button><div class="kopfzeile"><h2 style="margin-top:6px">${esc(titel)}</h2>${zusatz}</div>`;
  const leer = (text) => `<div class="notiz">${esc(text)}</div>`;
  const stufeText = { krit: "Kritisch", warn: "Achtung", info: "Hinweis" };
  const stufePill = (s) => `<span class="pill ${s === "info" ? "neutral" : s}">${stufeText[s]}</span>`;
  function modulTitel(name) { const e = Z.eintraege.find((x) => x.name === name); return e ? e.titel : name; }
  function alarmZeile(a, knoepfe) {
    const neu = !Z.zustand.gelesen[a.id] && !Z.zustand.erledigt[a.id];
    return `<div class="zeile twm-alarm${neu ? " twm-neu" : ""}" data-alarm="${esc(a.id)}">
      <div><b>${esc(a.titel)}</b><div class="klein">${esc(a.text || "")}</div></div>${stufePill(a.stufe)}
      <div class="meta"><span>${esc(modulTitel(a.modul))}</span><span>${esc(fmt.alter(a.zeit))}</span>
      ${a.ziel || a.sym ? `<button class="tlink" data-alarm-auf="${esc(a.id)}">Ansehen <span>›</span></button>` : ""}
      ${knoepfe ? `<button class="tlink" data-alarm-erledigt="${esc(a.id)}">${Z.zustand.erledigt[a.id] ? "Wieder öffnen" : "Erledigt"}</button>` : ""}</div></div>`;
  }
  function titelKnopf(sym, name) {
    return kenntTitel(sym) ? `<button class="tlink" data-titel="${esc(sym)}">${esc(name || sym)}</button>` : esc(name || sym);
  }
  function kenntTitel(sym) { try { return !!D && universum().has(sym); } catch (e) { return false; } }

  /* ---------- Inbox ---------- */
  async function alarmeLaden(zwingend = false) {
    const namen = Z.eintraege.map((e) => e.alarme).filter(Boolean);
    Z.alarme = alarmeSammeln(await dateienHolen(namen, zwingend));
    if (!Z.zustandGeladen) { Z.zustand = zustandLesen(await dok("inbox").lesen()); Z.zustandGeladen = true; }
    marke();
  }
  function marke() {
    const z = zaehlen(Z.alarme, Z.zustand), el = doc.getElementById("twm-zahl");
    if (el) { el.hidden = !z.gesamt; el.textContent = z.gesamt > 99 ? "99+" : String(z.gesamt); el.className = "twm-zahl" + (z.krit ? " krit" : z.warn ? " warn" : ""); }
  }
  async function zustandSpeichern() {
    Z.zustand = zustandKuerzen(Z.zustand, Z.alarme); Z.zustand.stand = new Date().toISOString(); marke();
    try { await dok("inbox").schreiben(Z.zustand); return true; } catch (e) { return false; }
  }
  function renderInbox() {
    const el = doc.getElementById("v-inbox"); if (!el) return;
    const z = zaehlen(Z.alarme, Z.zustand), f = Z.inboxFilter;
    const liste = f === "offen" ? offen(Z.alarme, Z.zustand) : f === "erledigt" ? Z.alarme.filter((a) => Z.zustand.erledigt[a.id]) : Z.alarme;
    const chip = (id, t) => `<button class="chip${f === id ? " twm-aktiv" : ""}" data-inbox-filter="${id}">${t}</button>`;
    el.innerHTML = `${kopf("Inbox")}
      <p class="leise klein">Regel-Alarme aller Module. Sie erscheinen nur hier, es gibt keine Pushes. ${z.gesamt ? `${z.gesamt} ungelesen.` : "Alles gelesen."}</p>
      <div class="chips">${chip("offen", "Offen")}${chip("erledigt", "Erledigt")}${chip("alle", "Alle")}
        ${z.gesamt ? `<button class="chip" id="twm-alle-gelesen" style="margin-left:auto">Alle gelesen</button>` : ""}</div>
      ${liste.length ? `<div class="karte">${liste.map((a) => alarmZeile(a, true)).join("")}</div>`
        : leer(f === "offen" ? "Keine offenen Alarme." : f === "erledigt" ? "Noch nichts erledigt." : "Noch keine Alarme. Sie entstehen, sobald die Pipeline läuft und eine Regel anschlägt.")}
      <p class="klein leise" id="twm-inbox-status" style="margin-top:10px"></p>`;
  }
  function alarmOeffnen(id) {
    const a = Z.alarme.find((x) => x.id === id); if (!a) return;
    if (!Z.zustand.gelesen[id]) { Z.zustand.gelesen[id] = new Date().toISOString(); zustandSpeichern(); }
    if (a.sym && (a.ziel === "titel" || !a.ziel) && kenntTitel(a.sym)) { oeffneTitel(a.sym); return; }
    const ziel = a.ziel && a.ziel !== "titel" && ANSICHTEN.includes(a.ziel) ? a.ziel : null;
    if (ziel) geheZu(ziel); else renderAktuell();
  }

  /* ---------- Kommandozentrale ---------- */
  function kachelVon(e, dateien) {
    const impl = Z.impl.get(e.name);
    if (Z.fehlt.has(e.name)) return { wert: "–", text: "Modul konnte nicht geladen werden", ton: "krit" };
    if (impl && typeof impl.kachel === "function") {
      try { const k = impl.kachel(kontext(e, dateien)); if (k && typeof k === "object") return { wert: String(k.wert ?? "").slice(0, 24), text: String(k.text ?? e.kurz).slice(0, 140), ton: ["gut", "warn", "krit"].includes(k.ton) ? k.ton : "" }; }
      catch (err) { return { wert: "–", text: "Kachel meldet einen Fehler", ton: "warn" }; }
    }
    return { wert: "", text: e.kurz, ton: "" };
  }
  function marktKacheln(kurse, rolle, grenze) {
    const t = Object.entries((kurse && kurse.titel) || {}).filter(([, k]) => (k.rollen || []).includes(rolle)).slice(0, grenze);
    return t.map(([sym, k]) => `<div class="karte kachel twm-markt"><span class="leise klein">${esc(k.name || sym)}</span><b class="num">${fmt.zahl(k.kurs)}</b>
      <span class="klein num ${fmt.ton(k.r1t)}">${fmt.pct(k.r1t)}${k.veraltet ? " · alt" : ""}</span></div>`).join("");
  }
  async function renderZentrale() {
    const el = doc.getElementById("v-zentrale"); if (!el) return;
    if (!el.innerHTML) el.innerHTML = `<h2>Kommandozentrale</h2>${leer("Lädt …")}`;
    const alleDateien = [...new Set(Z.eintraege.flatMap((e) => e.dateien))];
    const [d] = await Promise.all([dateienHolen(alleDateien), alarmeLaden()]);
    const kurse = d["kern_kurse.json"], kal = d["kern_kalender.json"], news = d["kern_news.json"], status = d["kern_status.json"];
    const z = zaehlen(Z.alarme, Z.zustand), neu = ungelesen(Z.alarme, Z.zustand).slice(0, 4);
    const quellen = Object.entries((status && status.quellen) || {});
    const gestoert = quellen.filter(([, q]) => !q.ok);
    const termine = ((kal && kal.termine) || []).map((t) => ({ t, tage: tageBis(t.datum) })).filter((x) => x.tage != null && x.tage >= 0 && x.tage <= 10
      && (x.t.art !== "Zahlen" || !kurse || ((kurse.titel[x.t.sym] || {}).rollen || []).includes("position"))).slice(0, 8);
    const istPos = (sym) => !!(kurse && kurse.titel[sym] && (kurse.titel[sym].rollen || []).includes("position"));
    const schlag = ((news && news.schlagzeilen) || []).filter((n) => !n.sym || istPos(n.sym)).slice(0, 6);
    const module = Z.eintraege.filter((e) => !e.fest);
    el.innerHTML = `<div class="kopfzeile"><h2>Kommandozentrale</h2><button class="chip" id="twm-neu-laden">Aktualisieren</button></div>
      <p class="leise klein">${status ? `Pipeline zuletzt ${esc(fmt.alter(status.stand))}${gestoert.length ? `, ${gestoert.length} ${gestoert.length === 1 ? "Quelle" : "Quellen"} gestört` : ", alle Quellen in Ordnung"}.` : "Die Pipeline hat noch nichts geliefert. Der erste Lauf in GitHub Actions füllt diese Ansicht."}</p>

      <h2>Alarme</h2>
      <div class="karte">${neu.length ? neu.map((a) => alarmZeile(a, false)).join("") : `<span class="leise">Keine ungelesenen Alarme.</span>`}
        <div class="knopfzeile" style="margin:10px 0 0"><button class="knopf zweit" data-geh="inbox">Inbox öffnen${z.gesamt ? ` (${z.gesamt})` : ""}</button></div></div>

      ${kurse ? `<h2>Märkte</h2><div class="kacheln">${marktKacheln(kurse, "benchmark", 6)}${marktKacheln(kurse, "waehrung", 3)}</div>
        <div class="knopfzeile" style="margin:8px 0 0"><button class="knopf zweit" data-geh="m-kern-maerkte">Märkte und Makro</button></div>` : ""}

      <h2>Module</h2>
      ${module.length ? `<div class="stapel">${module.map((e) => { const k = kachelVon(e, d); return `<button class="karte menue" data-geh="${esc(zielVon(e))}">
          <h3>${esc(e.titel)} ${k.wert ? `<span class="pill ${k.ton || "neutral"}">${esc(k.wert)}</span>` : ""} <span style="color:var(--akzent)">›</span></h3>
          <span class="leise klein">${esc(k.text)}</span></button>`; }).join("")}</div>`
        : leer("Noch keine Module eingebaut. Sie erscheinen hier, sobald ihre Zweige zusammengeführt sind.")}

      ${termine.length ? `<h2>Nächste Termine</h2><div class="karte">${termine.map(({ t, tage }) => `<div class="zeile"><div>${t.sym ? titelKnopf(t.sym, t.text) : esc(t.text)}</div>
          <span class="pill ${tage <= 1 ? "warn" : "neutral"}">${tage === 0 ? "heute" : tage === 1 ? "morgen" : esc(fmt.datum(t.datum))}</span>
          <div class="meta"><span>${esc(t.art)}</span>${t.geschaetzt ? "<span>Termin geschätzt</span>" : ""}</div></div>`).join("")}</div>` : ""}

      ${schlag.length ? `<h2>Schlagzeilen</h2><div class="karte">${schlag.map(newsZeile).join("")}</div>
        <div class="knopfzeile" style="margin:8px 0 0"><button class="knopf zweit" data-geh="m-kern-news">Alle Schlagzeilen</button></div>` : ""}

      <h2>Datenquellen</h2>
      ${quellen.length ? `<div class="karte">${quellen.map(([n, q]) => `<div class="zeile"><div><b>${esc(QUELLE[n] || n)}</b></div><span class="pill ${q.ok ? "gut" : "krit"}">${q.ok ? "in Ordnung" : "gestört"}</span>
          <div class="meta"><span>${esc(fmt.alter(q.zeit))}</span><span>${esc(q.text || "")}</span>${!q.ok && q.letzter_erfolg ? `<span>letzter Erfolg ${esc(fmt.zeit(q.letzter_erfolg))}</span>` : ""}</div></div>`).join("")}</div>`
        : leer("Noch kein Lauf der Pipeline festgehalten.")}
      <p class="klein leise" style="margin-top:10px">Rahmen ${VERSION}${module.length ? ` · ${module.map((e) => `${esc(e.titel)} ${esc(e.version)}`).join(" · ")}` : ""}</p>`;
  }
  const QUELLE = { kurse: "Kurse", fundamental: "Fundamentaldaten", kalender: "Kalender", polymarket: "Prognosemärkte", fred: "Makrodaten (FRED)", insider: "Insider (SEC EDGAR)", news: "Schlagzeilen" };
  function newsZeile(n) {
    const u = sichereAdresse(n.url);
    return `<div class="zeile"><div>${u ? `<a class="twm-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n.titel)}</a>` : esc(n.titel)}</div>
      <div class="meta">${n.sym ? `<span>${titelKnopf(n.sym, n.sym)}</span>` : ""}<span>${esc(n.quelle || "")}</span><span>${esc(fmt.alter(n.zeit))}</span></div></div>`;
  }

  /* ---------- Kern: Märkte und Makro ---------- */
  async function renderMaerkte() {
    const el = doc.getElementById("v-m-kern-maerkte"); if (!el) return;
    const d = await dateienHolen(["kern_kurse.json", "kern_fred.json", "kern_polymarket.json", "kern_insider.json"]);
    const kurse = d["kern_kurse.json"], fr = d["kern_fred.json"], pm = d["kern_polymarket.json"], ins = d["kern_insider.json"];
    const tab = (rolle) => Object.entries((kurse && kurse.titel) || {}).filter(([, k]) => (k.rollen || []).includes(rolle)).map(([sym, k]) =>
      `<tr><td>${esc(k.name || sym)}</td><td class="num">${fmt.zahl(k.kurs)}</td><td class="num ${fmt.ton(k.r1t)}">${fmt.pct(k.r1t)}</td>
       <td class="num ${fmt.ton(k.r1m)}">${fmt.pct(k.r1m)}</td><td class="num ${fmt.ton(k.r1j)}">${fmt.pct(k.r1j, 0)}</td><td class="num">${fmt.pct(k.vom_hoch, 0)}</td></tr>`).join("");
    const kopfzeile = `<tr><th>Name</th><th>Stand</th><th>Tag</th><th>Monat</th><th>Jahr</th><th>vom Hoch</th></tr>`;
    const maerkte = ((pm && pm.maerkte) || []).slice().sort((a, b) => Math.abs(b.d7 || 0) - Math.abs(a.d7 || 0));
    const insider = Object.entries((ins && ins.titel) || {}).filter(([, s]) => s.kaeufe || s.verkaeufe).sort((a, b) => (b[1].netto_usd || 0) - (a[1].netto_usd || 0));
    el.innerHTML = `${kopf("Märkte und Makro")}
      ${!kurse && !fr && !pm ? leer("Noch keine Daten. Sie erscheinen nach dem ersten Lauf der Pipeline.") : ""}
      ${kurse ? `<p class="leise klein">Tagesschlusskurse, Stand ${esc(fmt.zeit(kurse.stand))}.</p>
        <h2>Indizes und Rohstoffe</h2><div class="karte twm-rollen"><table class="twm-tab">${kopfzeile}${tab("benchmark")}</table></div>
        <h2>Währungen</h2><div class="karte twm-rollen"><table class="twm-tab">${kopfzeile}${tab("waehrung")}</table></div>` : ""}
      ${fr && fr.reihen ? `<h2>Makro</h2><div class="karte">${fr.reihen.map((r) => `<div class="zeile"><div>${esc(r.name)}</div><b class="num">${fmt.zahl(r.wert, r.einheit === "Anzahl" ? 0 : 2)}${r.einheit === "%" ? " %" : ""}</b>
        <div class="meta"><span>${esc(fmt.datum(r.datum))}</span><span>20 Werte: ${fmt.punkte(r.d20)}</span><span>250 Werte: ${fmt.punkte(r.d250)}</span></div></div>`).join("")}</div>
        <p class="klein leise" style="margin-top:6px">Quelle: FRED, Federal Reserve Bank of St. Louis.</p>` : ""}
      ${maerkte.length ? `<h2>Prognosemärkte</h2><div class="karte">${maerkte.map((m) => `<div class="zeile"><div>${esc(m.frage)}</div><b class="num">${(m.ja * 100).toFixed(0)} %</b>
        <div class="meta"><span>7 Tage: ${fmt.punkte(m.d7)} Punkte</span><span>30 Tage: ${fmt.punkte(m.d30)} Punkte</span>${m.ende ? `<span>bis ${esc(fmt.datum(m.ende))}</span>` : ""}
        ${(m.betrifft || []).length ? `<span>betrifft ${m.betrifft.map((s) => titelKnopf(s, s)).join(", ")}</span>` : ""}</div></div>`).join("")}</div>
        <p class="klein leise" style="margin-top:6px">Quelle: Polymarket, nur gelesen.</p>` : ""}
      ${insider.length ? `<h2>Insider (30 Tage)</h2><div class="karte">${insider.map(([sym, s]) => `<div class="zeile"><div>${titelKnopf(sym, ((kurse && kurse.titel[sym]) || {}).name || sym)}</div>
        <span class="pill ${s.netto_usd > 0 ? "gut" : s.netto_usd < 0 ? "warn" : "neutral"}">${s.netto_usd > 0 ? "netto Käufe" : s.netto_usd < 0 ? "netto Verkäufe" : "ausgeglichen"}</span>
        <div class="meta"><span>${s.kaeufe} Käufe von ${s.kaeufer} Personen, USD ${fmt.zahl(s.kauf_usd, 0)}</span><span>${s.verkaeufe} Verkäufe von ${s.verkaeufer} Personen, USD ${fmt.zahl(s.verkauf_usd, 0)}</span></div></div>`).join("")}</div>
        <p class="klein leise" style="margin-top:6px">Quelle: SEC EDGAR, Form 4, nur Geschäfte am offenen Markt.</p>` : ""}`;
  }

  /* ---------- Kern: Schlagzeilen ---------- */
  async function renderNews() {
    const el = doc.getElementById("v-m-kern-news"); if (!el) return;
    const d = await dateienHolen(["kern_news.json", "kern_kurse.json"]);
    const news = d["kern_news.json"], kurse = d["kern_kurse.json"];
    const rolle = (sym) => ((kurse && kurse.titel[sym]) || {}).rollen || [];
    const f = Z.newsFilter;
    const liste = ((news && news.schlagzeilen) || []).filter((n) => f === "alle" || (f === "depot" ? n.sym && rolle(n.sym).includes("position") : f === "watchlist" ? n.sym && rolle(n.sym).includes("watchlist") : !n.sym));
    const chip = (id, t) => `<button class="chip${f === id ? " twm-aktiv" : ""}" data-news-filter="${id}">${t}</button>`;
    el.innerHTML = `${kopf("Schlagzeilen")}
      <p class="leise klein">${news ? `Stand ${esc(fmt.zeit(news.stand))}. Nur Titel und Link, die Artikel liegen bei den Quellen.` : ""}</p>
      <div class="chips">${chip("alle", "Alle")}${chip("depot", "Depot")}${chip("watchlist", "Watchlist")}${chip("makro", "Notenbanken")}</div>
      ${liste.length ? `<div class="karte">${liste.slice(0, 150).map(newsZeile).join("")}</div>` : leer(news ? "Keine Schlagzeilen in dieser Auswahl." : "Noch keine Schlagzeilen. Sie erscheinen nach dem ersten Lauf der Pipeline.")}`;
  }

  /* ---------- Ansichten der Module ---------- */
  function kontext(e, dateien) {
    return { name: e.name, eintrag: e, dateien: dateien || {}, datei, dateienHolen, esc, fmt, sichereAdresse, tageBis, geheZu: (v) => geheZu(v),
      titelOeffnen: (sym) => { if (kenntTitel(sym)) oeffneTitel(sym); }, kenntTitel, dok: dok(e.name), kopf, leer,
      get daten() { return typeof D === "undefined" ? null : D; }, alarme: () => Z.alarme.filter((a) => a.modul === e.name) };
  }
  async function renderModul(e, ansicht) {
    const el = doc.getElementById("v-" + ansicht); if (!el) return;
    const impl = Z.impl.get(e.name);
    if (!impl || typeof impl.render !== "function") {
      el.innerHTML = `${kopf(e.titel)}${leer(Z.fehlt.has(e.name) ? "Dieses Modul konnte nicht geladen werden. Die übrige App läuft normal weiter." : "Dieses Modul hat noch keine Ansicht.")}`;
      return;
    }
    try {
      if (!el.innerHTML) el.innerHTML = `${kopf(e.titel)}${leer("Lädt …")}`;
      const d = await dateienHolen(e.dateien);
      await impl.render(el, kontext(e, d), ansicht === "m-" + e.name ? null : ansicht.slice(("m-" + e.name + "-").length));
    } catch (err) {
      el.innerHTML = `${kopf(e.titel)}<div class="notiz">Das Modul «${esc(e.titel)}» meldet einen Fehler und wurde angehalten. Die übrige App läuft normal weiter.<br><span class="klein leise">${esc(String(err && err.message || err).slice(0, 200))}</span></div>`;
    }
  }
  function renderAktuell() {
    const h = location.hash.slice(1);
    if (h === "mehr") { try { renderMehr(); } catch (e) { /* Hauptskript noch nicht bereit */ } return null; }
    if (h === "zentrale") return renderZentrale();
    if (h === "inbox") return alarmeLaden().then(renderInbox);
    if (h === "m-kern-maerkte") return renderMaerkte();
    if (h === "m-kern-news") return renderNews();
    const e = Z.eintraege.find((x) => !x.fest && !x.ansicht && ansichtenVon(x).includes(h));   // eigene Ansichten zeichnet das Modul selbst
    if (e) return renderModul(e, h);
    return null;
  }

  /* ---------- Bedienung ---------- */
  doc.addEventListener("click", async (ev) => {
    const t = ev.target; if (!t || !t.closest) return;
    const auf = t.closest("[data-alarm-auf]"); if (auf) { alarmOeffnen(auf.dataset.alarmAuf); return; }
    const erl = t.closest("[data-alarm-erledigt]");
    if (erl) {
      const id = erl.dataset.alarmErledigt;
      if (Z.zustand.erledigt[id]) delete Z.zustand.erledigt[id]; else { Z.zustand.erledigt[id] = new Date().toISOString(); Z.zustand.gelesen[id] = Z.zustand.gelesen[id] || Z.zustand.erledigt[id]; }
      renderInbox(); const ok = await zustandSpeichern();
      const st = doc.getElementById("twm-inbox-status"); if (st && !ok) st.textContent = "Speichern hat nicht geklappt. Der Stand gilt nur bis zum Neuladen.";
      return;
    }
    const fi = t.closest("[data-inbox-filter]"); if (fi) { Z.inboxFilter = fi.dataset.inboxFilter; renderInbox(); return; }
    const fn = t.closest("[data-news-filter]"); if (fn) { Z.newsFilter = fn.dataset.newsFilter; renderNews(); return; }
    if (t.id === "twm-alle-gelesen") {
      const jetzt = new Date().toISOString();
      for (const a of ungelesen(Z.alarme, Z.zustand)) Z.zustand.gelesen[a.id] = jetzt;
      renderInbox(); await zustandSpeichern(); return;
    }
    if (t.id === "twm-neu-laden") { t.disabled = true; await dateienHolen([...Z.dateien.keys()], true); await alarmeLaden(true); renderAktuell(); }
  });
  wurzel.addEventListener("hashchange", () => { if (Z.bereit) renderAktuell(); });
  doc.addEventListener("visibilitychange", () => { if (Z.bereit && doc.visibilityState === "visible") alarmeLaden().then(() => { if (["zentrale", "inbox"].includes(location.hash.slice(1))) renderAktuell(); }); });

  /* ---------- Schnittstelle für Module ---------- */
  wurzel.TWM = {
    version: VERSION, esc, fmt, datei, dateienHolen, sichereAdresse, tageBis,
    /* Ein Modul meldet sich an: TWM.modul("name", { render(el, kontext, unteransicht), kachel(kontext) }) */
    modul(name, impl) { if (NAME.test(String(name)) && impl && typeof impl === "object") { Z.impl.set(name, impl); Z.fehlt.delete(name); } },
    neuZeichnen() { if (Z.bereit) renderAktuell(); },
    eintraege: () => Z.eintraege.slice(), alarme: () => Z.alarme.slice(),
  };

  /* ---------- Start ---------- */
  TW.bereit.then(async () => {
    try {
      await registryLaden();
      navigationBauen();
      Z.bereit = true;
      zeige();                       // falls die Seite direkt auf einer Modul-Ansicht geöffnet wurde
      try { renderMehr(); } catch (e) { /* das Hauptskript zeichnet «Mehr», sobald seine Daten da sind */ }
      await alarmeLaden();
      try { renderMehr(); } catch (e) { /* wie oben */ }
      renderAktuell();
    } catch (e) { /* der Rahmen darf die App nie anhalten */ }
  });
})(typeof window !== "undefined" ? window : globalThis);
