/* Trendwerk – Modul «risiko»: Oberfläche des Risiko- und Portfolio-Labors.
   Zeigt risiko.json (Rechnung: module/risiko, Workflow «risiko», werktags nach US-Börsenschluss).
   Diese Datei enthält keine Daten: risiko.json liest der Modul-Rahmen nach dem Login aus Supabase (tw_dateien).
   Reine Funktionen (html, faecher, heatmap) sind in Node testbar: app/module/tests/risiko.test.js. */
(function (wurzel) {
  "use strict";
  const DATEI = "risiko.json";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zahl = (x) => (typeof x === "number" && isFinite(x) ? x : null);
  const tausend = (x, d = 0) => { const [g, n] = Math.abs(x).toFixed(d).split("."); return (x < 0 ? "−" : "") + g.replace(/\B(?=(\d{3})+(?!\d))/g, "’") + (n ? "." + n : ""); };
  const pct = (x, d = 1, vz = true) => (zahl(x) === null ? "–" : (vz && x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x * 100).toFixed(d) + " %");
  const chf = (x) => (zahl(x) === null ? "–" : "CHF " + tausend(x, 0));
  const faktor = (x, d = 2) => (zahl(x) === null ? "–" : x.toFixed(d) + "×");
  const ton = (x) => (zahl(x) === null ? "" : x > 0 ? "plus" : x < 0 ? "minus" : "");
  const datum = (s) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(s || "")); return m ? (m[3] ? `${m[3]}.${m[2]}.${m[1]}` : `${m[2]}.${m[1]}`) : "–"; };
  const AMPEL = { rot: "krit", gelb: "warn", gruen: "gut", "grün": "gut" };
  const ampelPill = (a, t) => `<span class="pill ${AMPEL[a] || "neutral"}">${esc(t || (a === "rot" ? "rot" : a === "gelb" ? "gelb" : "grün"))}</span>`;
  const ABSCHNITTE = [["ueberblick", "Überblick"], ["monte-carlo", "Monte-Carlo"], ["stress", "Stress"], ["korrelation", "Korrelation"], ["faktoren", "Faktoren"],
    ["hebel", "Hebel-ETF"], ["cfd", "CFD-Ausstieg"], ["groesse", "Positionsgrössen"]];

  function wertNach(p) {
    if (p.einheit === "anteil") return pct(p.wert, 0, false);
    if (p.einheit === "faktor") return faktor(p.wert, 2);
    return zahl(p.wert) === null ? "–" : (Number.isInteger(p.wert) ? String(p.wert) : p.wert.toFixed(1));
  }

  /* ---------- Grafiken (SVG, Farben aus dem Hauptstil) ---------- */
  function faecher(f, breite = 340, hoehe = 170) {
    if (!f || !Array.isArray(f.tag) || f.tag.length < 2) return "";
    const n = f.tag.length, xmax = f.tag[n - 1] || 1, oben = Math.max(1.2, ...f.p95.filter(zahl)), li = 34, re = 8, ob = 8, un = 22;
    const X = (t) => li + (breite - li - re) * t / xmax, Y = (v) => ob + (hoehe - ob - un) * (1 - Math.min(v, oben) / oben);
    const band = (a, b) => f.tag.map((t, i) => `${X(t).toFixed(1)},${Y(f[a][i]).toFixed(1)}`).join(" ") + " " + f.tag.map((t, i) => i).reverse().map((i) => `${X(f.tag[i]).toFixed(1)},${Y(f[b][i]).toFixed(1)}`).join(" ");
    const linie = f.tag.map((t, i) => `${X(t).toFixed(1)},${Y(f.p50[i]).toFixed(1)}`).join(" ");
    const jahre = Math.round(xmax / 252), ticks = [];
    for (let j = 0; j <= jahre; j++) ticks.push(`<text x="${X(j * 252).toFixed(1)}" y="${hoehe - 6}" font-size="10" text-anchor="middle" fill="var(--leise)">${j === 0 ? "heute" : j + " J."}</text>`);
    const yt = [0, 0.5, 1, 1.5, 2, 3, 4].filter((v) => v <= oben).map((v) => `<text x="${li - 4}" y="${(Y(v) + 3).toFixed(1)}" font-size="10" text-anchor="end" fill="var(--leise)">${v.toFixed(1)}</text>
      <line x1="${li}" x2="${breite - re}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--linie)" ${v === 1 ? 'stroke-dasharray="4 3"' : ""}/>`).join("");
    return `<svg class="rk-svg" viewBox="0 0 ${breite} ${hoehe}" role="img" aria-label="Fächer der simulierten Depotwerte über ${jahre} Jahre">
      ${yt}${ticks.join("")}
      <polygon points="${band("p95", "p5")}" fill="var(--akzent)" fill-opacity=".12"/>
      <polygon points="${band("p75", "p25")}" fill="var(--akzent)" fill-opacity=".22"/>
      <polyline points="${linie}" fill="none" stroke="var(--akzent)" stroke-width="2"/></svg>`;
  }
  function heatmap(k, zelle = 22) {
    if (!k || !Array.isArray(k.namen) || !Array.isArray(k.matrix) || !k.namen.length) return "";
    const n = k.namen.length, li = 118, ob = 8, b = li + n * zelle + 4, h = ob + n * zelle + 4;
    let s = "";
    k.namen.forEach((nm, i) => {
      s += `<text x="${li - 6}" y="${ob + i * zelle + zelle * 0.66}" font-size="10" text-anchor="end" fill="var(--tinte)">${esc(String(nm).length > 18 ? String(nm).slice(0, 17) + "…" : nm)}</text>`;
      (k.matrix[i] || []).forEach((c, j) => {
        const v = zahl(c);
        const farbe = v === null ? "var(--linie)" : v >= 0 ? "var(--krit)" : "var(--gut)";
        const deck = v === null ? 0.3 : i === j ? 0.08 : Math.min(1, Math.abs(v)) * 0.85;
        s += `<rect x="${li + j * zelle}" y="${ob + i * zelle}" width="${zelle - 2}" height="${zelle - 2}" rx="3" fill="${farbe}" fill-opacity="${deck.toFixed(2)}"><title>${esc(nm)} / ${esc(k.namen[j])}: ${v === null ? "–" : v.toFixed(2)}</title></rect>`;
      });
    });
    return `<div class="rk-breit"><svg class="rk-svg" viewBox="0 0 ${b} ${h}" style="min-width:${Math.min(b, 420)}px" role="img" aria-label="Korrelationen der Positionen">${s}</svg></div>`;
  }
  function balken(werte, grenze) {
    const e = Object.entries(werte || {}).filter(([, v]) => zahl(v) !== null);
    if (!e.length) return "";
    const m = Math.max(grenze || 0, ...e.map(([, v]) => Math.abs(v)));
    return `<div class="rk-balken">${e.map(([k, v]) => `<span class="klein">${esc(k)}</span><span class="rk-spur"><i class="${v < 0 ? "minus" : ""}" style="${v < 0 ? "right:50%" : "left:50%"};width:${(Math.abs(v) / m * 50).toFixed(1)}%"></i></span><b class="num klein">${v.toFixed(2)}</b>`).join("")}</div>`;
  }

  /* ---------- Abschnitte ---------- */
  function ueberblick(d) {
    const dp = d.depot || {}, mc = d.monte_carlo || {}, k = d.konzentration || {};
    const monat = (mc.var || []).find((v) => v.horizont === "1 Monat"), jahr = (mc.drawdown || {})["1 Jahr"] || {}, e1 = mc.endwert_1j || {};
    const kachel = (t, w, s, tn = "") => `<div class="karte kachel"><span class="leise klein">${esc(t)}</span><b class="num ${tn}">${w}</b><span class="klein leise">${s}</span></div>`;
    return `<div class="kacheln">
      ${kachel("Depotwert", chf(dp.wert_chf), `davon bar ${chf(dp.bar_chf)}`)}
      ${kachel("Engagement inkl. Hebel", faktor(dp.brutto, 2), "Hebel-ETF und CFDs voll gezählt")}
      ${monat ? kachel("Schlechter Monat (1 von 20)", chf(monat.var95_chf), `im Mittel der schlimmsten 5 %: ${chf(monat.cvar95_chf)}`, "minus") : ""}
      ${zahl(e1.wk_verlust) !== null ? kachel("Verlust nach 1 Jahr", pct(e1.wk_verlust, 0, false), `Wahrscheinlichkeit; Median ${pct(e1.p50 - 1, 0)}`) : ""}
      ${zahl(jahr.p50) !== null ? kachel("Tiefster Rückgang im Jahr", pct(jahr.p50, 0), `Median; 1 von 10 Jahren ${pct(jahr.p10, 0)}`, "minus") : ""}
      ${zahl((mc.regime || {}).vol_markt_aktuell) !== null ? kachel("Marktlage", esc(mc.regime.aktuell || "–"), `Schwankung ${pct(mc.regime.vol_markt_aktuell, 0, false)}, Stress ab ${pct(mc.regime.vol_schwelle, 0, false)}`) : ""}
    </div>
    ${(k.punkte || []).length ? `<h3 class="rk-h3">Klumpen und Regeln ${ampelPill(k.ampel, k.ampel === "rot" ? "handeln" : k.ampel === "gelb" ? "beobachten" : "in Ordnung")}</h3>
      <div class="karte">${k.punkte.map((p) => `<div class="zeile"><div><b>${esc(p.name)}</b>${p.text ? `<div class="klein leise">${esc(p.text)}</div>` : ""}</div>
        <span><b class="num">${wertNach(p)}</b> ${ampelPill(p.ampel)}</span></div>`).join("")}</div>` : ""}
    ${Object.keys(k.themen || {}).length ? `<p class="klein leise rk-abstand">Themen: ${Object.entries(k.themen).map(([t, a]) => `${esc(t)} ${pct(a, 0, false)}${(k.titel_je_thema || {})[t] > 1 ? ` (${k.titel_je_thema[t]} Titel)` : ""}`).join(" · ")}</p>` : ""}`;
  }
  function monteCarlo(d) {
    const mc = d.monte_carlo || {};
    if (!mc.faecher) return `<div class="notiz">Noch keine Simulation.</div>`;
    const dd = mc.drawdown || {}, hi = mc.historisch || {};
    return `<div class="karte">${faecher(mc.faecher)}<p class="klein leise">Depotwert heute = 1.0. Dunkles Band: die mittlere Hälfte der Pfade, helles Band: 90 % der Pfade, Linie: Median.</p></div>
      <h3 class="rk-h3">So viel kann in kurzer Zeit weg sein</h3>
      <div class="karte rk-breit"><table class="twm-tab"><tr><th>Zeitraum</th><th>1 von 20</th><th>schlimmste 5 %</th><th>1 von 100</th></tr>
        ${(mc.var || []).map((v) => `<tr><td>${esc(v.horizont)}</td><td class="num minus">${chf(v.var95_chf)}<br><span class="klein leise">${pct(v.var95)}</span></td>
          <td class="num minus">${chf(v.cvar95_chf)}</td><td class="num minus">${chf(v.var99_chf)}</td></tr>`).join("")}</table></div>
      ${Object.keys(dd).length ? `<h3 class="rk-h3">Tiefster Rückgang vom Hoch</h3><div class="karte">${Object.entries(dd).map(([h, x]) => `<div class="zeile"><div><b>${esc(h)}</b>
        <div class="klein leise">Median ${pct(x.p50, 0)} · 1 von 10 ${pct(x.p10, 0)} · 1 von 20 ${pct(x.p5, 0)}</div></div>
        <span class="klein num">−20 %: ${pct(x.wk_20, 0, false)}<br>−50 %: ${pct(x.wk_50, 0, false)}</span></div>`).join("")}
        <p class="klein leise">Rechts: Wahrscheinlichkeit, dass es im Zeitraum mindestens so tief hinuntergeht.</p></div>` : ""}
      ${zahl(hi.vol_pa) !== null ? `<h3 class="rk-h3">So hat sich das heutige Depot früher bewegt</h3><div class="karte"><div class="zeile"><div>Schwankung pro Jahr</div><b class="num">${pct(hi.vol_pa, 0, false)}</b></div>
        <div class="zeile"><div>Letzte 60 Tage</div><b class="num">${pct(hi.vol_60t, 0, false)}</b></div><div class="zeile"><div>Schlechtester Tag</div><b class="num minus">${pct(hi.schlechtester_tag)}</b></div>
        ${(hi.episoden || []).slice(0, 3).map((e) => `<div class="zeile"><div>Rückgang ab ${datum(e.von)}<div class="klein leise">Tief ${datum(e.tief)}, ${e.erholt ? "erholt " + datum(e.erholt) : "noch nicht erholt"}</div></div><b class="num minus">${pct(e.tiefe, 0)}</b></div>`).join("")}</div>` : ""}
      ${mc.methode ? `<details class="karte rk-abstand"><summary>So rechnet die Simulation</summary><p class="klein">${esc(mc.methode)}</p></details>` : ""}`;
  }
  function stress(d) {
    const s = d.stress || [];
    if (!s.length) return `<div class="notiz">Keine Szenarien gerechnet.</div>`;
    return `<div class="stapel">${s.map((x) => `<details class="karte"><summary class="rk-sum"><span><b>${esc(x.name)}</b> <span class="pill neutral">${esc(x.typ)}</span>
        <span class="klein leise rk-block">${esc(x.zeitraum || "")}${zahl(x.markt) !== null ? ` · Markt ${pct(x.markt, 0)}` : ""}</span></span>
        <span class="num ${ton(x.summe_chf)}"><b>${chf(x.summe_chf)}</b><span class="klein rk-block">${pct(x.summe_anteil, 0)}</span></span></summary>
        <p class="klein leise">${esc(x.annahme || "")}</p>
        ${(x.positionen || []).map((p) => `<div class="zeile"><div>${esc(p.name)}<div class="klein leise">${esc(p.art)} · lokal ${pct(p.lokal, 0)} · Währung ${pct(p.fx, 0)}${p.quelle ? " · " + esc(p.quelle) : ""}</div></div><b class="num ${ton(p.chf)}">${chf(p.chf)}</b></div>`).join("")}</details>`).join("")}</div>`;
  }
  function korrelation(d) {
    const k = d.korrelation || {};
    return `<div class="karte">${heatmap(k)}<p class="klein leise">Rot: bewegen sich gleich, grün: gegenläufig. Je kräftiger, desto stärker. Mittel über alle Paare ${zahl(k.korrelation_mittel) === null ? "–" : k.korrelation_mittel.toFixed(2)}.</p></div>
      ${(k.gruppen || []).filter((g) => (g.titel || []).length > 1).map((g) => `<div class="notiz rk-abstand"><b>Gleichlauf-Gruppe ${esc(g.nr)}</b>: ${esc(g.titel.join(", "))}. Zusammen ${pct(g.anteil, 0, false)} des Depots, Korrelation im Mittel ${zahl(g.korrelation_mittel) === null ? "–" : g.korrelation_mittel.toFixed(2)}. Fällt einer, fallen meist alle.</div>`).join("")}`;
  }
  function faktoren(d) {
    const f = d.faktoren || {}, w = d.waehrungen || {};
    return `<div class="karte"><p class="klein leise">Wie stark das Depot auf die Treiber reagiert (1.0 beim Markt = wie der Weltindex).</p>${balken(f.depot, 1)}</div>
      ${Object.keys(f.sektor_zuordnung || {}).length ? `<h3 class="rk-h3">Sektoren</h3><div class="karte">${Object.entries(f.sektor_zuordnung).sort((a, b) => b[1] - a[1]).map(([s, a]) => `<div class="zeile"><div>${esc(s)}</div><b class="num">${pct(a, 0, false)}</b></div>`).join("")}</div>` : ""}
      ${Object.keys(w).length ? `<h3 class="rk-h3">Fremdwährungen</h3><div class="karte">${Object.entries(w).map(([c, a]) => `<div class="zeile"><div>${esc(c)}</div><b class="num">${pct(a, 0, false)}</b></div>`).join("")}
        <p class="klein leise">Anteil am Depotwert inklusive Hebel. Über 100 % heisst: mehr Fremdwährung im Feuer, als das Depot wert ist.</p></div>` : ""}`;
  }
  function hebel(d) {
    const h = d.hebel || {};
    if (!h.kennzahlen) return `<div class="notiz">Kein Hebel-ETF im Depot oder noch nicht gerechnet.</div>`;
    const g = h.kennzahlen.gesamt || {}, l = h.kennzahlen.letzte_3_jahre || {}, hi = h.historie || {};
    const zeile = (t, a, b) => `<tr><td>${t}</td><td class="num">${a}</td><td class="num">${b}</td></tr>`;
    const sz = (h.szenarien || [])[0];
    return `${h.produkt ? `<p class="klein leise">${esc(h.produkt)}${zahl(h.anteil) !== null ? `, ${pct(h.anteil, 0, false)} des Depots` : ""}.</p>` : ""}<div class="karte rk-breit"><table class="twm-tab"><tr><th>${esc(faktor(h.faktor, 0))} auf den Index</th><th>seit ${esc(String(hi.von || "").slice(0, 4))}</th><th>letzte 3 Jahre</th></tr>
      ${zeile("Wachstum ohne Hebel pro Jahr", pct(g.wachstum_1x_pa), pct(l.wachstum_1x_pa))}${zeile("Wachstum mit Hebel pro Jahr", pct(g.wachstum_hebel_pa), pct(l.wachstum_hebel_pa))}
      ${zeile("Verlust durch Schwankung (Decay)", pct(-g.decay_pa), pct(-l.decay_pa))}${zeile("Kosten pro Jahr", pct(-g.kosten_pa), pct(-l.kosten_pa))}
      ${zeile("Schwankung, ab der Hebel schadet", pct(g.vol_grenze, 0, false), pct(l.vol_grenze, 0, false))}</table></div>
      <p class="klein leise rk-abstand">Tiefster Rückgang seit ${esc(String(hi.von || "").slice(0, 4))}: ohne Hebel ${pct(hi.max_drawdown_1x, 0)}, mit Hebel ${pct(hi.max_drawdown_hebel, 0)}.</p>
      ${sz ? `<div class="notiz">${esc(sz.name)}: Bei einem Sparplan liegt der gehebelte Topf in ${pct(sz.wk_hebel_schlechter_spar, 0, false)} der Fälle hinter dem ungehebelten,
        und in ${pct(sz.wk_spar_hebel_unter_einzahlung, 0, false)} der Fälle unter dem eingezahlten Geld. Tiefster Rückgang im Median ${pct((sz.max_drawdown_hebel || {}).p50, 0)}.</div>` : ""}
      ${h.annahmen ? `<details class="karte rk-abstand"><summary>Annahmen</summary><ul class="klein">${[].concat(h.annahmen).map((a) => `<li>${esc(a)}</li>`).join("")}</ul></details>` : ""}`;
  }
  function cfd(d) {
    const c = d.cfd || {};
    if (!(c.plaene || []).length) return `<div class="notiz">Keine CFDs mehr offen.</div>`;
    const reihe = c.reihenfolge || [], plaene = c.plaene.slice().sort((a, b) => reihe.indexOf(a.sym) - reihe.indexOf(b.sym));
    const s = c.summe || {};
    return `${c.regel ? `<div class="notiz">${esc(c.regel)}</div>` : ""}
      <div class="kacheln rk-abstand"><div class="karte kachel"><span class="leise klein">Gewinn/Verlust zusammen</span><b class="num ${ton(s.gv_chf)}">${chf(s.gv_chf)}</b></div>
        <div class="karte kachel"><span class="leise klein">Finanzierung pro Woche</span><b class="num">${chf(s.finanzierung_woche_chf)}</b><span class="klein leise">bisher ${chf(s.finanzierung_bisher_chf)}</span></div>
        ${c.frist ? `<div class="karte kachel"><span class="leise klein">Spätestens schliessen</span><b class="num">${datum(c.frist)}</b><span class="klein leise">bis dahin ${chf(s.finanzierung_bis_frist_chf)} Zins</span></div>` : ""}</div>
      <div class="stapel rk-abstand">${plaene.map((p, i) => `<details class="karte"${i === 0 ? " open" : ""}><summary class="rk-sum"><span><b>${i + 1}. ${esc(p.name)}</b> ${ampelPill(p.ampel, p.ampel === "gruen" || p.ampel === "grün" ? "jetzt schliessen" : p.ampel === "rot" ? "sofort schliessen" : "bereit halten")}
          <span class="klein leise rk-block">${esc(p.urteil || "")}</span></span><span class="num ${ton(p.gv_netto_chf)}"><b>${chf(p.gv_netto_chf)}</b><span class="klein rk-block">netto</span></span></summary>
        <div class="zeile"><div>Kurs / Einstand inkl. Zins</div><b class="num">${tausend(p.kurs, 2)} / ${tausend((p.niveaus || {}).einstand_netto || p.einstand, 2)} ${esc(p.waehrung)}</b></div>
        <div class="zeile"><div>Stopp-Niveau</div><b class="num">${tausend((p.niveaus || {}).stopp, 2)} (${pct((p.abstand || {}).stopp, 0)})</b></div>
        <div class="zeile"><div>Zins pro Woche</div><b class="num">${chf(p.finanzierung_woche_chf)}</b></div>
        ${(p.ausloeser || []).length ? `<h3 class="rk-h3">Auslöser</h3><ul class="checks">${p.ausloeser.map((a) => `<li class="${a.erfuellt ? "" : "nein"}">${esc(a.name)}<span class="klein leise"> · ${esc(a.text)}</span></li>`).join("")}</ul>` : ""}
        ${p.signal && (p.signal.bedingungen || []).length ? `<h3 class="rk-h3">Fenster zum Schliessen: ${esc(p.signal.punkte)} von ${esc(p.signal.von)}</h3><ul class="checks">${p.signal.bedingungen.map((b) => `<li class="${b.erfuellt ? "" : "nein"}">${esc(b.name)}<span class="klein leise"> · ${esc(b.text)}</span></li>`).join("")}</ul>` : ""}
        ${(p.ereignisse || []).length ? `<p class="klein leise">Termine: ${p.ereignisse.map((e) => esc(typeof e === "string" ? e : `${datum(e.datum)} ${e.text || e.art || ""}`)).join(" · ")}</p>` : ""}</details>`).join("")}</div>
      ${c.annahme ? `<p class="klein leise rk-abstand">${esc(c.annahme)}</p>` : ""}`;
  }
  function groesse(d) {
    const g = d.groesse || {};
    if (!(g.positionen || []).length) return "";
    return `<div class="karte rk-breit"><table class="twm-tab"><tr><th>Titel</th><th>heute</th><th>Ziel</th><th>Urteil</th></tr>
      ${g.positionen.map((p) => `<tr><td>${esc(p.name)}<br><span class="klein leise">Erwartung ${pct(p.erwartung)}</span></td><td class="num">${pct(p.ist_anteil, 0, false)}<br><span class="klein leise">${chf(p.ist_chf)}</span></td>
        <td class="num">${pct(p.ziel_anteil, 0, false)}<br><span class="klein leise">${chf(p.ziel_chf)}</span></td><td class="klein">${esc(p.urteil)}</td></tr>`).join("")}</table></div>
      ${g.lesehilfe ? `<p class="klein leise rk-abstand">${esc(g.lesehilfe)}</p>` : ""}
      ${(g.maerkte || []).length ? `<h3 class="rk-h3">Ab welcher Grösse sich ein Kauf lohnt</h3><div class="karte">${g.maerkte.map((m) => `<div class="zeile"><div>${esc(m.markt === "sonst" ? "übrige Börsen" : m.markt)}</div><b class="num">ab ${chf(m.mindest_chf)}<span class="klein leise"> · empfohlen ${chf(m.empfohlen_chf)}</span></b></div>`).join("")}</div>` : ""}`;
  }

  function html(d, kopf) {
    kopf = kopf || "";
    if (!d || !d.depot) return `${kopf}<div class="notiz">Das Risiko-Labor hat noch nicht gerechnet. Der Workflow «risiko» füllt diese Ansicht werktags nach US-Börsenschluss.</div>`;
    const teile = { ueberblick, "monte-carlo": monteCarlo, stress, korrelation, faktoren, hebel, cfd, groesse };
    const dl = d.datenlage || {};
    return `${kopf}<p class="klein leise">Stand ${esc(datum(d.stand))}, Kurse bis ${esc(datum(d.kurse_bis))}${dl.von ? `, Geschichte ab ${esc(datum(dl.von))}` : ""}.${(dl.kurze_historie || []).length ? ` Kurze Geschichte, über das Markt-Beta ergänzt: ${esc(dl.kurze_historie.join(", "))}.` : ""}</p>
      ${d.demo ? `<div class="notiz">Beispieldaten: Titel und Zahlen sind erfunden.</div>` : ""}
      <div class="chips rk-chips">${ABSCHNITTE.map(([id, t]) => `<button class="chip" data-rk-sprung="${id}">${t}</button>`).join("")}</div>
      ${ABSCHNITTE.map(([id, t]) => { const inhalt = teile[id](d); return inhalt ? `<h2 id="rk-${id}">${t}</h2>${inhalt}` : ""; }).join("")}`;
  }

  const api = { DATEI, html, faecher, heatmap, balken, wertNach };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (!wurzel.TWM) return;
  wurzel.TWM.modul("risiko", {
    render(el, k) {
      el.innerHTML = html(k.dateien[DATEI], k.kopf("Risiko-Labor"));
      if (!el.dataset.rkGebunden) {
        el.dataset.rkGebunden = "1";
        el.addEventListener("click", (e) => {
          const s = e.target.closest && e.target.closest("[data-rk-sprung]"); if (!s) return;
          const z = el.querySelector("#rk-" + s.dataset.rkSprung);
          if (z) z.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        });
      }
    },
    kachel(k) {
      const d = k.dateien[DATEI];
      if (!d || !d.depot) return { wert: "", text: "Noch kein Lauf" };
      const z = d.konzentration || {}, m = ((d.monte_carlo || {}).var || []).find((v) => v.horizont === "1 Monat");
      return { wert: z.ampel === "rot" ? `${(z.rot || []).length} rot` : z.ampel === "gelb" ? "beobachten" : "in Ordnung",
        text: m ? `Schlechter Monat rund ${chf(m.var95_chf)}, Engagement ${faktor((d.depot || {}).brutto, 1)}` : "Monte-Carlo, Stress, CFD-Ausstieg",
        ton: z.ampel === "rot" ? "krit" : z.ampel === "gelb" ? "warn" : "gut" };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
