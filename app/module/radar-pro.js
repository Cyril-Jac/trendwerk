/* Trendwerk – Modul «radar-pro»: Trend-Landkarte, Rangliste mit Filter, Kandidatenkarten, Depot-Plätze.
   Liest radar_pro.json zur Laufzeit aus Supabase (Tabelle tw_dateien, nur mit Login); diese Datei enthält keine Daten.
   Schnittstelle: window.TWModule["radar-pro"] = { id, titel, laden(), html(daten, zustand), einhaengen(element) }.
   Ein Element mit data-modul="radar-pro" wird nach dem Login von selbst gefüllt. */
(function (wurzel) {
  "use strict";
  const DATEI = "radar_pro.json", ABLAGE = "tw-radar-pro";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zahl = (x) => (typeof x === "number" && isFinite(x) ? x : null);
  const pct = (x, n = 1) => (zahl(x) === null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(n) + " %");
  const chf = (x) => (zahl(x) === null ? "–" : "CHF " + Math.round(x).toLocaleString("de-CH").replace(/[’,]/g, "'"));
  const kurs = (x, cur) => (zahl(x) === null ? "–" : x.toLocaleString("de-CH", { maximumFractionDigits: 2 }).replace(/’/g, "'") + (cur ? " " + esc(cur) : ""));
  const datum = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? `${m[3]}.${m[2]}.${m[1]}` : esc(s || "–"); };
  const farbe = (x) => (zahl(x) === null ? "" : x > 0 ? " plus" : x < 0 ? " minus" : "");
  const REIFE = ["früh", "Aufbau", "reif", "überhitzt", "abkühlend"];
  const REIFE_PILL = { "früh": "gut", "Aufbau": "gut", "reif": "warn", "überhitzt": "warn", "abkühlend": "krit" };
  const PLATZ = { frei: ["gut", "freier Platz"], tausch: ["warn", "Tausch"], warteliste: ["neutral", "Warteliste"] };
  const sicherUrl = (u) => (/^https:\/\//i.test(String(u || "")) ? esc(u) : "");
  const quelle = (q) => { const u = sicherUrl(q.url); return u ? `<a href="${u}" target="_blank" rel="noopener noreferrer">${esc(q.quelle || q.titel || "Quelle")}</a>` : esc(q.quelle || q.titel || ""); };

  /* ---------- Depot-Plätze ---------- */
  function plaetze(d) {
    const p = d.depot_plaetze || {}, bel = p.belegung || [], weg = new Map((p.tausch || []).map((t) => [t.verdraengt, t]));
    const kasten = bel.map((b) => {
      const t = weg.get(b.sym);
      return `<div class="rp-platz${t ? " rp-tausch" : ""}"><b>${esc(b.name)}</b><span class="klein leise">${esc(b.sym)} · ${zahl(b.anteil) === null ? "–" : Math.round(b.anteil * 100) + " %"} · Erwartung <span class="num${farbe(b.erwartung_pct)}">${pct(b.erwartung_pct)}</span></span>
        <span class="klein">${b.gesperrt ? `<span class="pill neutral">gesperrt bis ${datum(b.frei_ab)}</span>` : `<span class="pill gut">Haltedauer erfüllt</span>`}${t ? ` <span class="pill warn">würde ersetzt durch ${esc(t.neu_name)}</span>` : ""}</span></div>`;
    });
    for (let i = 0; i < (p.frei || 0); i++) kasten.push(`<div class="rp-platz rp-frei"><b>frei</b><span class="klein leise">rund ${chf(p.positionsgroesse_chf)}</span></div>`);
    return `<h2>Depot-Plätze</h2><div class="karte"><div class="kacheln"><div class="kachel"><b>${esc(p.frei ?? "–")} von ${esc(p.plaetze ?? "–")}</b><span class="klein leise">Plätze frei</span></div>
      <div class="kachel"><b>${chf(p.positionsgroesse_chf)}</b><span class="klein leise">je Platz</span></div>
      <div class="kachel"><b>${chf(p.min_position_chf)}</b><span class="klein leise">Mindestgrösse (${esc(p.min_position_quelle || "")})</span></div>
      <div class="kachel"><b>${esc(p.gesperrt ?? 0)}</b><span class="klein leise">Titel in der Mindesthaltedauer</span></div></div>
      <p class="klein leise rp-abstand">${esc(p.text || "")}${p.ueberbelegt ? ` Das Depot hält ${esc(p.ueberbelegt)} Titel mehr, als sich bei diesen Gebühren lohnen.` : ""}${(p.cfd || []).length ? ` CFD-Positionen (${esc(p.cfd.map((c) => c.name).join(", "))}) belegen keinen Platz und werden nicht neu eröffnet.` : ""}</p>
      <div class="rp-plaetze">${kasten.join("") || `<p class="leise">Keine Aktienpositionen.</p>`}</div>
      ${(p.tausch || []).map((t) => `<p class="klein rp-abstand"><b>${esc(t.neu_name)}</b> statt <b>${esc(t.verdraengt_name)}</b>: ${esc(t.text)}</p>`).join("")}</div>`;
  }

  /* ---------- Trend-Landkarte ---------- */
  function trendZeile(t, offen) {
    const st = zahl(t.staerke), r = (t.reife || {}).stufe, i = REIFE.indexOf(r);
    const spur = REIFE.map((n, k) => `<i class="${k === i ? "an " + (REIFE_PILL[n] || "") : ""}" title="${esc(n)}"></i>`).join("");
    const kopf = `<button class="rp-trend" data-rp-trend="${esc(t.id)}" aria-expanded="${offen ? "true" : "false"}">
      <span class="rp-name"><b>${esc(t.name)}</b><span class="klein leise">${esc(t.n_titel)} Titel${(t.im_depot || []).length ? ` · ${t.im_depot.length} im Depot` : ""}${(t.kandidaten || []).length ? ` · ${t.kandidaten.length} Kandidat${t.kandidaten.length > 1 ? "en" : ""}` : ""}</span></span>
      <span class="rp-balken" role="img" aria-label="Stärke ${st === null ? "unbekannt" : st + " von 100"}"><span style="width:${st === null ? 0 : st}%"></span></span><span class="num rp-wert">${st === null ? "–" : st}</span>
      <span class="rp-reife"><span class="rp-spur">${spur}</span><span class="klein">${esc(r || "ohne Daten")}</span></span></button>`;
    if (!offen) return `<div class="rp-trendblock">${kopf}</div>`;
    const kette = (t.kette || []).map((s) => `<li><b>${esc(s.stufe)}</b>: ${esc(s.verdient || "")}</li>`).join("");
    const rollen = (t.titel || []).filter((x) => x.rolle).map((x) => `<li><b>${esc(x.name)}</b> (${esc(x.sym)}): ${esc(x.rolle)}</li>`).join("");
    const belege = (t.belege || []).map((b) => `<li>${esc(b.text)} <span class="klein leise">${quelle(b)}, ${datum(b.datum)}</span></li>`).join("");
    const risiken = (t.aussenrisiken || []).map((x) => `<li>${esc(x.ereignis)}${zahl(x.p_pct) === null ? "" : ` (${esc(x.p_pct)} %)`}</li>`).join("");
    return `<div class="rp-trendblock offen">${kopf}<div class="rp-detail">
      <p class="klein leise">${esc((t.reife || {}).text || "")}${t.kein_kandidat ? ` · Keine Kandidaten: ${esc(t.kein_kandidat)}.` : ""} · Quellen der Zuordnung: ${esc((t.quellen || []).join(", "))}</p>
      ${(t.treiber || []).length ? `<h3>Treiber</h3><p>${t.treiber.map((x) => `<span class="pill neutral">${esc(x)}</span>`).join(" ")}</p>` : ""}
      ${t.warum_jetzt ? `<h3>Warum jetzt</h3><p>${esc(t.warum_jetzt)}</p>` : ""}
      ${kette ? `<h3>Wer in der Kette verdient</h3><ul>${kette}</ul>` : ""}${rollen ? `<h3>Titel und ihre Rolle</h3><ul>${rollen}</ul>` : ""}
      <h3>Belege</h3>${belege ? `<ul>${belege}</ul>` : `<p class="leise">Noch keine Belege mit Quelle und Datum. Die Recherche steht aus.</p>`}
      ${risiken ? `<h3>Aussenrisiken des Trends</h3><ul>${risiken}</ul>` : ""}${t.schluesselfrage ? `<p class="klein"><b>Schlüsselfrage:</b> ${esc(t.schluesselfrage)}</p>` : ""}
      <p><button class="knopf zweit" data-rp-filter="${esc(t.id)}">Rangliste dieses Trends</button></p></div></div>`;
  }
  function landkarte(d, z) {
    const ts = d.trends || [];
    return `<h2>Trend-Landkarte</h2><div class="karte rp-karte"><div class="rp-legende klein leise"><span>Trend</span><span>Stärke 0 bis 100</span><span>Reife: ${REIFE.join(" · ")}</span></div>
      ${ts.map((t) => trendZeile(t, !!z.offen[t.id])).join("") || `<p class="leise">Noch keine Trends gerechnet.</p>`}</div>`;
  }

  /* ---------- Rangliste ---------- */
  function gefiltert(d, z) {
    const s = z.suche.trim().toLowerCase();
    return (d.rangliste || []).filter((r) => (!z.trend || r.trend_id === z.trend) && (!z.nur || r.waehlbar) && (!z.ohneDepot || !r.im_depot)
      && (!s || (r.name + " " + r.sym + " " + r.trend).toLowerCase().includes(s)));
  }
  function rangliste(d, z) {
    const zeilen = gefiltert(d, z), alle = (d.rangliste || []).length;
    const wahl = `<option value="">Alle Trends</option>` + (d.trends || []).filter((t) => t.n_titel).map((t) => `<option value="${esc(t.id)}"${t.id === z.trend ? " selected" : ""}>${esc(t.name)} (${esc(t.n_titel)})</option>`).join("");
    const liste = zeilen.map((r) => `<div class="zeile rp-rang"><div><span class="num leise">${esc(r.rang_im_trend)}.</span> <b>${esc(r.name)}</b> <span class="klein leise">${esc(r.sym)}</span>
        ${r.im_depot ? `<span class="pill neutral">im Depot</span>` : r.waehlbar ? `<span class="pill gut">wählbar</span>` : ""}${r.trichter ? ` <span class="pill neutral">Trichter: ${esc(r.trichter)}</span>` : ""}</div>
      <div class="num rp-netto${farbe(r.netto_pct)}" title="Mehrertrag über 6 Monate nach Kosten">${zahl(r.netto_pct) === null ? "–" : pct(r.netto_pct).replace(" %", "")}</div>
      <div class="meta"><span>${esc(r.trend)}</span><span>Erwartung ${pct(r.erwartung_pct)}</span><span>Kosten ${zahl(r.kosten_pct) === null ? "–" : r.kosten_pct.toFixed(2) + " %"}</span>${zahl(r.punkte) === null ? "" : `<span>Note ${esc(r.punkte)}</span>`}
        ${(r.ausschluss || []).map((a) => `<span class="rp-grund">${esc(a)}</span>`).join("")}</div></div>`).join("");
    return `<h2>Rangliste</h2><div class="karte"><div class="rp-filter"><label class="klein">Trend <select data-rp="trend">${wahl}</select></label>
      <label class="klein"><input type="checkbox" data-rp="nur"${z.nur ? " checked" : ""}> nur wählbare</label>
      <label class="klein"><input type="checkbox" data-rp="ohneDepot"${z.ohneDepot ? " checked" : ""}> ohne Depot</label>
      <input type="search" data-rp="suche" placeholder="Titel suchen" value="${esc(z.suche)}" aria-label="Titel suchen"></div>
      <p class="klein leise">${zeilen.length} von ${alle} Titeln · Zahl rechts: Mehrertrag über 6 Monate nach Kosten, in Punkten.</p>
      <div class="rp-liste">${liste || `<p class="leise">Kein Titel passt zu diesem Filter.</p>`}</div></div>`;
  }

  /* ---------- Kandidatenkarten ---------- */
  function karte(k) {
    const e = k.erwartung, pl = PLATZ[(k.platz || {}).art] || PLATZ.warteliste, u = k.ueberschneidung || {};
    const sz = e ? ["schlecht", "mittel", "gut"].map((n) => { const s = e.szenarien[n]; return `<div class="rp-sz rp-${n}"><span class="klein leise">${n} · ${esc(s.p)} %</span><b class="num${farbe(s.rendite_pct)}">${pct(s.rendite_pct, 0)}</b><span class="klein num">${kurs(s.kurs, k.cur)}</span></div>`; }).join("") : "";
    const ris = (k.aussenrisiken || []).map((r) => `<div class="zeile"><div>${esc(r.ereignis)}</div><div class="num">${zahl(r.p_pct) === null ? "–" : r.p_pct + " %"}</div>
      <div class="meta"><span>Wirkung ${pct(r.wirkung_pct, 0)}</span><span>${esc(r.quelle || "")}</span>${r.markt && r.markt.frage ? `<span>«${esc(r.markt.frage)}» bis ${datum(r.markt.ende)}</span>` : ""}<span>${esc(r.herkunft || "")}</span></div></div>`).join("");
    return `<article class="karte rp-kand" id="rp-k-${esc(k.sym)}"><header><div><h3>${esc(k.rang)}. ${esc(k.name)}</h3><span class="klein leise">${esc(k.sym)} · ${esc(k.trend)} · ${kurs(k.kurs, k.cur)}</span></div>
      <span class="pill ${pl[0]}">${pl[1]}</span></header>
      <div class="kacheln"><div class="kachel"><b class="${farbe(k.erwartung_pct).trim()}">${pct(k.erwartung_pct)}</b><span class="klein leise">eigene Erwartung, 6 Monate</span></div>
        <div class="kachel"><b class="${farbe(k.netto_pct).trim()}">${pct(k.netto_pct).replace(" %", "")}</b><span class="klein leise">Punkte Mehrertrag nach Kosten</span></div>
        <div class="kachel"><b>${zahl(k.kosten_pct) === null ? "–" : k.kosten_pct.toFixed(2) + " %"}</b><span class="klein leise">Kauf und Verkauf (${chf(k.kosten_chf)})</span></div></div>
      <ul class="rp-begr">${(k.begruendung || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      ${sz ? `<h3>Erwartung in drei Szenarien</h3><div class="rp-szenarien">${sz}</div><p class="klein leise">${esc(e.herleitung || "")}. Eigene Schätzung des Systems, keine Kursziele von Analysten.</p>` : `<p class="leise">Szenarien nicht rechenbar.</p>`}
      <h3>Aussenrisiken</h3>${ris ? `<div class="rp-risiken">${ris}</div>` : `<p class="leise">Noch keine Aussenrisiken verknüpft. Die Recherche steht aus.</p>`}
      <h3>Überschneidung mit dem Depot</h3><p><span class="pill ${u.stufe === "hoch" ? "krit" : u.stufe === "mittel" ? "warn" : "gut"}">${esc(u.stufe || "–")}</span> ${esc(u.text || "")}</p>
      ${k.recherche && k.recherche.kurz ? `<h3>Recherche${k.recherche.stand ? " vom " + datum(k.recherche.stand) : ""}</h3><p>${esc(k.recherche.kurz)}</p>${(k.recherche.quellen || []).length ? `<p class="klein leise">${k.recherche.quellen.map(quelle).join(" · ")}</p>` : ""}` : k.steckbrief_stand ? `<p class="klein leise">Steckbrief vom ${datum(k.steckbrief_stand)}.</p>` : `<p class="klein leise">Noch kein Steckbrief: Die gründliche Recherche zu diesem Titel steht aus.</p>`}</article>`;
  }
  function kandidaten(d) {
    const ks = d.kandidaten || [], ab = d.abgelehnt || [];
    return `<h2>Kandidaten</h2>${ks.length ? `<div class="stapel">${ks.map(karte).join("")}</div>` : `<div class="karte"><p class="leise">Kein Titel besteht im Moment Trend, Gebührenbedingung und Platzregel. Das ist ein Ergebnis, kein Fehler.</p></div>`}
      ${ab.length ? `<p class="klein leise rp-abstand">Knapp nicht dabei: ${ab.map((a) => `${esc(a.sym)} (${esc(a.grund)})`).join("; ")}.</p>` : ""}`;
  }

  function html(d, z) {
    z = Object.assign({ trend: "", nur: false, ohneDepot: false, suche: "", offen: {} }, z || {});
    if (!d || !d.trends) return `<div class="karte"><p>Radar Pro hat noch nicht gerechnet. Der erste Lauf des Workflows «radar-pro» füllt diese Ansicht.</p></div>`;
    const offen = d.recherche_offen || [];
    return `<section class="rp"><p class="klein leise">Stand ${datum(d.tag)} · ${esc(d.kurz || "")}${(d.quellen || {}).trichter_fehlt ? " · Trichter-Datei fehlt im Gedächtnis: Rangliste nur aus Radar und Entdecker." : ""}</p>
      ${plaetze(d)}${kandidaten(d)}${landkarte(d, z)}${rangliste(d, z)}
      ${offen.length ? `<h2>Offene Recherche</h2><div class="karte"><ul class="rp-begr">${offen.map((o) => `<li><b>${esc(o.name || o.trend)}</b>: ${esc(o.grund)}</li>`).join("")}</ul></div>` : ""}
      <details class="karte rp-methodik"><summary>So rechnet Radar Pro</summary><ul class="rp-begr">${(d.methodik || []).map((m) => `<li>${esc(m)}</li>`).join("")}</ul></details></section>`;
  }

  /* ---------- Laden und Einhängen (nur im Browser) ---------- */
  async function laden() {
    const TW = wurzel.TW;
    if (!TW) throw new Error("Trendwerk-Basis fehlt");
    await TW.bereit;
    if (TW.TEST) { const r = await fetch("../testdaten/" + DATEI); return r.ok ? r.json() : null; }
    try {
      const { data, error } = await TW.sb.from("tw_dateien").select("roh,inhalt,aktualisiert").eq("name", DATEI).maybeSingle();
      if (error) throw error;
      const d = data ? (data.roh != null ? JSON.parse(data.roh) : data.inhalt) : null;
      if (d) TW.ablage.set(ABLAGE, d);
      return d;
    } catch (e) {
      const alt = TW.ablage.get(ABLAGE);
      if (alt) return Object.assign(alt, { offline: true });
      throw e;
    }
  }
  async function einhaengen(el) {
    const z = { trend: "", nur: false, ohneDepot: false, suche: "", offen: {} };
    let d = null;
    const malen = (fokus) => {
      el.innerHTML = html(d, z);
      if (fokus) { const f = el.querySelector('[data-rp="suche"]'); if (f) { f.focus(); f.setSelectionRange(z.suche.length, z.suche.length); } }
    };
    el.innerHTML = `<div class="karte"><p class="leise">Radar Pro lädt …</p></div>`;
    try { d = await laden(); } catch (e) { el.innerHTML = `<div class="karte"><p>Radar Pro ist gerade nicht erreichbar. Prüf die Verbindung und lade neu.</p></div>`; return; }
    malen();
    if (el.dataset.rpGebunden) return;
    el.dataset.rpGebunden = "1";
    el.addEventListener("click", (e) => {
      const t = e.target.closest("[data-rp-trend]"), f = e.target.closest("[data-rp-filter]");
      if (t) { z.offen[t.dataset.rpTrend] = !z.offen[t.dataset.rpTrend]; malen(); }
      if (f) { z.trend = f.dataset.rpFilter; malen(); const r = el.querySelector(".rp-filter"); if (r && r.scrollIntoView) r.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
    el.addEventListener("change", (e) => {
      const k = e.target.dataset && e.target.dataset.rp;
      if (k === "trend") { z.trend = e.target.value; malen(); }
      if (k === "nur" || k === "ohneDepot") { z[k] = e.target.checked; malen(); }
    });
    el.addEventListener("input", (e) => { if (e.target.dataset && e.target.dataset.rp === "suche") { z.suche = e.target.value; malen(true); } });
  }

  const modul = { id: "radar-pro", titel: "Radar Pro", datei: DATEI, laden, html, einhaengen, gefiltert };
  if (typeof module !== "undefined" && module.exports) module.exports = modul;
  if (wurzel && wurzel.document) {
    wurzel.TWModule = wurzel.TWModule || {};
    wurzel.TWModule["radar-pro"] = modul;
    const start = () => { const el = wurzel.document.querySelector('[data-modul="radar-pro"]'); if (el) einhaengen(el); };
    if (wurzel.document.readyState === "loading") wurzel.document.addEventListener("DOMContentLoaded", start); else start();
    wurzel.document.dispatchEvent(new CustomEvent("tw-modul", { detail: { id: "radar-pro" } }));
    /* Anmeldung beim Modul-Rahmen des Kerns: eigener Reiter «Radar» (siehe radar-pro.registry.json) */
    if (wurzel.TWM) wurzel.TWM.modul("radar-pro", {
      async render(el) {
        if (!el.querySelector(".rp-ziel")) {
          el.innerHTML = `<h2>Radar</h2><div class="twm-kopflinks"><button class="chip" data-geh="radar">Kursfilter und Themen ›</button>
            <button class="chip" data-geh="trichter">Trichter ›</button><button class="chip" data-geh="thesen">Thesen ›</button><button class="chip" data-geh="entdecker">Entdecker ›</button></div>
            <div class="rp-ziel"></div>`;
        }
        await einhaengen(el.querySelector(".rp-ziel"));
      },
      kachel(k) {
        const d = k.dateien[DATEI];
        if (!d || !d.trends) return { wert: "", text: "Noch kein Lauf" };
        const n = (d.kandidaten || []).length;
        return { wert: n ? `${n} ${n === 1 ? "Kandidat" : "Kandidaten"}` : "kein Kandidat", text: d.kurz || "Trend-Landkarte und Rangliste", ton: n ? "gut" : "" };
      },
    });
  }
})(typeof window !== "undefined" ? window : null);
