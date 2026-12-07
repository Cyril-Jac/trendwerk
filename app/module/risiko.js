/* Trendwerk-Modul «risiko»: Risiko- und Portfolio-Labor.
   Liest risiko.json zur Laufzeit aus Supabase (Tabelle tw_dateien, nur mit Login) und zeichnet alles selbst als SVG/HTML.
   Diese Datei enthält keine Daten. Einstieg: TWModule.risiko.mount(element[, {daten}]). */
(function () {
  "use strict";
  const HIER = (document.currentScript && document.currentScript.src) || "";
  const NAME = "risiko.json", ABLAGE = "tw-risiko";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zahl = (x) => typeof x === "number" && isFinite(x);
  const fmt = (x, n = 0) => (zahl(x) ? x.toLocaleString("de-CH", { minimumFractionDigits: n, maximumFractionDigits: n }) : "–");
  const chf = (x, vz = false) => (zahl(x) ? (vz && x > 0 ? "+" : "") + fmt(x, Math.abs(x) < 100 ? 2 : 0) : "–");
  const pct = (x, n = 1, vz = false) => (zahl(x) ? (vz && x > 0 ? "+" : "") + fmt(x * 100, n) + " %" : "–");
  const farbe = (x) => (zahl(x) && x < 0 ? "rk-minus" : zahl(x) && x > 0 ? "rk-plus" : "");
  const datum = (s) => { const d = new Date(s); return isNaN(d) ? esc(s || "") : d.toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric" }); };
  const AMPELTEXT = { gruen: "im Rahmen", gelb: "beobachten", rot: "handeln" };
  const ampel = (a, text) => `<span class="rk-ampel ${esc(a)}">${esc(text || AMPELTEXT[a] || a)}</span>`;
  // Heatmap-Farbe: rot für Verlust, grün für Gewinn, Deckkraft nach Stärke; die Zahl steht immer in der Zelle
  const heat = (x, max) => (zahl(x) ? `background:color-mix(in srgb, var(${x < 0 ? "--krit" : "--gut"}) ${Math.round(Math.min(Math.abs(x) / max, 1) * 62 + (x ? 6 : 0))}%, transparent)` : "");

  /* ------------------------------------------------------------------ Daten */
  async function laden() {
    const TW = window.TW || {};
    const demo = TW.TEST || new URLSearchParams(location.search).has("risiko-demo") || !TW.sb;
    if (demo) {
      const r = await fetch(new URL("risiko.demo.json", HIER || location.href));
      if (!r.ok) throw new Error("Demo-Daten fehlen");
      return r.json();
    }
    try {
      if (TW.bereit) await TW.bereit;
      const { data, error } = await TW.sb.from("tw_dateien").select("roh,inhalt,aktualisiert").eq("name", NAME).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const d = data.roh != null ? JSON.parse(data.roh) : data.inhalt;
      d._aktualisiert = data.aktualisiert;
      try { localStorage.setItem(ABLAGE, JSON.stringify(d)); } catch { /* voll: egal */ }
      return d;
    } catch (e) {
      try { const alt = JSON.parse(localStorage.getItem(ABLAGE) || "null"); if (alt) { alt._offline = true; return alt; } } catch { /* nichts */ }
      throw e;
    }
  }

  /* ------------------------------------------------------------------ Zeichnen: Fächer */
  function faecher(f, opt) {
    // f: {x:[], p5.., p95}; opt: {bis, yfmt, xfmt, log, zweite:{x,y,name}, null}
    const B = 340, H = 190, L = 44, R = 8, O = 8, U = 22;
    const idx = f.x.map((x, i) => i).filter((i) => opt.bis == null || f.x[i] <= opt.bis);
    const xs = idx.map((i) => f.x[i]);
    const reihen = ["p5", "p25", "p50", "p75", "p95"].map((k) => idx.map((i) => f[k][i]));
    const tr = opt.log ? Math.log : (v) => v;
    const zweite = opt.zweite ? idx.map((i) => opt.zweite.y[i]) : [];
    const alle = reihen.flat().concat(zweite, opt.null != null ? [opt.null] : []).filter((v) => zahl(v) && (!opt.log || v > 0));
    let lo = Math.min(...alle), hi = Math.max(...alle);
    const pad = (tr(hi) - tr(lo)) * 0.06 || 0.01;
    const x0 = xs[0], x1 = xs[xs.length - 1];
    const X = (x) => L + (x - x0) / (x1 - x0 || 1) * (B - L - R);
    const Y = (v) => O + (tr(hi) + pad - tr(v)) / (tr(hi) - tr(lo) + 2 * pad) * (H - O - U);
    const pfad = (ys) => ys.map((v, i) => `${i ? "L" : "M"}${X(xs[i]).toFixed(1)} ${Y(v).toFixed(1)}`).join("");
    const band = (a, b) => pfad(a) + b.map((v, i) => `L${X(xs[b.length - 1 - i]).toFixed(1)} ${Y(b[b.length - 1 - i]).toFixed(1)}`).join("") + "Z";
    const marken = [];
    if (opt.log) { for (const v of [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100]) if (v >= lo && v <= hi) marken.push(v); }
    else { const schritt = (hi - lo) / 4; for (let i = 0; i <= 4; i++) marken.push(lo + schritt * i); }
    const xm = opt.xmarken || [x0, (x0 + x1) / 2, x1];
    return `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${esc(opt.titel || "Fächerchart")}">
      ${marken.map((v) => `<line class="rk-gitter" x1="${L}" x2="${B - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text x="${L - 5}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(opt.yfmt(v))}</text>`).join("")}
      ${opt.null != null && opt.null >= lo && opt.null <= hi ? `<line class="rk-null" x1="${L}" x2="${B - R}" y1="${Y(opt.null).toFixed(1)}" y2="${Y(opt.null).toFixed(1)}"/>` : ""}
      <path class="rk-band1" d="${band(reihen[0], reihen[4])}"/><path class="rk-band2" d="${band(reihen[1], reihen[3])}"/>
      <path class="rk-linie" d="${pfad(reihen[2])}"/>${zweite.length ? `<path class="rk-linie2" d="${pfad(zweite)}"/>` : ""}
      ${xm.map((x, i) => `<text x="${X(x).toFixed(1)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === xm.length - 1 ? "end" : "middle"}">${esc(opt.xfmt(x))}</text>`).join("")}
    </svg>`;
  }
  function balken(zeilen, opt = {}) {
    // zeilen: [{name, wert, text}] – zweiseitige Balken um null
    const max = opt.max || Math.max(...zeilen.map((z) => Math.abs(z.wert || 0)), 1e-9);
    const neg = zeilen.some((z) => z.wert < 0), nul = neg ? 50 : 0;
    return `<div class="rk-balken" style="--null:${nul}%">${zeilen.map((z) => {
      const w = Math.min(Math.abs(z.wert || 0) / max, 1) * (neg ? 50 : 100);
      return `<span>${esc(z.name)}</span><span class="spur"><i class="${z.wert < 0 ? "neg" : ""}" style="left:${z.wert < 0 ? nul - w : nul}%;width:${w}%"></i></span><span class="rk-num">${esc(z.text)}</span>`;
    }).join("")}</div>`;
  }

  /* ------------------------------------------------------------------ Abschnitte */
  function ueberblick(d) {
    const mc = d.monte_carlo || {}, v = (mc.var || []).reduce((o, z) => (o[z.tage] = z, o), {}), k = d.konzentration || {}, dep = d.depot || {};
    const reg = mc.regime || {};
    return `<div class="rk-kacheln">
      <div class="rk-kachel"><span>Depotwert</span><b>${chf(dep.wert_chf)}</b><span>CHF, Stand Kurse ${datum(d.kurse_bis)}</span></div>
      <div class="rk-kachel"><span>Tagesrisiko (VaR 95 %)</span><b class="rk-minus">${chf(v[1] && v[1].var95_chf)}</b><span>an 1 von 20 Tagen schlechter</span></div>
      <div class="rk-kachel"><span>Monatsrisiko (CVaR 99 %)</span><b class="rk-minus">${chf(v[21] && v[21].cvar99_chf)}</b><span>Schnitt der schlechtesten 1 %</span></div>
      <div class="rk-kachel"><span>Engagement inkl. Hebel</span><b>${fmt(dep.brutto, 2)}×</b><span>vom Depotwert</span></div>
      <div class="rk-kachel"><span>Markt-Regime</span><b>${esc(reg.aktuell || "–")}</b><span>Vol ${pct(reg.vol_markt_aktuell, 0)}, Stress ab ${pct(reg.vol_schwelle, 0)}</span></div>
      <div class="rk-kachel"><span>Konzentration</span><b>${k.ampel ? ampel(k.ampel) : "–"}</b><span>${esc((k.rot || []).concat(k.gelb || []).slice(0, 2).join(", ") || "keine Auffälligkeit")}</span></div>
    </div>`;
  }
  function monteCarlo(d, zustand) {
    const mc = d.monte_carlo; if (!mc) return fehlt(d, "monte_carlo");
    const f = mc.faecher, bis = zustand.horizont === "5" ? null : 252, wert = d.depot.wert_chf;
    const dd = mc.drawdown[zustand.horizont === "5" ? "5 Jahre" : "1 Jahr"], h = dd.histogramm, er = dd.erholung, hist = mc.historisch;
    const tage = (x) => (zahl(x) ? (x >= 400 ? fmt(x / 252, 1) + " Jahre" : fmt(x / 21, 0) + " Monate") : "nicht innert Horizont");
    const klassen = h.anteil.map((a, i) => ({ name: `${fmt(-h.kanten[i + 1] * 100)}–${fmt(-h.kanten[i] * 100)} %`, wert: a, text: pct(a, 0) })).reverse();
    return `<div class="rk-karte"><div class="rk-kopf"><h3>Wohin das Depot laufen kann</h3>
        <span class="rk-wahl" data-wahl="horizont"><button aria-pressed="${zustand.horizont !== "5"}" data-v="1">1 Jahr</button><button aria-pressed="${zustand.horizont === "5"}" data-v="5">5 Jahre</button></span></div>
      ${faecher({ x: f.tag, p5: f.p5, p25: f.p25, p50: f.p50, p75: f.p75, p95: f.p95 }, { bis, null: 1, titel: "Fächerchart Depotwert",
        yfmt: (v) => fmt(v * wert / 1000, 1) + "k", xfmt: (x) => (x === 0 ? "heute" : x >= 252 ? fmt(x / 252, x % 252 ? 1 : 0) + " J." : fmt(x / 21, 0) + " Mt.") })}
      <div class="rk-legende"><span><i style="opacity:.3"></i>90 % der Pfade</span><span><i style="opacity:.55"></i>mittlere 50 %</span><span><i style="height:2px"></i>Median</span></div>
      <p class="rk-leise" style="margin-top:8px">In einem Jahr: Median ${chf(mc.endwert_1j.p50 * wert)} CHF, schlechte 5 % unter ${chf(mc.endwert_1j.p5 * wert)}, gute 5 % über ${chf(mc.endwert_1j.p95 * wert)}. Wahrscheinlichkeit für ein Minus: ${pct(mc.endwert_1j.wk_verlust, 0)}.</p></div>
    <div class="rk-karte"><h3>Value at Risk und Expected Shortfall</h3><div class="rk-rollen"><table class="rk-tab">
      <tr><th>Horizont</th><th>VaR 95 %</th><th>CVaR 95 %</th><th>VaR 99 %</th><th>CVaR 99 %</th></tr>
      ${mc.var.map((z) => `<tr><td>${esc(z.horizont)}</td>${["var95", "cvar95", "var99", "cvar99"].map((k) => `<td>${chf(z[k + "_chf"])}<br><span class="rk-leise">${pct(z[k])}</span></td>`).join("")}</tr>`).join("")}
      </table></div><p class="rk-leise" style="margin-top:6px">VaR: Verlust, der mit dieser Sicherheit nicht überschritten wird. CVaR: mittlerer Verlust, wenn es doch schlimmer kommt.${hist ? ` Historisch (heutiges Depot zurückgerechnet): Schwankung ${pct(hist.vol_pa, 0)} pro Jahr, schlechtester Tag ${pct(hist.schlechtester_tag)}.` : ""}</p></div>
    <div class="rk-karte"><h3>Tiefster Rückgang innert ${zustand.horizont === "5" ? "5 Jahren" : "1 Jahr"}</h3>
      ${balken(klassen)}
      <dl class="rk-paare"><dt>Typisch (Median)</dt><dd>${pct(dd.p50)}</dd><dt>Schlechte 5 % der Pfade</dt><dd>${pct(dd.p5)}</dd><dt>Wahrscheinlichkeit Rückgang ab 30 %</dt><dd>${pct(dd.wk_30, 0)}</dd>
      <dt>Wahrscheinlichkeit Rückgang ab 50 %</dt><dd>${pct(dd.wk_50, 0)}</dd><dt>Erholung nach Rückgang ab 10 % (Median)</dt><dd>${tage(er.p50)}</dd>
      <dt>Erholung, jeder vierte Fall länger als</dt><dd>${tage(er.p75)}</dd><dt>Bis Ende des Horizonts nicht erholt</dt><dd>${pct(er.nicht_erholt, 0)}</dd></dl>
      ${hist && hist.episoden.length ? `<details><summary>Die tiefsten Rückgänge des heutigen Depots in der Rückrechnung</summary><table class="rk-tab"><tr><th>Beginn</th><th>Tiefe</th><th>bis zum Tief</th><th>Erholung</th></tr>
        ${hist.episoden.map((e) => `<tr><td>${datum(e.von)}</td><td>${pct(e.tiefe)}</td><td>${tage(e.tage_runter)}</td><td>${e.tage_erholung == null ? "noch offen" : tage(e.tage_erholung)}</td></tr>`).join("")}</table></details>` : ""}
      <details><summary>Methode</summary><p>${esc(mc.methode)}</p><p>Regime: Stress an ${pct(mc.regime.anteil_stress, 0)} der Tage, hält im Schnitt ${fmt(mc.regime.dauer_stress_tage)} Handelstage. Depot-Schwankung ruhig ${pct(mc.regime.vol_ruhig, 0)}, im Stress ${pct(mc.regime.vol_stress, 0)} pro Jahr.</p></details></div>`;
  }
  function stress(d) {
    const s = d.stress; if (!s) return fehlt(d, "stress");
    const pos = s[0].positionen, kurz = { gfc2008: "2008", covid2020: "2020", zins2022: "Zins 22", zoll: "Zoll", ki_blase: "KI-Blase", taiwan: "Taiwan", waffenstillstand: "Waffen-<br>stillstand" };
    return `<div class="rk-karte"><h3>Was jedes Szenario je Position kostet</h3><div class="rk-rollen"><table class="rk-heat">
      <tr><th class="z"></th>${s.map((x) => `<th title="${esc(x.name)}">${kurz[x.id] || esc(x.name)}</th>`).join("")}</tr>
      ${pos.map((p, i) => `<tr><th class="z" title="${esc(p.name)}">${esc(p.name)}</th>${s.map((x) => { const z = x.positionen[i]; return `<td style="${heat(z.wirkung, 0.6)}" data-q="${esc(z.quelle)}" title="${esc(x.name)}: ${chf(z.chf, true)} CHF (${esc(z.quelle)})">${fmt(z.wirkung * 100, 0)}</td>`; }).join("")}</tr>`).join("")}
      <tr><th class="z">Depot in %</th>${s.map((x) => `<td class="s" style="${heat(x.summe_anteil, 0.6)}">${fmt(x.summe_anteil * 100, 0)}</td>`).join("")}</tr>
      <tr><th class="z">Depot in CHF</th>${s.map((x) => `<td class="s">${fmt(x.summe_chf / 1000, 1)}k</td>`).join("")}</tr>
      </table></div><p class="rk-leise" style="margin-top:6px">Wirkung in Prozent der Position, in Franken gerechnet (Kurs und Währung). ° = geschätzt, weil der Titel im Fenster noch nicht kotiert war (Markt-Beta) oder der Hebel-ETF nachgebaut ist.</p>
      <details><summary>Annahmen der Szenarien</summary>${s.map((x) => `<p><b>${esc(x.name)}</b> (${esc(x.zeitraum)}, Markt ${pct(x.markt, 0, true)}): ${esc(x.annahme)}</p>`).join("")}</details></div>`;
  }
  function korrelation(d) {
    const k = d.korrelation; if (!k) return fehlt(d, "korrelation");
    const n = k.namen.length, kurzname = (s) => esc(String(s).split(" ")[0].slice(0, 9));
    return `<div class="rk-karte"><h3>Wer sich gleich bewegt</h3><div class="rk-rollen"><table class="rk-heat rk-korr">
      <tr><th class="z"></th>${k.namen.map((x, i) => `<th title="${esc(x)}">${i + 1}</th>`).join("")}</tr>
      ${k.matrix.map((z, i) => `<tr><th class="z" title="${esc(k.namen[i])}">${i + 1} ${kurzname(k.namen[i])}</th>${z.map((v, j) => `<td style="${i === j ? "background:var(--linie)" : heat(zahl(v) ? -v : null, 1)}" title="${esc(k.namen[i])} / ${esc(k.namen[j])}">${i === j ? "" : zahl(v) ? fmt(v * 100, 0) : "·"}</td>`).join("")}</tr>`).join("")}
      </table></div><p class="rk-leise" style="margin-top:6px">Korrelation der Wochenrenditen in Franken, mal 100. Rot = starker Gleichlauf (wenig Streuung), grün = gegenläufig. Mittel aller Paare: ${fmt((k.korrelation_mittel || 0) * 100, 0)}. Sortiert nach Clustern.</p>
      ${k.gruppen.filter((g) => g.titel.length > 1).map((g) => `<p style="margin:6px 0 0"><b>Cluster ${g.nr}</b> · ${pct(g.anteil, 0)} vom Depot · Gleichlauf ${fmt((g.korrelation_mittel || 0) * 100, 0)}<br><span class="rk-leise">${g.titel.map(esc).join(", ")}</span></p>`).join("") || `<p class="rk-leise">Kein Cluster über der Schwelle von ${fmt(k.schwelle * 100)}.</p>`}
      ${n ? "" : ""}</div>`;
  }
  function faktoren(d) {
    const f = d.faktoren; if (!f) return fehlt(d, "faktoren");
    const w = d.waehrungen || {}, sn = Object.entries(f.sektor_neigung || {}).sort((a, b) => b[1] - a[1]);
    return `<div class="rk-karte"><h3>Faktor-Exposures des Depots</h3>
      ${balken(f.faktoren.map((n) => ({ name: n, wert: f.depot[n], text: fmt(f.depot[n], 2) })))}
      <p class="rk-leise" style="margin-top:8px">${esc(f.lesehilfe)}</p></div>
    <div class="rk-karte"><h3>Sektor-Neigung gegenüber dem Markt</h3>
      ${sn.length ? balken(sn.map(([n, v]) => ({ name: n, wert: v, text: fmt(v, 2) }))) : `<p class="rk-leise">Zu wenig Historie für eine belastbare Schätzung.</p>`}
      <p class="rk-leise" style="margin-top:8px">Positive Werte: Das Depot steigt mit, wenn dieser Sektor den Markt schlägt.</p>
      <details><summary>Je Titel: Betas und nächster Sektor</summary><div class="rk-rollen"><table class="rk-tab"><tr><th>Titel</th><th>Markt</th><th>USD</th><th>EUR</th><th>R²</th><th>Sektor</th></tr>
      ${f.je_titel.map((t) => `<tr><td>${esc(t.titel)}</td><td>${fmt(t.beta.Markt, 2)}</td><td>${fmt(t.beta["USD/CHF"], 2)}</td><td>${fmt(t.beta["EUR/CHF"], 2)}</td><td>${fmt(t.r2, 2)}</td><td>${esc(t.sektor)}</td></tr>`).join("")}</table></div></details></div>
    <div class="rk-karte"><h3>Währungen (wirtschaftliches Engagement)</h3>
      ${balken(Object.entries(w).map(([n, v]) => ({ name: n, wert: v, text: pct(v, 0) })))}
      <p class="rk-leise" style="margin-top:8px">In Prozent des Depotwerts; Hebel-ETF und CFDs zählen mit dem vollen Engagement, deshalb kann die Summe über 100 % liegen. Der Hebel-ETF zählt als US-Dollar, auch wenn er in Euro gehandelt wird.</p></div>`;
  }
  function hebel(d) {
    const h = d.hebel; if (!h) return fehlt(d, "hebel");
    const k = h.kennzahlen.gesamt, k3 = h.kennzahlen.letzte_3_jahre, b = h.szenarien[0], r = h.raster, roll = h.rollierend[h.rollierend.length - 1], g = h.gemessen;
    const fh = b.faecher_spar_hebel, f1 = b.faecher_spar_1x;
    return `<div class="rk-karte"><h3>${esc(h.produkt || "Hebel-ETF")}: was der tägliche Hebel kostet</h3>
      <div class="rk-kacheln">
        <div class="rk-kachel"><span>Volatility Decay</span><b class="rk-minus">${pct(-k3.decay_pa)}</b><span>pro Jahr bei ${pct(k3.vol_pa, 0)} Schwankung (3 Jahre)</span></div>
        <div class="rk-kachel"><span>Laufende Kosten</span><b class="rk-minus">${pct(-k.kosten_pa)}</b><span>TER plus Finanzierung des Hebels</span></div>
        <div class="rk-kachel"><span>Kipp-Punkt</span><b>${pct(k.vol_grenze, 0)}</b><span>Schwankung, ab der 2× langfristig nicht mehr gewinnt</span></div>
        <div class="rk-kachel"><span>Wachstumsoptimaler Hebel</span><b>${fmt(k.hebel_optimal, 1)}×</b><span>aus ${fmt(h.historie.jahre)} Jahren Historie</span></div>
      </div>
      ${g ? `<p class="rk-leise" style="margin-top:8px">Gemessen am echten Produkt über ${fmt(g.jahre, 1)} Jahre: ${pct(g.etf_pa)} pro Jahr gegen ${pct(g.basis_pa)} beim einfachen Index. Lücke zu «Index hoch 2»: ${pct(g.luecke_pa, 1, true)} pro Jahr (Decay plus Kosten).</p>` : ""}</div>
    <div class="rk-karte"><h3>Pfadabhängigkeit: gleiche Indexrendite, andere Schwankung</h3><div class="rk-rollen"><table class="rk-heat">
      <tr><th class="z">Index in 1 Jahr →</th>${r.index.map((x) => `<th>${pct(x, 0, true)}</th>`).join("")}</tr>
      ${r.vol.map((v, i) => `<tr><th class="z">Schwankung ${pct(v, 0)}</th>${r.hebel[i].map((x) => `<td style="${heat(x, 0.8)}">${fmt(x * 100, 0)}</td>`).join("")}</tr>`).join("")}
      </table></div><p class="rk-leise" style="margin-top:6px">Rendite des ${fmt(h.faktor, 0)}×-Produkts in Prozent. Bei flachem Index und 30 % Schwankung bleibt ein Minus: Das ist der Decay.</p></div>
    <div class="rk-karte"><h3>Sparplan über ${fh.jahr.length} Jahre: Wert je eingezahltem Franken</h3>
      ${faecher({ x: fh.jahr, p5: fh.p5, p25: fh.p25, p50: fh.p50, p75: fh.p75, p95: fh.p95 }, { log: true, null: 1, zweite: { y: f1.p50 }, titel: "Sparplan 30 Jahre",
        yfmt: (v) => fmt(v, v < 1 ? 2 : 0) + "×", xfmt: (x) => "Jahr " + fmt(x), xmarken: [1, 10, 20, fh.jahr.length] })}
      <div class="rk-legende"><span><i style="opacity:.3"></i>2× gehebelt, 90 % der Pfade</span><span><i style="height:2px"></i>2× Median</span><span><i style="height:2px;background:var(--leise)"></i>1× Median (gestrichelt)</span></div>
      <div class="rk-rollen" style="margin-top:8px"><table class="rk-tab"><tr><th>Szenario</th><th>2× Median</th><th>2× schlechte 5 %</th><th>1× Median</th><th>2× schlechter als 1×</th><th>2× unter Einzahlung</th></tr>
      ${h.szenarien.map((s) => `<tr><td>${esc(s.name)}</td><td>${fmt(s.spar_hebel.p50, 2)}×</td><td>${fmt(s.spar_hebel.p5, 2)}×</td><td>${fmt(s.spar_1x.p50, 2)}×</td><td>${pct(s.wk_hebel_schlechter_spar, 0)}</td><td>${pct(s.wk_spar_hebel_unter_einzahlung, 0)}</td></tr>`).join("")}</table></div>
      <dl class="rk-paare"><dt>Tiefster Rückgang 2× über 30 Jahre (Median)</dt><dd>${pct(b.max_drawdown_hebel.p50, 0)}</dd><dt>Wahrscheinlichkeit Rückgang ab 80 %</dt><dd>${pct(b.max_drawdown_hebel.wk_80, 0)}</dd>
      <dt>Historisch tiefster Rückgang 1× / 2×</dt><dd>${pct(h.historie.max_drawdown_1x, 0)} / ${pct(h.historie.max_drawdown_hebel, 0)}</dd>
      ${roll ? `<dt>Echte ${roll.jahre}-Jahres-Fenster seit ${esc(roll.von)}: 2× besser als 1× (Sparplan)</dt><dd>${pct(roll.hebel_besser_spar, 0)} von ${roll.fenster}</dd>
      <dt>Sparplan 2× im schlechtesten Fenster (Start ${esc(roll.schlechtester_start)})</dt><dd>${fmt(roll.spar_hebel.min, 2)}×</dd><dt>Sparplan 2× im mittleren Fenster</dt><dd>${fmt(roll.spar_hebel.p50, 2)}× (1×: ${fmt(roll.spar_1x.p50, 2)}×)</dd>` : ""}</dl>
      <details><summary>Annahmen</summary><p>${esc(h.annahmen)}</p></details></div>`;
  }
  function cfdKarte(c) {
    const n = c.niveaus, pkt = [["stopp", n.stopp, "Stopp"], ["kurs", n.kurs, "Kurs"], ["", n.einstand_netto, "Einstand netto"], ["ziel", n.hoch_20, "20-T-Hoch"]].filter((p) => zahl(p[1]));
    const lo = Math.min(...pkt.map((p) => p[1])), hi = Math.max(...pkt.map((p) => p[1]));
    const X = (v) => 4 + (v - lo) / (hi - lo || 1) * 92;
    return `<div class="rk-karte ${esc(c.ampel)}"><div class="rk-kopf"><h3>${esc(c.name)}</h3>${ampel(c.ampel, c.ampel === "gruen" ? "Fenster offen" : c.ampel === "rot" ? "schliessen" : "warten")}</div>
      <p style="margin:4px 0 0">${esc(c.urteil)}</p>
      <dl class="rk-paare"><dt>Gewinn/Verlust</dt><dd class="${farbe(c.gv_chf)}">${chf(c.gv_chf, true)} CHF (${pct(c.gv_anteil, 1, true)})</dd>
        <dt>Finanzierung seit ${datum(c.seit)} (${fmt(c.tage_gehalten)} Tage)</dt><dd class="rk-minus">−${chf(c.finanzierung_bisher_chf)} CHF</dd>
        <dt>Netto nach Finanzierung</dt><dd class="${farbe(c.gv_netto_chf)}"><b>${chf(c.gv_netto_chf, true)} CHF</b></dd>
        <dt>Jede weitere Woche</dt><dd class="rk-minus">−${chf(c.finanzierung_woche_chf)} CHF</dd>
        <dt>Bis Zeit-Stopp ${datum(c.frist)} (${fmt(c.tage_bis_frist)} Tage)</dt><dd class="rk-minus">−${chf(c.finanzierung_bis_frist_chf)} CHF</dd>
        <dt>Engagement</dt><dd>${chf(c.nominal_chf)} CHF</dd></dl>
      <div class="rk-niveau">${pkt.map((p) => `<span class="${p[0]}" style="left:${X(p[1]).toFixed(1)}%">${esc(p[2])}<br>${fmt(p[1], 2)}</span>`).join("")}</div>
      <p class="rk-leise" style="margin:22px 0 0">Dezember-Fenster: ${c.signal.punkte} von ${c.signal.von} Bedingungen</p>
      <ul class="rk-liste">${c.signal.bedingungen.map((b) => `<li class="${b.erfuellt ? "ja" : ""}"><span><b>${esc(b.name)}</b> · ${esc(b.text)}</span></li>`).join("")}</ul>
      <p class="rk-leise" style="margin:8px 0 0">Auslöser</p>
      <ul class="rk-liste">${c.ausloeser.map((a) => `<li class="${a.erfuellt ? "ja" : ""} ${a.id === "stopp" || a.id === "frist" ? "alarm" : ""}"><span><b>${esc(a.name)}</b> · ${esc(a.text)}</span></li>`).join("")}</ul>
      ${c.ereignisse.length ? `<p class="rk-leise" style="margin:8px 0 0">Termine: ${c.ereignisse.map((e) => `${datum(e.datum)} ${esc(e.text)}`).join(" · ")}</p>` : ""}</div>`;
  }
  function cfd(d) {
    const c = d.cfd; if (!c) return fehlt(d, "cfd");
    if (!c.plaene.length) return `<div class="rk-karte rk-leer">Keine offenen CFDs.</div>`;
    const s = c.summe, nach = Object.fromEntries(c.plaene.map((p) => [p.sym, p]));
    return `<div class="rk-kacheln">
      <div class="rk-kachel"><span>CFDs gesamt</span><b class="${farbe(s.gv_chf - s.finanzierung_bisher_chf)}">${chf(s.gv_chf - s.finanzierung_bisher_chf, true)}</b><span>CHF netto nach Finanzierung</span></div>
      <div class="rk-kachel"><span>Finanzierung bisher</span><b class="rk-minus">−${chf(s.finanzierung_bisher_chf)}</b><span>CHF bei ${pct(c.satz)} pro Jahr</span></div>
      <div class="rk-kachel"><span>Warten kostet</span><b class="rk-minus">−${chf(s.finanzierung_woche_chf)}</b><span>CHF pro Woche</span></div>
      <div class="rk-kachel"><span>Zeit-Stopp</span><b>${datum(c.frist)}</b><span>bis dahin −${chf(s.finanzierung_bis_frist_chf)} CHF</span></div></div>
      <p class="rk-leise">${esc(c.regel)} Reihenfolge nach Dringlichkeit: ${c.reihenfolge.map((x) => esc((nach[x] || {}).name || x)).join(" → ")}.</p>
      <div class="rk-cfd">${c.reihenfolge.map((x) => nach[x]).filter(Boolean).map(cfdKarte).join("")}</div>
      <details><summary>Annahme zur Finanzierung</summary><p>${esc(c.annahme)}</p></details>`;
  }
  function groesse(d) {
    const g = d.groesse; if (!g) return fehlt(d, "groesse");
    return `<div class="rk-karte"><h3>Zielgrösse je Position (${pct(g.kelly_bruchteil, 0)} Kelly, höchstens ${pct(g.max_anteil, 0)})</h3><div class="rk-rollen"><table class="rk-tab">
      <tr><th>Titel</th><th>Erwartung</th><th>Kelly voll</th><th>Ziel</th><th>Ist</th><th>Urteil</th></tr>
      ${g.positionen.map((p) => `<tr><td>${esc(p.name)}</td><td>${pct(p.erwartung, 0, true)}</td><td>${pct(p.kelly_voll, 0)}</td><td>${pct(p.ziel_anteil, 1)}<br><span class="rk-leise">${chf(p.ziel_chf)}</span></td><td>${pct(p.ist_anteil, 1)}<br><span class="rk-leise">${chf(p.ist_chf)}</span></td><td style="text-align:left;white-space:normal;min-width:110px">${esc(p.urteil)}</td></tr>`).join("")}
      </table></div><p class="rk-leise" style="margin-top:6px">${esc(g.lesehilfe)}</p></div>
    <div class="rk-karte"><h3>Mindestgrösse nach Gebühren</h3><table class="rk-tab"><tr><th>Markt</th><th>rechnerisch</th><th>empfohlen</th><th>Kosten bei ${chf(g.min_position_chf)} CHF</th></tr>
      ${g.maerkte.map((m) => `<tr><td>${esc(m.markt === "sonst" ? "übrige" : m.markt)}</td><td>${m.mindest_chf == null ? "nie" : chf(m.mindest_chf)}</td><td>${m.empfohlen_chf == null ? "–" : chf(m.empfohlen_chf)}</td><td>${chf(m.kosten_bei_min_chf)} (${pct(m.kosten_anteil_bei_min, 1)})</td></tr>`).join("")}</table>
      <p class="rk-leise" style="margin-top:6px">Kauf plus Verkauf: Kommission mit Minimum, Währungswechsel und Stempelabgabe. Ziel: höchstens ${pct(g.max_kostenanteil, 1)} des Betrags.</p></div>`;
  }
  function konzentration(d) {
    const k = d.konzentration; if (!k) return fehlt(d, "konzentration");
    const w = (p) => (p.einheit === "anteil" ? pct(p.wert, 0) : p.einheit === "faktor" ? fmt(p.wert, 2) + "×" : fmt(p.wert, p.id === "eff_n" ? 1 : 0));
    const g = (p) => (p.einheit === "anteil" ? `${pct(p.grenzen[0], 0)} / ${pct(p.grenzen[1], 0)}` : `${fmt(p.grenzen[0], 1)} / ${fmt(p.grenzen[1], 1)}`);
    const halten = (d.depot.positionen || []).filter((p) => p.haltefrist_erfuellt === false);
    return `<div class="rk-karte"><div class="rk-kopf"><h3>Konzentrationsampel</h3>${ampel(k.ampel)}</div><table class="rk-tab" style="margin-top:6px">
      <tr><th>Kennzahl</th><th>Wert</th><th>gelb / rot ab</th><th></th></tr>
      ${k.punkte.map((p) => `<tr><td>${esc(p.name)}${p.text ? `<br><span class="rk-leise">${esc(p.text)}</span>` : ""}</td><td>${w(p)}</td><td class="rk-leise">${g(p)}</td><td>${ampel(p.ampel, " ")}</td></tr>`).join("")}</table></div>
    <div class="rk-karte"><h3>Themen</h3>${balken(Object.entries(k.themen).map(([n, v]) => ({ name: `${n} (${k.titel_je_thema[n] || 0})`, wert: v, text: pct(v, 0) })))}
      <p class="rk-leise" style="margin-top:8px">Anteil am Depotwert, in Klammern die Zahl Titel. Der breite Kern-ETF zählt hier nicht mit.</p>
      ${halten.length ? `<p class="rk-leise">Mindesthaltedauer 6 Monate noch nicht erreicht: ${halten.map((p) => `${esc(p.name)} (bis ${datum(p.haltefrist_bis)})`).join(", ")}.</p>` : ""}</div>`;
  }
  function datenlage(d) {
    const l = d.datenlage || {}, f = d.fehler || {};
    const teile = [];
    if ((l.ohne_kurse || []).length) teile.push(`Ohne Kursreihe (nur mit Depotwert gerechnet): ${l.ohne_kurse.map(esc).join(", ")}.`);
    if ((l.nachgebaut || []).length) teile.push(`Aus dem Markt nachgebaut: ${l.nachgebaut.map(esc).join(", ")}.`);
    if ((l.kurze_historie || []).length) teile.push(`Kurze Historie, davor über das Markt-Beta ergänzt: ${l.kurze_historie.map(esc).join(", ")}.`);
    if (Object.keys(f).length) teile.push(`Nicht gerechnet: ${Object.keys(f).map(esc).join(", ")}.`);
    return `<details><summary>Datenlage und Stand</summary><p>Gerechnet ${new Date(d.stand).toLocaleString("de-CH")}, Kurse bis ${datum(d.kurse_bis)}, Depot vom ${datum(d.depot_stand)}, Historie ab ${datum(l.von)}.</p>${teile.map((t) => `<p>${t}</p>`).join("")}</details>`;
  }
  const fehlt = (d, name) => `<div class="rk-karte rk-leer">Dieser Teil fehlt im letzten Lauf${d.fehler && d.fehler[name] ? " (Rechenfehler, siehe Datenlage)" : ""}.</div>`;

  /* ------------------------------------------------------------------ Aufbau */
  function render(el, d, zustand = { horizont: "1" }) {
    if (!d) { el.innerHTML = `<div class="rk"><div class="rk-karte rk-leer">Noch kein Risiko-Lauf gespeichert. Der Workflow «Risiko-Labor» rechnet Mo–Fr am späten Abend.</div></div>`; return; }
    const teil = (titel, fn) => { try { return `<h2>${titel}</h2>${fn()}`; } catch (e) { return `<h2>${titel}</h2><div class="rk-karte rk-leer">Anzeige nicht möglich (${esc(e.message)}).</div>`; } };
    el.innerHTML = `<div class="rk">
      ${d.demo ? `<div class="rk-demo">Vorschau mit erfundenen Daten</div>` : ""}${d._offline ? `<div class="rk-demo">Offline: letzter gespeicherter Stand</div>` : ""}
      ${teil("Risiko-Labor", () => ueberblick(d))}
      ${teil("CFD-Ausstiegsplan", () => cfd(d))}
      ${teil("Monte-Carlo des Gesamtdepots", () => monteCarlo(d, zustand))}
      ${teil("Stressszenarien", () => stress(d))}
      ${teil("Korrelation und Cluster", () => korrelation(d))}
      ${teil("Faktoren, Sektoren, Währungen", () => faktoren(d))}
      ${teil("Hebel-ETF über 30 Jahre", () => hebel(d))}
      ${teil("Positionsgrössen", () => groesse(d))}
      ${teil("Konzentration", () => konzentration(d))}
      ${datenlage(d)}</div>`;
    el.querySelectorAll("[data-wahl] button").forEach((b) => { b.onclick = () => { zustand[b.parentElement.dataset.wahl] = b.dataset.v; const y = window.scrollY; render(el, d, zustand); window.scrollTo(0, y); }; });
  }
  async function mount(el, opt = {}) {
    if (!document.querySelector("link[data-rk]") && HIER) {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = new URL("risiko.css", HIER); l.dataset.rk = "1"; document.head.appendChild(l);
    }
    el.innerHTML = `<div class="rk"><div class="rk-karte rk-leer">Risiko-Labor lädt …</div></div>`;
    try { const d = opt.daten !== undefined ? opt.daten : await laden(); render(el, d); return d; }
    catch (e) { el.innerHTML = `<div class="rk"><div class="rk-karte rk-leer">Risiko-Daten nicht erreichbar (${esc(e.message || e)}).</div></div>`; return null; }
  }

  const MODUL = { id: "risiko", titel: "Risiko", version: "1.0.0", dateien: [NAME], laden, render, mount };
  window.TWModule = window.TWModule || {};
  window.TWModule.risiko = MODUL;
  if (window.TW && window.TW.module && typeof window.TW.module.registrieren === "function") window.TW.module.registrieren(MODUL);
  document.dispatchEvent(new CustomEvent("tw-modul", { detail: MODUL }));
})();
