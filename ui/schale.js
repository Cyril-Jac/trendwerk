/* Trendwerk Schale 2.0 – macht die Ansichten handytauglich, ohne die Render-Funktionen anzufassen.
   Läuft nach index.html und rahmen.js. Beobachtet die Ansichten und ergänzt nach jedem Rendern:
   - Reiter in langen Ansichten (Abschnitte ab drei Überschriften), Wischen wechselt den Reiter
   - Klappkarten für lange Titel-Karten, gekürzte Erklärtexte mit Tippen zum Aufklappen
   - Symbole im Menü «Mehr», Datenstand als kurze Marke in der Kopfleiste
   Alles ist idempotent: rendert eine Ansicht neu, wird sie wieder angepasst. */
(function () {
  "use strict";
  const VERSION = "2.0.0";

  /* Kurze Namen für Reiter. Unbekannte Überschriften werden automatisch gekürzt. */
  const KURZ = {
    "Was ist zu tun": "Zu tun", "Heute wichtig": "Wichtig", "Wer hat bewegt": "Bewegung", "Abendbrief des Schwarms": "Abendbrief",
    "Nächste Termine": "Termine", "Idee der Woche": "Idee", "Claudes Urteil": "Urteil", "Würde ich sie heute kaufen?": "Positionen",
    "Depot-Wächter": "Wächter", "Depot-Plätze": "Plätze", "Trend-Landkarte": "Landkarte", "Offene Recherche": "Recherche",
    "Wer trägt das Risiko": "Risikoträger", "Was läuft zusammen": "Gleichlauf", "Stimmen die Wahrscheinlichkeiten?": "Eichung",
    "Rückrechnung des Radar-Signals": "Rückrechnung", "Dein Kaufgrund gegen Claudes Urteil": "Kaufgrund",
    "Deine Entscheide gegen die Signale": "Entscheide", "Offene Positionen": "Offen", "Abgeschlossene Trades": "Abgeschlossen",
    "Wie frisch sind die Daten": "Frische", "Warteschlange des Schwarms": "Warteschlange", "Szenarien des Schwarms in Franken": "Szenarien",
    "Schlüsselfragen aus Prognosemärkten": "Schlüsselfragen", "Deine Schätzungen gegen den Markt": "Schätzungen",
    "Warum diese Einschätzung": "Warum", "Szenarien für 6 Monate": "Szenarien", "Woran die These bricht": "Bruchstelle",
    "Schlüsselfragen in der Rechnung": "Schlüsselfragen", "Steckbrief des Schwarms": "Steckbrief",
  };
  const FUELL = new Set(["der", "die", "das", "des", "dem", "den", "dein", "deine", "deiner", "wie", "was", "wer", "sind", "ist", "gegen", "und", "von", "vom", "im", "in", "am", "zu", "zum", "mit", "ein", "eine", "aus", "für", "diese", "dieser", "dieses"]);
  /* Einstellungen je Ansicht. titel:false = die erste Überschrift ist schon ein Abschnitt. */
  const KONF = {
    heute: { titel: false, zahl: { "Was ist zu tun": ".agent", "Heute wichtig": ".wk" } },
    depot: { titel: false },
    "m-radar-pro": { titel: false, behaelter: "section.rp" },
    mehr: { aus: true }, analyst: { aus: true },
  };
  /* Lange Karten: so viele Kinder bleiben sichtbar, der Rest klappt auf */
  const KLAPP = [
    { sel: "#v-signale .karte.pos", zeigen: 4, min: 6 },
    { sel: "#v-depot .stapel > .karte.pos", zeigen: 3, min: 5 },
    { sel: "#v-m-radar-pro article.rp-kand", zeigen: 2, min: 5 },
    { sel: "#v-radar .stapel > .karte", zeigen: 1, min: 3, knopf: (n) => `${n} Titel zeigen` },
  ];
  /* Symbol je Ziel im Menü */
  const SYMBOL = {
    thesen: "these", vorlage: "vorlage", beweis: "ziel", radar: "radar", "radar-pro": "radar", trichter: "trichter", muster: "muster",
    sitzung: "sitzung", risiko: "schild", journal: "buch", auftraege: "senden", schwarm: "schwarm", betrieb: "zahnrad",
    zentrale: "glocke", inbox: "inbox", labor: "labor", entdecker: "kompass", termine: "kalender", simulator: "regler",
    netz: "netz", idee: "funke", titel: "zeitung", "kern-news": "zeitung", "kern-maerkte": "kurve", depot: "depot", signale: "signale",
  };
  /* Reine Logik: welches Kind einer Ansicht gehört zu welchem Abschnitt?
     k = [{ zurueck, titel, kopf }] je Kind; Ergebnis null (zu wenig Abschnitte) oder { koepfe: [Index], seg: [Abschnitt je Kind, -1 = Vorspann] } */
  function einteilen(k, mitTitel) {
    let i = 0;
    if (mitTitel) { while (i < k.length && k[i].zurueck) i++; if (k[i] && k[i].titel) i++; }
    const koepfe = [];
    for (let j = i; j < k.length; j++) if (k[j].kopf) koepfe.push(j);
    if (koepfe.length < 3) return null;
    const seg = []; let s = -1, n = 0;
    for (let j = 0; j < k.length; j++) { if (n < koepfe.length && koepfe[n] === j) { s = n; n++; } seg.push(s); }
    return { koepfe, seg };
  }
  function kurzName(t) {
    if (KURZ[t]) return KURZ[t];
    let k = t.split(/[:(]/)[0].trim().replace(/[?!.]$/, "");
    if (k.length <= 18) return k;
    const w = k.split(" ").filter((x) => !FUELL.has(x.toLowerCase()) && !/^\d/.test(x));
    k = w[0] || k.slice(0, 16);
    if (w[1] && (k + " " + w[1]).length <= 18) k += " " + w[1];
    return k.charAt(0).toUpperCase() + k.slice(1);
  }
  const LOGIK = { VERSION, KURZ, KONF, KLAPP, SYMBOL, einteilen, kurzName };
  if (typeof document === "undefined") { if (typeof module !== "undefined") module.exports = LOGIK; return; }

  const doc = document;
  const AKTIV = {};          // Ansicht -> zuletzt gewählter Reiter (Überschrift)
  const OFFEN = new Set();   // offene Klappkarten über alle Neuzeichnungen
  const ruhig = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : "");
  const svg = (name, cls) => `<svg class="ico${cls ? " " + cls : ""}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  /* ---------- Reiter ---------- */
  function kopfVon(el) {
    if (el.tagName === "H2") return el;
    if (el.classList.contains("thema-kopf")) return el.querySelector(":scope > h2");
    return null;
  }
  function stickyHoehe() { const o = doc.getElementById("tw-oben"); return o ? o.offsetHeight : 0; }

  function segmentieren(view) {
    const id = view.id.slice(2), k = KONF[id] || {};
    if (k.aus) return;
    const box = k.behaelter ? view.querySelector(k.behaelter) : view;
    if (!box) return;
    const kinder = [...box.children];
    const leiste = kinder.find((c) => c.classList.contains("sg-leiste"));
    if (leiste) {
      const neu = kinder.some((c) => !c.hasAttribute("data-sg") && !c.classList.contains("sg-leiste") && !c.classList.contains("sg-anker"));
      if (!neu) return;
      box.querySelectorAll(":scope > .sg-leiste, :scope > .sg-anker").forEach((c) => c.remove());
    }
    const liste = [...box.children];
    const besch = liste.map((c) => ({ zurueck: c.matches(".zurueck"), titel: c.matches("h2, .kopfzeile"), kopf: text(kopfVon(c)) }));
    const e = einteilen(besch, k.titel !== false);
    if (!e) { liste.forEach((c) => { c.removeAttribute("data-sg"); c.classList.remove("sg-weg", "sg-kopf-still", "sg-erstes"); }); box.classList.remove("sg-an"); return; }
    const koepfe = e.koepfe.map((j) => ({ j, t: besch[j].kopf }));

    let erstes = false;
    liste.forEach((c, j) => {
      c.classList.remove("sg-weg", "sg-kopf-still", "sg-erstes", "sg-ein", "sg-links");
      c.dataset.sg = e.seg[j];
      if (e.koepfe.includes(j)) { erstes = true; if (c.tagName === "H2") { c.classList.add("sg-kopf-still"); return; } }
      if (erstes) { c.classList.add("sg-erstes"); erstes = false; }
    });

    const anker = doc.createElement("div"); anker.className = "sg-anker";
    const bar = doc.createElement("div"); bar.className = "sg-leiste"; bar.setAttribute("role", "tablist"); bar.setAttribute("aria-label", "Abschnitte");
    bar.innerHTML = koepfe.map((x, s) => {
      let zahl = "";
      const sel = k.zahl && k.zahl[x.t];
      if (sel) {
        const teile = liste.filter((c) => c.dataset.sg === String(s));
        const z = teile.reduce((m, c) => m + (c.matches(sel) ? 1 : 0) + c.querySelectorAll(sel).length, 0);
        const ton = teile.some((c) => c.querySelector(".pill.krit, .wk.krit")) ? " krit" : teile.some((c) => c.querySelector(".pill.warn, .wk.warn")) ? " warn" : "";
        if (z) zahl = `<span class="sg-zahl${ton}">${z}</span>`;
      }
      return `<button type="button" class="sg-reiter" role="tab" data-sg-nr="${s}" aria-selected="false" title="${x.t.replace(/"/g, "&quot;")}">${kurzName(x.t)}${zahl}</button>`;
    }).join("");
    box.insertBefore(anker, liste[koepfe[0].j]);
    box.insertBefore(bar, liste[koepfe[0].j]);
    box.classList.add("sg-an");
    box._sg = { id, koepfe: koepfe.map((x) => x.t), anker, bar };
    const merk = AKTIV[id], nr = Math.max(0, merk ? box._sg.koepfe.indexOf(merk) : 0);
    zeigeSegment(box, nr, false, false);
    wischen(box);
  }

  function aktuell(box) { const b = box._sg && box._sg.bar.querySelector('[aria-selected="true"]'); return b ? Number(b.dataset.sgNr) : -1; }
  /* merken: Wahl über Neuzeichnungen behalten (nur bei Wahl durch Cyril oder Sprungziel) */
  function zeigeSegment(box, nr, vomNutzer, merken = true) {
    const sg = box._sg; if (!sg) return;
    const alt = aktuell(box);
    nr = Math.max(0, Math.min(nr, sg.koepfe.length - 1));
    if (merken) AKTIV[sg.id] = sg.koepfe[nr];
    [...box.children].forEach((c) => {
      if (!c.hasAttribute("data-sg")) return;
      const s = Number(c.dataset.sg);
      const weg = s >= 0 && s !== nr;
      c.classList.toggle("sg-weg", weg);
      if (vomNutzer && !weg && s === nr && !ruhig()) {
        c.classList.remove("sg-ein", "sg-links"); void c.offsetWidth;
        c.classList.add("sg-ein"); if (alt > nr) c.classList.add("sg-links");
      }
    });
    sg.bar.querySelectorAll(".sg-reiter").forEach((b) => b.setAttribute("aria-selected", String(Number(b.dataset.sgNr) === nr)));
    const b = sg.bar.querySelector(`[data-sg-nr="${nr}"]`);
    if (b) sg.bar.scrollLeft = b.offsetLeft - (sg.bar.clientWidth - b.offsetWidth) / 2;
    if (vomNutzer) {
      const oben = sg.anker.getBoundingClientRect().top - stickyHoehe();
      if (oben < 0) window.scrollTo(0, window.scrollY + oben);
    }
  }

  function wischen(box) {
    if (box._sgWisch) return; box._sgWisch = true;
    let start = null;
    box.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { start = null; return; }
      const t = e.touches[0], el = e.target;
      if (el.closest("input, textarea, select, .sg-leiste, canvas, svg, [data-kein-wisch]")) { start = null; return; }
      for (let n = el; n && n !== box; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) { start = null; return; }
      }
      start = { x: t.clientX, y: t.clientY, z: Date.now() };
    }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (!start || !box._sg) return;
      const t = e.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y, dt = Date.now() - start.z; start = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || dt > 700) return;
      const ziel = aktuell(box) + (dx < 0 ? 1 : -1);
      if (ziel >= 0 && ziel < box._sg.koepfe.length) zeigeSegment(box, ziel, true);
    }, { passive: true });
  }

  /* Ein Element sichtbar machen: richtigen Reiter wählen und Klappkarte öffnen */
  function freilegen(el) {
    for (let n = el; n && n.parentElement; n = n.parentElement) {
      const p = n.parentElement;
      if (p._sg && n.hasAttribute("data-sg")) { const s = Number(n.dataset.sg); if (s >= 0) zeigeSegment(p, s, false); }
    }
    const kk = el.closest(".kk.kk-zu");
    if (kk && (el.closest(".kk-weg") || el === kk)) klappen(kk, true);
  }

  /* ---------- Klappkarten ---------- */
  function schluessel(k) { return (k.closest("section")?.id || "") + "|" + text(k.firstElementChild).slice(0, 60); }
  function klappkarten(view) {
    for (const c of KLAPP) {
      view.querySelectorAll(c.sel).forEach((k) => {
        if (k.classList.contains("kk")) return;
        const kinder = [...k.children];
        if (kinder.length < c.min) return;
        kinder.forEach((x, i) => { if (i >= c.zeigen) x.classList.add("kk-weg"); });
        const b = doc.createElement("button");
        b.type = "button"; b.className = "kk-auf"; b.setAttribute("aria-expanded", "false");
        b.dataset.zu = c.knopf ? c.knopf(kinder.length - 1) : "Details";
        b.innerHTML = `<span>${b.dataset.zu}</span>${svg("pfeil")}`;
        k.appendChild(b);
        k.classList.add("kk", "kk-zu");
        if (OFFEN.has(schluessel(k))) klappen(k, true);
      });
    }
  }
  function klappen(k, auf) {
    const offen = auf ?? k.classList.contains("kk-zu");
    k.classList.toggle("kk-zu", !offen);
    const b = k.querySelector(":scope > .kk-auf");
    if (b) { b.setAttribute("aria-expanded", String(offen)); b.firstElementChild.textContent = offen ? "Weniger" : (b.dataset.zu || "Details"); }
    const s = schluessel(k); if (offen) OFFEN.add(s); else OFFEN.delete(s);
    if (!offen) { const r = k.getBoundingClientRect(); if (r.top < stickyHoehe()) window.scrollTo(0, window.scrollY + r.top - stickyHoehe() - 60); }
  }

  /* ---------- Gekürzte Texte ---------- */
  function kurztexte(view) {
    const boxen = [view, ...view.querySelectorAll(":scope > div > section.rp")];
    for (const box of boxen) {
      box.querySelectorAll(":scope > p.leise, :scope > p.klein.leise").forEach((p) => {
        if (p.dataset.kurz || p.closest(".puls")) return;
        p.dataset.kurz = "1";
        if (text(p).length < 120) return;
        p.classList.add("tw-kurz", "erkl"); bedienbar(p);
      });
    }
    view.querySelectorAll(".agent > span.leise, .puls .fuss").forEach((s) => {
      if (s.dataset.kurz) return; s.dataset.kurz = "1";
      if (text(s).length < 90) return;
      s.classList.add("tw-kurz"); bedienbar(s);
    });
  }
  function bedienbar(el) { el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-expanded", "false"); }
  function kurzUmschalten(el) { const auf = !el.classList.contains("offen"); el.classList.toggle("offen", auf); el.setAttribute("aria-expanded", String(auf)); }

  /* ---------- Lange Chip-Reihen: eine Zeile zum Wischen statt vieler Zeilen ---------- */
  function chipReihen(view) {
    view.querySelectorAll(".chips").forEach((c) => {
      if (c.closest(".puls")) return;
      const k = [...c.querySelectorAll(":scope > .chip, :scope > button")];
      c.classList.toggle("tw-rolle", k.length > 4 && k.every((x) => text(x).length <= 32));
    });
  }

  /* ---------- Menü «Mehr» ---------- */
  function mehrKacheln(view) {
    view.querySelectorAll(".karte.menue[data-geh]").forEach((b) => {
      if (b.querySelector(":scope > .kachel-ico")) return;
      const z = b.dataset.geh.replace(/^m-/, "");
      b.insertAdjacentHTML("afterbegin", svg(SYMBOL[z] || "punkt", "kachel-ico"));
    });
  }

  /* ---------- Datenstand in der Kopfleiste ---------- */
  function standMarke() {
    const st = doc.getElementById("stand"); if (!st) return;
    const t = text(st), m = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}:\d{2}))?/);
    if (!m) { st.removeAttribute("data-kurz"); st.removeAttribute("data-frisch"); return; }
    const h = new Date(), heute = Number(m[1]) === h.getDate() && Number(m[2]) === h.getMonth() + 1 && Number(m[3]) === h.getFullYear();
    st.dataset.frisch = heute ? "ja" : "alt";
    st.dataset.kurz = (heute ? "Heute" : `${m[1]}.${m[2]}.`) + (m[4] ? " " + m[4] : "");
  }

  /* ---------- Ablauf ---------- */
  function anpassen(view) {
    if (!view || !/^v-/.test(view.id)) return;
    try { klappkarten(view); kurztexte(view); chipReihen(view); if (view.id === "v-mehr") mehrKacheln(view); segmentieren(view); }
    catch (e) { console.warn("Schale:", view.id, e); }
  }
  const offen = new Set(); let geplant = false;
  function planen(v) { if (v) offen.add(v); if (geplant) return; geplant = true; requestAnimationFrame(() => { geplant = false; const l = [...offen]; offen.clear(); l.forEach(anpassen); }); }
  const app = doc.querySelector(".app");
  if (app) {
    new MutationObserver((recs) => {
      for (const r of recs) {
        const s = r.target.nodeType === 1 ? (r.target.closest ? r.target.closest(".app > section") : null) : null;
        if (s) planen(s);
        else if (r.target === app) r.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.tagName === "SECTION") planen(n); });
      }
    }).observe(app, { childList: true, subtree: true });
    app.querySelectorAll(":scope > section").forEach(planen);
  }
  const st = doc.getElementById("stand");
  if (st) { new MutationObserver(standMarke).observe(st, { childList: true, characterData: true, subtree: true }); standMarke(); }

  doc.addEventListener("click", (e) => {
    const r = e.target.closest(".sg-reiter");
    if (r) { const box = r.closest(".sg-leiste").parentElement; zeigeSegment(box, Number(r.dataset.sgNr), true); return; }
    const kurz = e.target.closest(".tw-kurz");
    if (kurz && !e.target.closest("a, button, [data-geh], [data-titel]")) { kurzUmschalten(kurz); return; }
    const kb = e.target.closest(".kk-auf");
    if (kb) { klappen(kb.parentElement); return; }
    const kk = e.target.closest(".kk");
    if (kk && kk.classList.contains("kk-zu") && !e.target.closest("a, button, input, select, textarea, summary, label, details, [data-geh], [data-titel], [data-auf], [data-anker], [data-brief], [role=button]")) klappen(kk, true);
  });
  doc.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.classList && e.target.classList.contains("tw-kurz")) { e.preventDefault(); kurzUmschalten(e.target); }
    const r = e.target.closest && e.target.closest(".sg-reiter");
    if (r && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      const box = r.closest(".sg-leiste").parentElement, nr = Number(r.dataset.sgNr) + (e.key === "ArrowRight" ? 1 : -1);
      zeigeSegment(box, nr, true); box._sg.bar.querySelector(`[aria-selected="true"]`)?.focus();
    }
  });

  /* Sprungziele (Anker) liegen vielleicht in einem anderen Reiter oder einer zugeklappten Karte */
  if (typeof window.ankerSpringen === "function") {
    const orig = window.ankerSpringen;
    window.ankerSpringen = function () {
      try {
        const id = typeof ANKER !== "undefined" ? ANKER : "";
        const ziel = id && doc.getElementById(id);
        if (ziel) { anpassen(ziel.closest(".app > section")); freilegen(ziel); }
      } catch (e) { /* Sprung trotzdem ausführen */ }
      return orig.apply(this, arguments);
    };
  }

  /* Fehlt das Modul Radar Pro, führt der Reiter zum eingebauten Radar */
  setTimeout(() => {
    const t = doc.querySelector('nav.unten .tab[data-v="m-radar-pro"]');
    if (t && !doc.getElementById("v-m-radar-pro")) {
      t.dataset.v = "radar";
      try { if (typeof TABS !== "undefined" && !TABS.includes("radar")) TABS.push("radar"); } catch (e) { /* ohne Markierung */ }
    }
  }, 6000);

  window.TWSchale = Object.assign({}, LOGIK, { anpassen, zeigeSegment, freilegen });
})();
