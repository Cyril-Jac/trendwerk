/* Trendwerk – Modul «labor»: Oberfläche für Entscheid-Bilanz, Rückrechnung, Trefferquote der Signale, Coach, Regel-Wächter und Journal-Abgleich.
   Zeigt labor.json (Rechnung: module/labor, Workflow «Labor», werktags nach dem Tageslauf).
   Diese Datei enthält keine Daten: labor.json liest der Modul-Rahmen nach dem Login aus Supabase (tw_dateien).
   Reine Funktionen sind in Node testbar: app/module/tests/labor.test.js. */
(function (wurzel) {
  "use strict";
  const DATEI = "labor.json";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const zahl = (x) => (typeof x === "number" && isFinite(x) ? x : null);
  const pct = (x, d = 1, vz = true) => (zahl(x) === null ? "–" : (vz && x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x * 100).toFixed(d) + " %");
  const punkte = (x, d = 1) => (zahl(x) === null ? "–" : (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(d) + " %");
  const ton = (x) => (zahl(x) === null ? "" : x > 0 ? "plus" : x < 0 ? "minus" : "");
  const datum = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? `${m[3]}.${m[2]}.${m[1]}` : "–"; };
  const STATUS = { ok: ["gut", "eingehalten"], verstoss: ["krit", "verletzt"], warnung: ["warn", "Achtung"], hinweis: ["neutral", "Hinweis"] };
  const statusPill = (s) => { const [k, t] = STATUS[s] || ["neutral", s || "–"]; return `<span class="pill ${k}">${esc(t)}</span>`; };
  const UNTER = [["bilanz", "Entscheid-Bilanz"], ["rueckrechnung", "Rückrechnung"], ["wertung", "Trefferquote"], ["coach", "Coach"], ["regeln", "Regel-Wächter"], ["journal", "Journal"]];
  const chf = (x, vz = true) => (zahl(x) === null ? "–" : (vz && Math.round(x) > 0 ? "+" : Math.round(x) < 0 ? "−" : "") + "CHF " + Math.abs(Math.round(x)).toLocaleString("de-CH").replace(/[’,]/g, "'"));
  const ART = { schliessen: ["warn", "schliessen"], verkaufen: ["warn", "verkaufen"], reduzieren: ["warn", "reduzieren"], kaufen: ["gut", "kaufen"], nachkaufen: ["gut", "nachkaufen"], pruefen: ["neutral", "prüfen"] };
  const QUELLE = { radar: "Radar (Kursfilter)", schwarm: "KI-Schwarm" };

  /* ---------- Kurve der Rückrechnung (SVG) ---------- */
  function kurve(k, breite = 340, hoehe = 160) {
    if (!k || !Array.isArray(k.tage) || k.tage.length < 2) return "";
    const n = k.tage.length, reihen = [["strategie", "var(--akzent)", 2.2], ["koerbe", "var(--warn)", 1.4], ["welt", "var(--leise)", 1.4]];
    const z = k.zufall || {}, alle = reihen.flatMap(([r]) => (k[r] || []).filter(zahl)).concat((z.p95 || []).filter(zahl), (z.p5 || []).filter(zahl));
    const lo = Math.min(1, ...alle), hi = Math.max(1, ...alle), li = 34, re = 8, ob = 8, un = 22;
    const X = (i) => li + (breite - li - re) * i / (n - 1), Y = (v) => ob + (hoehe - ob - un) * (1 - (v - lo) / ((hi - lo) || 1));
    const pfad = (w) => w.map((v, i) => (zahl(v) === null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).filter(Boolean).join(" ");
    const band = z.p5 && z.p95 && z.p5.length === n ? `<polygon points="${pfad(z.p95)} ${z.p5.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).reverse().join(" ")}" fill="var(--leise)" fill-opacity=".14"/>` : "";
    const jahre = [...new Set(k.tage.map((t) => String(t).slice(0, 4)))];
    const ticks = jahre.map((j) => { const i = k.tage.findIndex((t) => String(t).startsWith(j)); return i > 0 || jahre.length === 1 ? `<text x="${X(i).toFixed(1)}" y="${hoehe - 6}" font-size="10" text-anchor="middle" fill="var(--leise)">${j}</text>` : ""; }).join("");
    const yt = [lo, 1, hi].filter((v, i, a) => a.indexOf(v) === i && (v === 1 || Math.abs(Y(v) - Y(1)) > 12)).map((v) => `<text x="${li - 4}" y="${(Y(v) + 3).toFixed(1)}" font-size="10" text-anchor="end" fill="var(--leise)">${v.toFixed(1)}</text>
      <line x1="${li}" x2="${breite - re}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="var(--linie)"${v === 1 ? ' stroke-dasharray="4 3"' : ""}/>`).join("");
    return `<svg class="lb-svg" viewBox="0 0 ${breite} ${hoehe}" role="img" aria-label="Wertverlauf der Regel gegen Körbe, Weltindex und Zufallsdepots">${yt}${ticks}${band}
      ${reihen.map(([r, f, w]) => (k[r] ? `<polyline points="${pfad(k[r])}" fill="none" stroke="${f}" stroke-width="${w}"/>` : "")).join("")}</svg>
      <div class="lb-legende klein"><span style="--c:var(--akzent)">Regel</span><span style="--c:var(--warn)">alle Titel der Körbe</span><span style="--c:var(--leise)">Weltindex</span><span class="band">90 % der Zufallsdepots</span></div>`;
  }

  /* ---------- Ansichten ---------- */
  function rueckrechnungBlock(b) {
    if (!b) return "";
    const zeile = (t, x) => (x ? `<tr><td>${t}</td><td class="num ${ton(x.rendite_pa)}">${pct(x.rendite_pa)}</td><td class="num minus">${pct(x.max_rueckgang, 0)}</td><td class="num">${zahl(x.schwankung) === null ? "–" : pct(x.schwankung, 0, false)}</td></tr>` : "");
    const z = b.zerlegung || {}, zu = b.zufall || {};
    return `<div class="karte"><h3 class="lb-h3">${esc(b.name)} <span class="klein leise">${datum(b.von)} bis ${datum(b.bis)}, ${esc(b.titel)} Titel in ${esc(b.koerbe)} Körben</span></h3>
      <p class="lb-urteil">${esc(b.urteil || "")}</p>${kurve(b.kurven)}
      <div class="lb-breit"><table class="twm-tab"><tr><th></th><th>pro Jahr</th><th>tiefster Rückgang</th><th>Schwankung</th></tr>
        ${zeile("Regel nach Kosten", b.strategie)}${zeile("Alle Titel der Körbe", b.korb)}${zeile("Weltindex", b.welt)}</table></div>
      <div class="zeile"><div>Zufallsdepots aus denselben Körben geschlagen</div><b class="num">${pct(b.anteil_zufall_geschlagen, 0, false)}</b></div>
      <div class="zeile"><div>Zufallsdepots, Median des Endwerts</div><b class="num">${zahl(zu.median) === null ? "–" : zu.median.toFixed(2)} <span class="klein leise">(5 bis 95 %: ${zahl(zu.p5) === null ? "–" : zu.p5.toFixed(2)} bis ${zahl(zu.p95) === null ? "–" : zu.p95.toFixed(2)})</span></b></div>
      ${zahl(z.gesamt) !== null ? `<div class="zeile"><div>Vorsprung auf den Weltindex<div class="klein leise">Körbe ${pct(z.koerbe, 0)} · Zeitpunkt ${pct(z.zeitpunkt, 0)} · Auswahl ${pct(z.auswahl, 0)}</div></div><b class="num ${ton(z.gesamt)}">${pct(z.gesamt, 0)}</b></div>` : ""}
      <div class="zeile"><div>Umschlag pro Jahr, Kosten je Handel</div><b class="num">${zahl(b.umschlag_pa) === null ? "–" : b.umschlag_pa.toFixed(1)}× · ${pct(b.kosten_seite, 2, false)}</b></div>
      ${b.letzte_wahl && (b.letzte_wahl.titel || []).length ? `<p class="klein leise">Letzte Wahl der Regel am ${datum(b.letzte_wahl.tag)}: ${esc(b.letzte_wahl.titel.join(", "))}.</p>` : ""}
      ${(b.grenzen || []).length ? `<details><summary class="klein">Grenzen dieser Rechnung</summary><ul class="klein">${b.grenzen.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></details>` : ""}</div>`;
  }
  function rueckrechnung(d) {
    const b = d.backtest || {};
    if (!b.kern && !b.breit) return `<div class="notiz">Noch keine Rückrechnung.</div>`;
    return `<p class="leise klein">Wie hätte die Regel des Radars (Kursfilter) als echtes Depot abgeschnitten: wöchentlich entschieden, am nächsten Tag gehandelt, mit Kosten und Mindesthaltedauer. Die Signale des KI-Schwarms lassen sich nicht ehrlich rückrechnen und werden nur vorwärts gemessen («Trefferquote»).</p>
      <div class="stapel">${rueckrechnungBlock(b.kern)}${rueckrechnungBlock(b.breit)}</div>`;
  }
  function wertung(d) {
    const w = d.wertung;
    if (!w) return `<div class="notiz">Noch keine Wertung.</div>`;
    const zelle = (h) => (!h || !h.gerichtet ? `<td class="num leise">${h && h.n ? "ohne Richtung" : "–"}</td>`
      : `<td class="num">${pct(h.trefferquote, 0, false)}<br><span class="klein leise">${h.treffer}/${h.gerichtet}${zahl(h.unsicher) !== null ? ` ±${Math.round(h.unsicher * 100)}` : ""}</span></td>`);
    const gruppen = {};
    for (const s of w.summen || []) (gruppen[s.quelle] = gruppen[s.quelle] || []).push(s);
    const k = w.kalibrierung;
    return `<p class="leise klein">${esc(w.signale)} Signale seit ${datum(w.seit)}. ${esc(w.hinweis || "")}</p>
      ${Object.entries(gruppen).map(([q, liste]) => `<h3 class="lb-h3">${esc(QUELLE[q] || q)}</h3><div class="karte lb-breit"><table class="twm-tab"><tr><th>Signal</th><th>1 Monat</th><th>3 Monate</th><th>6 Monate</th></tr>
        ${liste.map((s) => `<tr><td>${s.signal === "*" ? "<b>alle mit Richtung</b>" : esc(s.signal)}<br><span class="klein leise">${esc(s.n)} Signale</span></td>${zelle((s.h || {})["1M"])}${zelle((s.h || {})["3M"])}${zelle((s.h || {})["6M"])}</tr>`).join("")}</table></div>`).join("")}
      ${k && k.n ? `<h3 class="lb-h3">Stimmen die Wahrscheinlichkeiten des Schwarms?</h3><div class="karte">
        <p class="klein">Brier-Wert ${esc(k.brier)} (Würfeln: ${esc(k.brier_wuerfeln)}; tiefer ist besser), ${esc(k.n)} Szenarien ausgewertet.</p>
        ${(k.stufen || []).filter((s) => s.n).map((s) => `<div class="zeile"><div>gesagt ${s.von} bis ${s.bis} %<div class="klein leise">${s.n} Fälle</div></div><b class="num">${pct(s.gesagt, 0, false)} → ${pct(s.eingetroffen, 0, false)}</b></div>`).join("")}
        ${k.szenarien ? `<p class="klein leise">${Object.entries(k.szenarien).map(([n, x]) => `${esc(n)}: gesagt ${pct(x.gesagt, 0, false)}, eingetroffen ${pct(x.eingetroffen, 0, false)}`).join(" · ")}</p>` : ""}</div>` : ""}
      ${w.naechste_faelligkeit ? `<p class="klein leise lb-abstand">Nächste Signale werden am ${datum(w.naechste_faelligkeit)} fällig.</p>` : ""}`;
  }
  /* ---------- Entscheid-Bilanz: Was war der Rat der Entscheidvorlage wert? ---------- */
  function bilanzZeile(x) {
    const l = x.laufend || {}, [ak, at] = ART[x.art] || ["neutral", x.art];
    const status = x.befolgt_am ? `<span class="pill gut">befolgt ${datum(x.befolgt_am)}</span>` : x.richtung ? `<span class="pill neutral">nicht befolgt</span>` : "";
    const vergleich = x.vergleich === "cash" ? "Bargeld" : "Weltindex";
    const fristen = ["1M", "3M", "6M"].map((h) => { const e = (x.h || {})[h] || {}; return e.offen ? `${h.replace("M", " M.")}: ab ${datum(e.faellig)}` : `${h.replace("M", " M.")}: <b class="${ton(e.wert_chf)}">${chf(e.wert_chf)}</b>`; }).join(" · ");
    const wert = !x.richtung ? `<span class="klein leise">ohne Richtung</span>` : l.start ? `<span class="klein leise">ab morgen</span>` : `<b class="num ${ton(l.wert_chf)}">${chf(l.wert_chf)}</b>`;
    return `<div class="karte lb-rat">
      <div class="zeile" style="padding-top:0"><div><b>${esc(x.name)}</b> <span class="pill ${ak}">${esc(at)}</span>${x.cfd ? ' <span class="pill neutral">CFD</span>' : ""}
        <div class="klein leise">Rat vom ${datum(x.datum)}${x.offen ? ", gilt noch" : x.zurueckgezogen ? `, bis ${datum(x.zurueckgezogen)}` : ""} · ${status}</div></div>${wert}</div>
      ${x.richtung ? `<div class="klein num">Titel ${punkte(l.titel_pct)} · ${vergleich} ${punkte(l.vergleich_pct)}${l.finanzierung_chf ? ` · Finanzierung gespart ${chf(l.finanzierung_chf, false)}` : ""} · Kosten ${chf(l.kosten_chf, false)} · ${esc(l.tage)} Tage${l.fx_fehlt ? " · ohne Devisenkurs" : ""}</div>
      <div class="klein leise">${fristen}</div>` : `<div class="klein">Titel seit dem Rat ${punkte(l.titel_pct)} (in Franken).</div>`}
      ${x.grund ? `<p class="klein leise lb-abstand">${esc(x.grund)}</p>` : ""}</div>`;
  }
  function bilanz(d) {
    const b = d.bilanz;
    if (!b) return `<div class="notiz">Die Entscheid-Bilanz wird mit dem nächsten Lauf gerechnet.</div>`;
    const s = b.summe || {}, l = s.laufend || {}, bf = s.befolgt || {}, nb = s.nicht_befolgt || {}, f = s.fest || {};
    const raete = (b.raete || []).slice().sort((a, c) => String(c.datum).localeCompare(String(a.datum)) || String(a.name).localeCompare(String(c.name)));
    const kachel = (t, wert, tn, text) => `<div class="karte kachel"><span class="leise klein">${t}</span><b class="num ${tn}">${wert}</b><span class="klein leise">${text}</span></div>`;
    const betrag = (x) => chf(Math.abs(x), false);
    return `<p class="leise klein">Jeder Vorschlag der Entscheidvorlage wird am ersten Tag festgehalten. Danach rechnet das Labor jeden Abend, was Befolgen gegenüber Nichtstun gebracht hätte, in Franken, bis sechs Monate nach dem Rat. Positiv heisst: der Rat lag richtig.</p>
      <div class="notiz">${esc(b.text)}</div>
      <div class="kacheln lb-abstand">${kachel("Wert aller Ratschläge", l.n ? chf(l.wert_chf) : "–", ton(l.wert_chf), l.n ? `Befolgen minus Halten, ${esc(l.richtig)} von ${esc(l.n)} richtig` : "noch kein Kursverlauf")}
        ${kachel(`Befolgt (${esc(bf.n || 0)})`, bf.n ? betrag(bf.wert_chf) : "–", ton(bf.wert_chf), bf.n ? (bf.wert_chf >= 0 ? "hat dir das Befolgen gebracht" : "hat dich das Befolgen gekostet") : "noch keiner befolgt")}
        ${kachel(`Nicht befolgt (${esc(nb.n || 0)})`, nb.n ? betrag(nb.wert_chf) : "–", ton(-(nb.wert_chf || 0)), nb.n ? (nb.wert_chf > 0 ? "hat dich das Halten gekostet" : "hat dir das Halten gebracht") : "alle befolgt")}</div>
      <h3 class="lb-h3">Nach festen Fristen</h3><div class="karte lb-breit"><table class="twm-tab"><tr><th></th><th>1 Monat</th><th>3 Monate</th><th>6 Monate</th></tr>
        <tr><td>Wert</td>${["1M", "3M", "6M"].map((h) => `<td class="num ${ton((f[h] || {}).wert_chf)}">${(f[h] || {}).n ? chf(f[h].wert_chf) : "–"}</td>`).join("")}</tr>
        <tr><td>richtig</td>${["1M", "3M", "6M"].map((h) => `<td class="num">${(f[h] || {}).n ? `${f[h].richtig}/${f[h].n}` : "–"}</td>`).join("")}</tr></table>
        ${b.naechste_faelligkeit ? `<p class="klein leise" style="margin:8px 0 0">Nächste feste Frist am ${datum(b.naechste_faelligkeit)}.</p>` : ""}</div>
      <h3 class="lb-h3">Ratschläge</h3>${raete.length ? `<div class="stapel">${raete.map(bilanzZeile).join("")}</div>` : `<div class="notiz">Noch kein Rat festgehalten.</div>`}
      ${(b.methode || []).length ? `<details class="karte klapp lb-abstand"><summary>So rechnet die Bilanz</summary><ul class="klein">${b.methode.map((m) => `<li>${esc(m)}</li>`).join("")}</ul></details>` : ""}`;
  }
  function coach(d) {
    const c = d.coach;
    if (!c) return `<div class="notiz">Noch keine Auswertung deiner Trades.</div>`;
    const k = c.kennzahlen || {};
    return `<p class="leise klein">${esc(c.trades)} Trades bis ${datum(c.trades_bis)}. ${esc(c.hinweis || "")}</p>
      <div class="kacheln"><div class="karte kachel"><span class="leise klein">Abgeschlossen im Plus</span><b class="num">${pct(k.trefferquote, 0, false)}</b><span class="klein leise">${esc(k.abgeschlossen)} von ${esc(k.positionen)} Positionen</span></div>
        <div class="karte kachel"><span class="leise klein">Gewinner im Mittel</span><b class="num plus">${pct(k.gewinn_mittel, 0)}</b><span class="klein leise">${esc(k.tage_gewinner)} Tage gehalten</span></div>
        <div class="karte kachel"><span class="leise klein">Verlierer im Mittel</span><b class="num minus">${pct(k.verlust_mittel, 0)}</b><span class="klein leise">${esc(k.tage_verlierer)} Tage gehalten</span></div></div>
      ${(c.muster || []).length ? `<h3 class="lb-h3">Deine Muster</h3><div class="stapel">${c.muster.map((m) => `<div class="karte${m.id === c.teuerstes ? " lb-teuer" : ""}">
        <div class="zeile" style="padding-top:0"><div><b>${esc(m.titel)}</b>${m.id === c.teuerstes ? ' <span class="pill krit">teuerstes Muster</span>' : ""}</div><b class="num ${ton(m.kosten_pct)}">${punkte(m.kosten_pct, 0)}</b></div>
        <p class="klein">${esc(m.text)}</p><div class="notiz"><b>Regel:</b> ${esc(m.regel)}</div>
        ${(m.beispiele || []).length ? `<p class="klein leise lb-abstand">${m.beispiele.map((b) => `${esc(b.name)} (${esc(b.text)})`).join(" · ")}</p>` : ""}</div>`).join("")}</div>` : `<div class="notiz">Kein Muster auffällig.</div>`}`;
  }
  function regeln(d) {
    const r = d.regeln;
    if (!r) return `<div class="notiz">Der Regel-Wächter hat noch nicht geprüft.</div>`;
    return `<p class="leise klein">Stand ${datum(r.stand)}, Regeln gelten seit ${datum(r.regeln_seit)}. ${esc(r.zusammenfassung || "")}</p>
      <div class="karte">${(r.pruefungen || []).map((p) => `<div class="zeile"><div><b>${esc(p.titel)}</b><div class="klein leise">${esc(p.regel)}</div><div class="klein">${esc(p.text)}</div>
        ${(p.faelle || []).map((f) => `<div class="klein ${f.stufe === "verstoss" ? "minus" : ""}">• ${esc(f.name)}: ${esc(f.text)}</div>`).join("")}
        ${(p.bestand || []).length ? `<details><summary class="klein leise">${p.bestand.length} ältere Fälle vor dem Stichtag</summary>${p.bestand.map((f) => `<div class="klein leise">• ${esc(f.name)}: ${esc(f.text)}</div>`).join("")}</details>` : ""}</div>
        ${statusPill(p.status)}</div>`).join("")}</div>`;
  }
  function journal(d) {
    const j = d.journal;
    if (!j || !(j.eintraege || []).length) return `<div class="notiz">Noch keine Journal-Einträge. Halte Entscheide im Journal fest: Das Labor gleicht sie nach dem Horizont mit dem echten Verlauf ab.</div>`;
    const b = j.bilanz || {};
    return `${b.text ? `<div class="notiz">${esc(b.text)} ${esc(b.abgeglichen)} von ${esc(b.eintraege)} Einträgen abgeglichen, ${esc(b.eingetroffen)} eingetroffen, Richtung ${esc(b.richtung_stimmte)}-mal richtig.${b.naechster_abgleich ? ` Nächster Abgleich am ${datum(b.naechster_abgleich)}.` : ""}</div>` : ""}
      <div class="stapel lb-abstand">${j.eintraege.map((e) => { const a = e.abgleich, z = e.zwischenstand; return `<div class="karte">
        <div class="zeile" style="padding-top:0"><div><b>${esc(e.name)}</b> <span class="klein leise">${esc(e.aktion)} am ${datum(e.datum)}</span></div>
          ${a ? `<span class="pill ${a.urteil === "eingetroffen" ? "gut" : "warn"}">${esc(a.urteil)}</span>` : `<span class="pill neutral">offen bis ${datum(e.faellig)}</span>`}</div>
        <p class="klein">${esc(e.text)}</p>
        <div class="klein leise">Erwartet ${punkte(e.erwartung_pct)} in ${esc(e.horizont_tage)} Tagen${e.erwartung_quelle ? ` (${esc(e.erwartung_quelle)})` : ""}</div>
        ${a ? `<div class="klein">${esc(a.text)}</div>` : z ? `<div class="klein">Zwischenstand nach ${esc(z.tage)} Tagen: ${punkte(z.rendite_pct)} (Weltindex ${punkte(z.welt_pct)})</div>` : ""}</div>`; }).join("")}</div>`;
  }
  function ueberblick(d) {
    const kern = (d.backtest || {}).kern, w = d.wertung, c = d.coach, r = d.regeln, j = d.journal;
    const kand = ((w && w.summen) || []).find((s) => s.quelle === "radar" && s.signal === "Kandidat"), h6 = kand && (kand.h || {})["6M"];
    const teuer = c && (c.muster || []).find((m) => m.id === c.teuerstes);
    const karte = (u, t, wert, text, tn = "") => `<button class="karte menue" data-geh="m-labor-${u}"><h3>${esc(t)} ${wert ? `<span class="pill ${tn || "neutral"}">${wert}</span>` : ""} <span style="color:var(--akzent)">›</span></h3><span class="leise klein">${text}</span></button>`;
    const bt = (d.betrieb || []).filter((s) => !s.ok), bl = d.bilanz && (d.bilanz.summe || {}).laufend;
    return `<div class="stapel">
      ${karte("bilanz", "Entscheid-Bilanz", bl && bl.n ? chf(bl.wert_chf) : "", d.bilanz ? esc(d.bilanz.text) : "Was der Rat der Entscheidvorlage wert war, in Franken", bl && bl.n ? (bl.wert_chf > 0 ? "gut" : "warn") : "")}
      ${karte("rueckrechnung", "Rückrechnung", kern ? pct(kern.anteil_zufall_geschlagen, 0, false) + " Zufall geschlagen" : "", kern ? esc(kern.urteil) : "Noch nicht gerechnet", kern && kern.anteil_zufall_geschlagen >= 0.8 ? "gut" : "warn")}
      ${karte("wertung", "Trefferquote der Signale", h6 && h6.gerichtet ? pct(h6.trefferquote, 0, false) + " nach 6 M." : "", w ? `${esc(w.signale)} Signale seit ${datum(w.seit)} festgehalten` : "Noch keine Wertung")}
      ${karte("coach", "Coach", teuer ? punkte(teuer.kosten_pct, 0) : "", teuer ? `Teuerstes Muster: ${esc(teuer.titel)}` : c ? "Kein Muster auffällig" : "Noch keine Auswertung", teuer ? "krit" : "")}
      ${karte("regeln", "Regel-Wächter", r ? (r.ampel === "verstoss" ? "Verstoss" : r.ampel === "warnung" ? "Achtung" : "alles eingehalten") : "", r ? esc(r.zusammenfassung || "") : "Noch nicht geprüft", r && r.ampel === "verstoss" ? "krit" : r && r.ampel === "warnung" ? "warn" : "gut")}
      ${karte("journal", "Journal-Abgleich", j && j.bilanz ? `${esc(j.bilanz.abgeglichen)}/${esc(j.bilanz.eintraege)}` : "", j && j.bilanz && j.bilanz.text ? esc(j.bilanz.text) : "Entscheide festhalten und später abgleichen")}
    </div>${bt.length ? `<div class="notiz lb-abstand">Im letzten Lauf hat nicht alles geklappt: ${esc(bt.map((s) => s.name).join(", "))}.</div>` : ""}`;
  }

  function html(d, unter, kopf) {
    kopf = kopf || "";
    if (!d || !d.stand) return `${kopf}<div class="notiz">Das Labor hat noch nicht gerechnet. Der Workflow «Labor» füllt diese Ansicht werktags nach dem Tageslauf.</div>`;
    const teile = { bilanz, rueckrechnung, wertung, coach, regeln, journal };
    const nav = `<div class="chips">${UNTER.map(([id, t]) => `<button class="chip${unter === id ? " twm-aktiv" : ""}" data-geh="m-labor-${id}">${t}</button>`).join("")}</div>`;
    return `${kopf}<p class="klein leise">Stand ${datum(d.stand)}, Kurse bis ${datum(d.kurse_bis)}.</p>${d.demo ? `<div class="notiz">Beispieldaten: Titel und Zahlen sind erfunden.</div>` : ""}
      ${nav}${unter && teile[unter] ? teile[unter](d) : ueberblick(d)}`;
  }

  const api = { DATEI, html, kurve, chf };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  if (!wurzel.TWM) return;
  wurzel.TWM.modul("labor", {
    render(el, k, unter) {
      const titel = unter ? (UNTER.find(([id]) => id === unter) || [, "Labor"])[1] : "Labor";
      el.innerHTML = html(k.dateien[DATEI], unter, k.kopf(titel));
    },
    kachel(k) {
      const d = k.dateien[DATEI];
      if (!d || !d.stand) return { wert: "", text: "Noch kein Lauf" };
      const r = d.regeln || {}, kern = (d.backtest || {}).kern, bl = d.bilanz && (d.bilanz.summe || {}).laufend;
      return { wert: r.ampel === "verstoss" ? "Regel verletzt" : "Regeln ok", ton: r.ampel === "verstoss" ? "krit" : "gut",
        text: bl && bl.n ? `Entscheid-Bilanz: ${chf(bl.wert_chf)}, ${bl.richtig} von ${bl.n} Ratschlägen richtig`
          : kern ? `Rückrechnung: ${pct(kern.anteil_zufall_geschlagen, 0, false)} der Zufallsdepots geschlagen` : "Rückrechnung, Trefferquote, Coach" };
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
