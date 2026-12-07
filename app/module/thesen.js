/* Trendwerk – Modul «thesen» (Oberfläche).
   Thesenblatt je Titel, Zeitstrahl der Fassungen, Ampel der Bruchkriterien, These gegen Gegenthese, Vergleich Radar gegen Depot.
   Liest zur Laufzeit vier Dateien aus Supabase (Tabelle tw_dateien, nur mit Login): thesen.json (Teil A, Depot), thesen_b.json (Teil B, Radar),
   thesen_stand.json (Zustand vom Thesen-Prüfer) und thesen_inbox.json (Alarme). Diese Datei enthält keine Daten.
   Einbinden: <link rel="stylesheet" href="app/module/thesen.css"> und <script src="app/module/thesen.js"></script> nach tw-app.js,
   oder über den Modul-Rahmen des Kerns (app/module/thesen.registry.json). Ohne Rahmen hängt sich das Modul selbst unter «Mehr» ein. */
(function (wurzel) {
  "use strict";
  const DATEIEN = ["thesen.json", "thesen_b.json", "thesen_stand.json", "thesen_inbox.json"];
  const VERSION = "1.0.0";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zahl = (x) => (x === null || x === undefined || x === "" || isNaN(Number(x)) ? null : Number(x));
  const komma = (v, d = 1) => Number(v).toFixed(d).replace(".", ",");
  const vz = (v, d = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + komma(Math.abs(v), d);
  const pctText = (v, d = 1) => (zahl(v) === null ? "–" : vz(zahl(v), d) + " %");
  const rund = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
  const wert = (v, cur) => (zahl(v) === null ? "–" : String(rund(zahl(v))).replace(".", ",") + (cur ? " " + esc(cur) : ""));
  const datumCH = (d) => (/^\d{4}-\d{2}-\d{2}/.test(d || "") ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : /^\d{4}-\d{2}$/.test(d || "") ? `${d.slice(5, 7)}.${d.slice(0, 4)}` : String(d || ""));
  const tageBis = (d, heute) => Math.round((Date.parse(String(d).slice(0, 10) + "T00:00:00Z") - Date.parse(heute + "T00:00:00Z")) / 864e5);
  const heuteISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

  const ZUSTAND = {
    intakt: ["gut", "intakt"], beobachten: ["warn", "beobachten"], verletzt: ["krit", "verletzt"], erfuellt: ["gut", "erfüllt"],
    keine_these: ["neutral", "keine These"], ohne_daten: ["neutral", "ohne Daten"], ungeprueft: ["neutral", "noch nicht geprüft"],
  };
  const SZEN = [["gut", "Gut"], ["mittel", "Mittel"], ["schlecht", "Schlecht"]];
  const URTEIL = { klar_staerker: ["gut", "klar stärker"], staerker: ["gut", "stärker"], gleichauf: ["neutral", "gleichauf"], schwaecher: ["neutral", "schwächer"] };
  const STUFE = { krit: "krit", warn: "warn", info: "neutral" };
  const pill = (z) => { const [ton, text] = ZUSTAND[z] || ZUSTAND.ungeprueft; return `<span class="pill ${ton}">${esc(text)}</span>`; };

  /* ---------- Daten ordnen (rein, ohne DOM) ---------- */
  function ordnen(roh) {
    const lies = (n) => { const v = roh && roh[n]; return v && typeof v === "object" ? v : null; };
    const a = lies("thesen.json"), b = lies("thesen_b.json"), stand = lies("thesen_stand.json") || {}, inbox = lies("thesen_inbox.json") || {};
    const titel = [];
    for (const [teil, best] of [["A", a], ["B", b]]) {
      for (const [sym, e] of Object.entries((best && best.thesen) || {})) {
        if (!e || !e.aktuell) continue;
        const s = (stand.titel || {})[sym] || null;
        const veraltet = !!(s && s.fassung !== e.aktuell.fassung);   // der Prüfer kennt die neue Fassung noch nicht
        titel.push({ sym, teil, these: e.aktuell, fassungen: e.fassungen || [], stand: veraltet ? null : s,
          status: s && !veraltet ? s.status : (e.aktuell.ergebnis === "these" ? "ungeprueft" : "keine_these"), checks: ((best.checks || {})[sym]) || [] });
      }
    }
    const rang = { verletzt: 0, beobachten: 1, erfuellt: 2, ungeprueft: 3, intakt: 4, keine_these: 5 };
    titel.sort((x, y) => (rang[x.status] - rang[y.status]) || String(x.these.name || x.sym).localeCompare(String(y.these.name || y.sym), "de"));
    return { titel, stand, vergleich: stand.vergleich || null, alarme: Array.isArray(inbox.alarme) ? inbox.alarme : [], geprueft: stand.geprueft || null,
      leer: !titel.length, hinweise: stand.hinweise || [] };
  }
  const finde = (M, sym) => M.titel.find((t) => t.sym === sym) || null;

  /* ---------- Bausteine ---------- */
  function ampelPunkte(t) {
    const ks = (t.stand && t.stand.kriterien) || (t.these.kriterien || []).map((k) => ({ id: k.id, status: "ungeprueft", text: k.text }));
    if (!ks.length) return "";
    return `<span class="th-punkte" role="img" aria-label="Kriterien: ${esc(ks.map((k) => (ZUSTAND[k.status] || ZUSTAND.ungeprueft)[1]).join(", "))}">${ks.map((k) => `<i class="th-l ${esc(k.rolle === "ziel" && k.status === "intakt" ? "ungeprueft" : k.status)}" title="${esc(k.text || k.id)}"></i>`).join("")}</span>`;
  }
  function karte(t, heute) {
    const th = t.these, hat = th.ergebnis === "these", tage = th.verfall ? tageBis(th.verfall, heute) : null;
    const fuss = [hat && zahl(th.erwartung_pct) !== null ? `Erwartung ${pctText(th.erwartung_pct)} in 6 Monaten` : "", hat && th.sicherheit_pct ? `Sicherheit ${esc(th.sicherheit_pct)} %` : "",
      `Fassung ${esc(th.fassung)} vom ${esc(datumCH(th.stand))}`, tage === null ? "" : tage < 0 ? "verfallen" : `gilt noch ${tage} ${tage === 1 ? "Tag" : "Tage"}`].filter(Boolean).join(" · ");
    return `<button class="karte menue th-karte ${esc(t.status)}" data-th-sym="${esc(t.sym)}">
      <span class="th-kopf"><h3>${esc(th.name || t.sym)}</h3>${pill(t.status)}</span>
      <span class="th-satz${hat ? "" : " leise"}">${hat ? "" : "Keine eigene These: "}${esc(th.these)}</span>
      <span class="th-fuss"><span class="leise klein">${fuss}</span>${ampelPunkte(t)}</span></button>`;
  }
  function gruende(t) {
    const g = (t.stand && t.stand.gruende) || [];
    if (!g.length) return "";
    return `<div class="th-gruende ${esc(t.status)}"><b>${t.status === "verletzt" ? "Warum verletzt" : t.status === "erfuellt" ? "Warum erfüllt" : "Was zu beobachten ist"}</b><ul>${g.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
  }
  function belegListe(th, ids) {
    const bs = (th.belege || []).filter((b) => !ids || ids.includes(b.id));
    return bs.map((b) => { const q = b.quelle || {}, ok = /^https:\/\//.test(q.url || "");
      return `<li>${esc(b.aussage)} <span class="leise klein">${ok ? `<a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.titel || q.url)}</a>` : esc(q.titel || "")}, ${esc(datumCH(b.datum))}</span></li>`; }).join("");
  }
  function gegenueber(th) {
    const g = th.gegenthese || {}, gs = zahl(g.staerke_pct);
    const dafuer = th.ergebnis === "these"
      ? `<ol class="th-treiber">${(th.treiber || []).map((tr) => `<li><b>${esc(tr.text)}</b><ul class="th-belege">${belegListe(th, tr.belege || [])}</ul></li>`).join("")}</ol>`
      : `<p class="leise">Die Recherche hat keinen prüfbaren Grund gefunden, warum der Titel in sechs Monaten mehr wert ist, als der Kurs heute einpreist.</p><ul class="th-belege">${belegListe(th)}</ul>`;
    return `<div class="th-waage">
      <div class="th-seite dafuer"><h4>${th.ergebnis === "these" ? "These" : "Befund"}</h4><p class="th-gross">${esc(th.these)}</p>${dafuer}</div>
      <div class="th-seite dagegen"><h4>Gegenthese</h4><p class="th-gross">${esc(g.text || "–")}</p>${(g.belege || []).length ? `<ul class="th-belege">${belegListe(th, g.belege)}</ul>` : ""}</div>
    </div>${gs !== null ? `<div class="th-gewicht" role="img" aria-label="Gegenthese behält mit ${gs} % recht"><i style="width:${100 - gs}%"></i></div>
      <div class="zeitachse"><span>These hält: ${100 - gs} %</span><span>Gegenthese behält recht: ${gs} %</span></div>` : ""}`;
  }
  function szenarien(t) {
    const th = t.these, sz = th.szenarien || {}, kurs = zahl(th.kurs), s = t.stand;
    if (th.ergebnis !== "these" || !kurs) return "";
    const zeilen = SZEN.map(([k, name]) => { const x = sz[k] || {}, r = zahl(x.wert) !== null ? (x.wert / kurs - 1) * 100 : null, h = x.herleitung || {};
      return `<div class="th-szen ${k}"><div class="th-szen-kopf"><b>${name}</b><span class="num">${esc(x.p)} %</span><span class="num">${wert(x.wert, th.waehrung)}</span><span class="num ${r >= 0 ? "plus" : "minus"}">${pctText(r, 0)}</span></div>
        <div class="balken"><i style="width:${Math.max(0, Math.min(100, zahl(x.p) || 0))}%"></i></div>
        <p class="klein">${esc(x.text)}${h.kennzahl ? `<br><span class="leise">Herleitung: ${esc(h.kennzahl)} ${wert(h.wert, h.einheit)} × ${esc(String(h.vielfaches).replace(".", ","))}.</span>` : ""}</p></div>`; }).join("");
    const mit = s && zahl(s.erwartung_mit_markt) !== null && Math.abs(s.markt_delta || 0) >= 0.1
      ? ` Mit dem heutigen Stand der Prognosemärkte: <b>${pctText(s.erwartung_mit_markt)}</b> (${vz(s.markt_delta)} Punkte).` : "";
    return `<h3 class="th-h">Drei Szenarien für sechs Monate</h3><div class="karte">${zeilen}
      <p class="th-summe">Erwartung <b>${pctText(th.erwartung_pct)}</b> gegenüber dem Kurs der Fassung (${wert(kurs, th.waehrung)}), Sicherheit ${esc(th.sicherheit_pct)} %.${mit}</p>
      <p class="leise klein">Die Werte sind eine eigene Schätzung aus Kennzahl mal Vielfachem, keine Kursziele und keine Marken zum Handeln.</p></div>`;
  }
  function istText(k) {
    if (zahl(k.ist) === null) return "";
    const p = k.typ === "markt", f = (v) => (p ? komma(v * 100, 0) + " %" : String(rund(v)).replace(".", ","));
    return `Ist ${f(k.ist)}${zahl(k.schwelle) !== null ? `, Schwelle ${k.vergleich || ""} ${f(k.schwelle)}` : ""}`;
  }
  function ampel(t) {
    const th = t.these, vom = Object.fromEntries(((t.stand && t.stand.kriterien) || []).map((k) => [k.id, k]));
    const ks = (th.kriterien || []).map((k) => Object.assign({ status: "ungeprueft" }, k, vom[k.id] || {}));
    if (!ks.length) return "";
    const zeile = (k) => { const offen = k.rolle === "ziel" && k.status === "intakt", [ton, text] = offen ? ["neutral", "offen"] : (ZUSTAND[k.status] || ZUSTAND.ungeprueft), a = zahl(k.abstand), licht = offen ? "ungeprueft" : k.status;
      const naehe = a === null || k.status === "ohne_daten" ? "" : `<div class="balken th-naehe" title="Abstand zur Schwelle"><i style="width:${Math.max(4, Math.min(100, 100 - Math.max(0, a) * (k.typ === "markt" ? 250 : 400)))}%"></i></div>`;
      const meta = [istText(k), k.datum ? `Stichtag ${datumCH(k.datum)}` : "", k.grund || "", k.seit ? `seit ${datumCH(k.seit)}` : "", k.quelle ? `Quelle ${k.quelle}` : ""].filter(Boolean).map(esc).join(" · ");
      return `<li class="th-krit ${esc(k.status)}"><i class="th-l gross ${esc(licht)}" aria-hidden="true"></i><div><span class="th-krit-kopf"><b>${esc(k.text)}</b><span class="pill ${ton}">${esc(text)}</span></span>${naehe}<span class="leise klein">${k.rolle === "ziel" ? "Ziel-Kriterium · " : ""}${meta}</span></div></li>`; };
    return `<h3 class="th-h">Ampel der Bruchkriterien</h3><div class="karte"><ul class="th-ampel">${ks.map(zeile).join("")}</ul>
      <p class="leise klein">Geprüft ${t.stand ? esc(datumCH(t.stand.geprueft)) : "noch nie"}. Rot heisst: Die These gilt nicht mehr und wird neu gefasst. Die Kriterien sind keine Marken zum Kaufen oder Verkaufen.</p></div>`;
  }
  function termine(t, heute) {
    const th = t.these, ev = (th.ereignisse || []).slice().sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
    const ms = (t.stand && t.stand.maerkte && t.stand.maerkte.length ? t.stand.maerkte : th.maerkte) || [];
    if (!ev.length && !ms.length) return "";
    const c = t.stand && t.stand.check;
    const checkText = c ? `<p class="th-check ${c.status === "gefaehrdet" || c.status === "offen" ? "warn" : ""}"><b>Thesen-Check nach den Zahlen vom ${esc(datumCH(c.zahlen_datum))}:</b> ${
      { offen: "steht noch aus, der nächste Lauf prüft die Zahlen gegen die These.", stuetzt: "Die Zahlen stützen die These.", neutral: "Die Zahlen ändern das Bild nicht.", gefaehrdet: "Die Zahlen gefährden die These." }[c.status] || esc(c.status)}${c.urteil ? " " + esc(c.urteil) : ""}</p>` : "";
    return `<h3 class="th-h">Ereignisse und Prognosemärkte</h3><div class="karte">${checkText}
      ${ev.length ? `<ul class="th-ereignisse">${ev.map((e) => `<li class="${String(e.datum) < heute.slice(0, String(e.datum).length) ? "vorbei" : ""}"><span class="num">${esc(datumCH(e.datum))}</span><span>${esc(e.text)}</span></li>`).join("")}</ul>` : ""}
      ${ms.map((m) => { const ja = zahl(m.ja), b = zahl(m.basis);
        return `<div class="th-markt"><span>${esc(m.frage || m.slug)}</span><span class="num">${ja !== null ? `<b>${komma(ja * 100, 0)} %</b>` : "–"}${b !== null ? ` <span class="leise klein">bei der Fassung ${komma(b * 100, 0)} %</span>` : ""}</span>
          <div class="balken"><i style="width:${Math.round((ja !== null ? ja : b || 0) * 100)}%"></i></div>${zahl(m.delta) !== null && Math.abs(m.delta) >= 0.1 ? `<span class="leise klein">Wirkung auf die Erwartung: ${vz(m.delta)} Punkte</span>` : ""}</div>`; }).join("")}
      ${ms.length ? `<p class="leise klein">Wahrscheinlichkeiten aus Prognosemärkten, nur gelesen.</p>` : ""}</div>`;
  }
  function zeitstrahl(t) {
    const th = t.these, alle = [Object.assign({ aktuell: true }, th)].concat((t.fassungen || []).slice().reverse());
    const punkt = (f) => { const a = f.aenderung || {}, was = (a.was || []).filter(Boolean);
      return `<li class="${f.aktuell ? "aktuell" : ""}"><div class="th-zs-kopf"><b>Fassung ${esc(f.fassung)}</b><span class="leise klein">${esc(datumCH(f.stand))}${f.abgeloest ? ` bis ${esc(datumCH(f.abgeloest))}` : ""}</span>${f.aktuell ? pill(t.status) : f.status_am_ende ? `<span class="pill neutral">am Ende: ${esc((ZUSTAND[f.status_am_ende] || [0, f.status_am_ende])[1])}</span>` : ""}</div>
        <p class="${f.aktuell ? "" : "leise"}">${f.ergebnis === "keine_these" ? "Keine eigene These: " : ""}${esc(f.these)}${zahl(f.erwartung_pct) !== null ? ` <span class="num klein">(${pctText(f.erwartung_pct)})</span>` : ""}</p>
        ${was.length ? `<ul class="th-was">${was.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}${a.warum && a.warum !== "Erste Fassung" ? `<p class="klein"><b>Warum:</b> ${esc(a.warum)}</p>` : ""}</li>`; };
    return `<h3 class="th-h">Zeitstrahl der Fassungen</h3><div class="karte"><ol class="th-zeitstrahl">${alle.map(punkt).join("")}</ol></div>`;
  }
  function vergleichKarte(v, knopf) {
    if (!v) return "";
    const [ton, text] = URTEIL[v.urteil] || URTEIL.gleichauf, k = v.kandidat, d = v.depot, max = Math.max(Math.abs(v.staerke_kandidat), Math.abs(v.staerke_depot), 1);
    const zeile = (x, s, rolle) => `<div class="th-vgl-zeile"><span><b>${esc(x.name || x.sym)}</b> <span class="leise klein">${rolle}</span></span><span class="num">${s <= -100 ? "verletzt" : vz(s) + " Punkte"}</span>
      <div class="balken"><i class="${s < 0 ? "m" : ""}" style="width:${s <= -100 ? 100 : Math.round(Math.abs(s) / max * 100)}%"></i></div>
      <span class="leise klein">${x.ergebnis === "these" ? esc(x.these) : "Keine eigene These"}${zahl(x.erwartung_pct) !== null ? ` · Erwartung ${pctText(x.erwartung_pct)}, Sicherheit ${esc(x.sicherheit_pct)} %` : ""}</span></div>`;
    return `<div class="karte th-vgl"${knopf ? ` data-th-sym="${esc(k.sym)}" role="button" tabindex="0"` : ""}><div class="th-kopf"><h3>${esc(k.name || k.sym)} gegen ${esc(d.name || d.sym)}</h3><span class="pill ${ton}">${text}</span></div>
      ${zeile(k, v.staerke_kandidat, "Radar-Kandidat")}${zeile(d, v.staerke_depot, "schwächste Depot-These")}
      ${(v.gruende || []).length ? `<ul class="th-was">${v.gruende.map((g) => `<li>${esc(g)}</li>`).join("")}</ul>` : ""}
      <p class="leise klein">Stärke = Erwartung in sechs Monaten mal Sicherheit; «beobachten» kostet zwei Punkte. Der Vergleich ist eine Gegenüberstellung, kein Auftrag.</p></div>`;
  }

  /* ---------- Ansichten ---------- */
  function blatt(M, sym, heute) {
    const t = finde(M, sym), zur = `<button class="zurueck" data-th-zurueck="1">‹ Thesen</button>`;
    if (!t) return `${zur}<div class="notiz">Für ${esc(sym)} gibt es noch keine These. Der nächste Wochenlauf fasst sie.</div>`;
    const th = t.these, tage = th.verfall ? tageBis(th.verfall, heute) : null, v = t.teil === "B" && M.vergleich ? (M.vergleich.vergleiche || []).find((x) => x.kandidat.sym === sym) : null;
    return `${zur}<div class="th-blatt"><div class="th-titel"><h2>${esc(th.name || sym)}</h2>${pill(t.status)}</div>
      <p class="leise klein th-meta">${t.teil === "A" ? "Depot" : "Radar-Kandidat"} · ${esc(sym)} · Fassung ${esc(th.fassung)} vom ${esc(datumCH(th.stand))} · ${tage === null ? "" : tage < 0 ? `verfallen seit ${esc(datumCH(th.verfall))}` : `gilt bis ${esc(datumCH(th.verfall))}`}${t.stand && t.stand.seit ? ` · Zustand seit ${esc(datumCH(t.stand.seit))}` : ""}</p>
      ${gruende(t)}
      <h3 class="th-h">These gegen Gegenthese</h3><div class="karte">${gegenueber(th)}</div>
      ${szenarien(t)}${ampel(t)}${termine(t, heute)}${v ? `<h3 class="th-h">Gegen die schwächste Depot-These</h3>${vergleichKarte(v, false)}` : ""}${zeitstrahl(t)}
      <details class="quellen"><summary>${(th.belege || []).length} Belege mit Quelle und Datum</summary><ul>${belegListe(th)}</ul></details>
      <p class="leise klein">Die These stammt aus der eigenen Recherche der KI. Mindesthaltedauer im Topf: sechs Monate.</p></div>`;
  }
  function uebersicht(M, reiter, heute, gesehen) {
    const z = M.stand.zaehler || {}, neu = M.alarme.filter((a) => !gesehen || a.zeit > gesehen).length;
    const tabs = [["A", "Depot"], ["B", "Radar"], ["vergleich", "Vergleich"], ["alarme", `Meldungen${neu ? ` (${neu})` : ""}`]];
    const kopf = `<h2>Thesen</h2><p class="leise klein th-meta">${M.geprueft ? `Geprüft ${esc(new Date(M.geprueft).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}` : "Noch kein Prüflauf"}${
      M.titel.length ? ` · ${["verletzt", "beobachten", "erfuellt", "intakt", "keine_these"].filter((k) => z[k]).map((k) => `${z[k]} ${ZUSTAND[k][1]}`).join(", ")}` : ""}</p>
      <div class="seg th-seg" role="group" aria-label="Bereich">${tabs.map(([k, n]) => `<button aria-pressed="${k === reiter}" data-th-reiter="${k}">${n}</button>`).join("")}</div>`;
    if (M.leer && reiter !== "alarme") return `${kopf}<div class="notiz">Noch keine Thesen. Der Wochenlauf recherchiert je Titel eine eigene These oder stellt fest, dass es keine gibt; danach erscheinen sie hier.</div>`;
    let inhalt = "";
    if (reiter === "A" || reiter === "B") {
      const liste = M.titel.filter((t) => t.teil === reiter);
      inhalt = liste.length ? `<div class="stapel">${liste.map((t) => karte(t, heute)).join("")}</div>`
        : `<div class="notiz">${reiter === "A" ? "Für das Depot" : "Für Radar-Kandidaten"} gibt es noch keine Thesen.</div>`;
    } else if (reiter === "vergleich") {
      const v = M.vergleich, s = v && v.schwaechste;
      inhalt = !s ? `<div class="notiz">Der Vergleich braucht mindestens eine These im Depot und einen Prüflauf.</div>`
        : `<div class="karte th-schwach" data-th-sym="${esc(s.sym)}" role="button" tabindex="0"><span class="leise klein">Schwächste These im Depot</span><div class="th-kopf"><h3>${esc(s.name || s.sym)}</h3>${pill(s.status)}</div>
            <span class="leise klein">Stärke ${s.staerke <= -100 ? "verletzt" : vz(s.staerke) + " Punkte"}${(v.rangliste_depot || []).length > 1 ? ` · danach ${v.rangliste_depot.slice(1, 4).map((r) => `${esc(r.name || r.sym)} ${r.staerke <= -100 ? "verletzt" : vz(r.staerke)}`).join(", ")}` : ""}</span></div>
           ${(v.vergleiche || []).length ? `<div class="stapel">${v.vergleiche.map((x) => vergleichKarte(x, true)).join("")}</div>` : `<div class="notiz">Noch kein Radar-Kandidat mit These.</div>`}`;
    } else {
      inhalt = M.alarme.length ? `<div class="stapel">${M.alarme.map((a) => `<button class="karte menue th-alarm ${STUFE[a.stufe] || "neutral"}${!gesehen || a.zeit > gesehen ? " neu" : ""}" ${a.sym ? `data-th-sym="${esc(a.sym)}"` : ""}>
          <span class="th-kopf"><h3>${esc(a.titel)}</h3><span class="leise klein">${esc(new Date(a.zeit).toLocaleString("de-CH", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}</span></span><span class="klein">${esc(a.text)}</span></button>`).join("")}</div>`
        : `<div class="notiz">Keine Meldungen. Der Prüfer meldet hier, wenn eine These verletzt, erfüllt oder neu zu beobachten ist.</div>`;
    }
    return kopf + inhalt + (M.hinweise.length ? `<p class="leise klein" style="margin-top:10px">Hinweise des letzten Prüflaufs: ${M.hinweise.map(esc).join("; ")}</p>` : "");
  }
  function teaser(M) {
    if (!M || M.leer) return "Eigene Thesen der KI je Titel, mit Gegenthese und Bruchkriterien";
    const z = M.stand.zaehler || {};
    return `${M.titel.length} Thesen` + ["verletzt", "beobachten", "erfuellt"].filter((k) => z[k]).map((k) => `, ${z[k]} ${ZUSTAND[k][1]}`).join("") + (!z.verletzt && !z.beobachten ? ", alle intakt oder ohne These" : "");
  }

  const api = { VERSION, DATEIEN, ordnen, blatt, uebersicht, karte, vergleichKarte, teaser, esc };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }   // Tests in Node

  /* ---------- Laden, Zeichnen, Einhängen (Browser) ---------- */
  const Z = { M: null, sym: "", reiter: "A", fehler: "", laedt: null, el: null };
  async function holen() {
    const TW = wurzel.TW, roh = {};
    if (TW && TW.TEST) {
      await Promise.all(DATEIEN.map(async (n) => { try { const r = await fetch("../testdaten/" + n); if (r.ok) roh[n] = await r.json(); } catch (e) { /* fehlt */ } }));
      return roh;
    }
    if (!TW || !TW.sb) throw new Error("Keine Verbindung zur Datenbank");
    const { data, error } = await TW.sb.from("tw_dateien").select("name,roh,inhalt").in("name", DATEIEN);
    if (error) throw error;
    for (const r of data || []) {
      let v = r.inhalt;
      if ((v === null || v === undefined || v === "") && r.roh) { try { v = JSON.parse(r.roh); } catch (e) { v = null; } }
      roh[r.name] = v;
    }
    return roh;
  }
  function laden(neu) {
    if (Z.laedt && !neu) return Z.laedt;
    Z.laedt = (async () => {
      try { if (wurzel.TW && wurzel.TW.bereit) await wurzel.TW.bereit; Z.M = ordnen(await holen()); Z.fehler = ""; }
      catch (e) { Z.fehler = "Die Thesen lassen sich gerade nicht laden. Prüf die Verbindung und lade neu."; }
      zeichnen(); mehrKarte();
      return Z.M;
    })();
    return Z.laedt;
  }
  const ablage = () => (wurzel.TW && wurzel.TW.ablage) || { get: () => null, set: () => {} };
  function zeichnen(el) {
    el = el || Z.el || document.getElementById("v-thesen"); if (!el) return;
    Z.el = el;
    if (Z.fehler) { el.innerHTML = `<h2>Thesen</h2><div class="notiz">${esc(Z.fehler)}</div><div class="knopfzeile"><button class="knopf zweit" data-th-neu="1">Nochmals laden</button></div>`; return; }
    if (!Z.M) { el.innerHTML = `<h2>Thesen</h2><p class="leise">Lädt …</p>`; return; }
    const gesehen = ablage().get("tw-thesen-gesehen") || "";
    el.innerHTML = Z.sym ? blatt(Z.M, Z.sym, heuteISO()) : uebersicht(Z.M, Z.reiter, heuteISO(), gesehen);
    if (!Z.sym && Z.reiter === "alarme" && Z.M.alarme.length) ablage().set("tw-thesen-gesehen", Z.M.alarme[0].zeit);
  }
  function oeffne(sym) {
    Z.sym = sym || "";
    if (sym && Z.M) { const t = finde(Z.M, sym); if (t) Z.reiter = t.teil; }
    if (location.hash !== "#thesen") location.hash = "thesen"; else { zeichnen(); wurzel.scrollTo(0, 0); }
  }
  function klick(e) {
    const el = e.target.closest ? e.target : null; if (!el) return;
    if (e.type === "keydown" && !(e.key === "Enter" || e.key === " ")) return;
    if (el.closest("a")) return;
    const r = el.closest("[data-th-reiter]"); if (r) { Z.reiter = r.dataset.thReiter; zeichnen(); return; }
    if (el.closest("[data-th-zurueck]")) { Z.sym = ""; zeichnen(); wurzel.scrollTo(0, 0); return; }
    if (el.closest("[data-th-neu]")) { Z.M = null; zeichnen(); laden(true); return; }
    const s = el.closest("[data-th-sym]"); if (s && (e.type === "click" || s.getAttribute("role") === "button")) { if (e.type === "keydown") e.preventDefault(); oeffne(s.dataset.thSym); }
  }
  function mehrKarte() {
    const stapel = document.querySelector("#v-mehr .stapel"); if (!stapel) return;
    let k = stapel.querySelector('[data-geh="thesen"]');
    if (!k) { k = document.createElement("button"); k.className = "karte menue"; k.dataset.geh = "thesen"; stapel.insertBefore(k, stapel.firstChild); }
    k.innerHTML = `<h3>Thesen <span style="color:var(--akzent)">›</span></h3><span class="leise klein">${esc(teaser(Z.M))}</span>`;
  }
  function route() {
    const h = location.hash.slice(1);
    if (h.startsWith("thesen/")) { Z.sym = decodeURIComponent(h.slice(7)); if (Z.M) { const t = finde(Z.M, Z.sym); if (t) Z.reiter = t.teil; } history.replaceState(null, "", "#thesen"); wurzel.dispatchEvent(new HashChangeEvent("hashchange")); return; }
    if (h === "thesen") { laden(); zeichnen(); }
  }
  /* Ohne Modul-Rahmen: eigene Ansicht «thesen» in die bestehende App hängen (Abschnitt, Navigation, Karte unter «Mehr»). */
  function einhaengen() {
    if (Z.eingehaengt) return; Z.eingehaengt = true;
    if (!document.getElementById("v-thesen")) {
      const s = document.createElement("section"); s.id = "v-thesen"; s.hidden = true;
      (document.querySelector("main") || document.querySelector("section").parentNode).appendChild(s);
    }
    Z.el = document.getElementById("v-thesen");
    Z.el.addEventListener("click", klick); Z.el.addEventListener("keydown", klick);
    try { if (typeof ANSICHTEN !== "undefined" && !ANSICHTEN.includes("thesen")) ANSICHTEN.push("thesen"); } catch (e) { /* Rahmen ohne ANSICHTEN */ }
    try { if (typeof renderMehr === "function") { const vorher = renderMehr; renderMehr = function () { vorher(); mehrKarte(); }; } } catch (e) { /* ohne «Mehr» */ }   // eslint-disable-line no-global-assign
    wurzel.addEventListener("hashchange", route);
    mehrKarte(); laden();
    if (location.hash.slice(1).startsWith("thesen")) { route(); try { if (typeof zeige === "function") zeige(); } catch (e) { /* egal */ } }
  }
  /* Schnittstelle für den Modul-Rahmen des Kerns: render(el) zeichnet in ein gegebenes Element, oeffne(sym) springt aufs Thesenblatt. */
  wurzel.TW_THESEN = Object.assign({}, api, { laden, oeffne, einhaengen,
    render(el) { if (el && el !== Z.el) { Z.el = el; el.addEventListener("click", klick); el.addEventListener("keydown", klick); } zeichnen(el); return laden(); } });
  wurzel.TW_MODULE = wurzel.TW_MODULE || {};
  wurzel.TW_MODULE.thesen = wurzel.TW_THESEN;
  /* Kachel in der Kommandozentrale des Kerns; die Ansicht «thesen» zeichnet das Modul selbst (ansicht in thesen.registry.json) */
  if (wurzel.TWM) wurzel.TWM.modul("thesen", { kachel() { return { wert: "", text: teaser(Z.M) }; } });
  const start = () => { if (!(wurzel.TW && wurzel.TW.module && wurzel.TW.module.rahmen)) einhaengen(); };   // ein Rahmen ruft render() selbst
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
