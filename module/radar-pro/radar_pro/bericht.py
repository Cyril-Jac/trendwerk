"""Setzt das Ergebnis zusammen: Landkarte, Rangliste, Kandidatenkarten mit Kurzbegründung, Szenarien und Aussenrisiken, Depot-Plätze."""
import datetime as dt
from . import SCHEMA, VERSION
from .basis import parameter, datum, pct, chf, tag
from .screener import TEIL_TEXT, depot_bild, rangliste, auswahl
from .szenarien import risiko_stand, szenarien
from .trends import landkarte

METHODIK = [
    "Trends: Themen des Radars, Vorschläge des Scouts, Katalog und Recherche des Laufs. Ein Thema braucht einen langfristigen Treiber und "
    "Titel aus der ganzen Wertschöpfungskette, nicht nur aus einem Sektor.",
    "Stärke (0 bis 100): Vorsprung der Titel zum Weltindex über zwölf Monate (40 %), Breite (30 %), letzter Monat (15 %), Gewinnrevisionen (15 %).",
    "Reife aus dem Kursbild: früh, Aufbau, reif, überhitzt, abkühlend. Abkühlende und schwache Trends liefern keine Kandidaten.",
    "Rangliste je Trend nach erwartetem Mehrertrag über sechs Monate nach Saxo-Kosten (Kommission mit Mindestgebühr, Stempel, Währungswechsel).",
    "Höchstens 1 bis 2 Titel pro Trend, Mindesthaltedauer 6 Monate, nur Aktien. Ein neuer Titel verdrängt einen bestehenden nur, wenn dessen "
    "Haltedauer erfüllt ist und der Vorsprung die Tauschkosten plus Puffer übersteigt.",
    "Erwartung in drei Szenarien (25/50/25 %): Mitte ist die eigene Grunderwartung, die Spanne die eigene Schwankung des Titels. "
    "Kursziele von Analysten fliessen nirgends ein.",
    "Aussenrisiken (Politik, Schlüsselpersonen) tragen die Wahrscheinlichkeit des verknüpften Prognosemarkts (Polymarket, nur lesen); "
    "ohne Markt steht «eigene Schätzung» dabei.",
]


def _risiken(sym, trend, steckbriefe, maerkte, heute):
    eigene = next((b.get("aussenrisiken") or [] for b in steckbriefe or [] if b.get("sym") == sym), None)
    if eigene:
        return [{**risiko_stand(r, maerkte, heute), "herkunft": "Steckbrief des Titels"} for r in eigene]
    out = []
    for r in trend.get("aussenrisiken") or []:
        s = risiko_stand(r, maerkte, heute)
        s["herkunft"] = f"vom Trend übernommen ({'Steckbrief ' + r['aus_steckbrief'] if r.get('aus_steckbrief') else 'Recherche'}), Wirkung für diesen Titel ungeprüft"
        out.append(s)
    return out


def begruendung(k, trend, sz):
    """Kurzbegründung in ganzen Sätzen, nur aus Zahlen des Systems."""
    r = trend["reife"] or {}
    s = [f"{trend['name']}: Stärke {trend['staerke']} von 100, Reife «{r.get('stufe')}» ({r.get('text')})."]
    s.append(f"Rolle in der Kette: {k['rolle']}" if k.get("rolle") else "Rolle in der Wertschöpfungskette: noch nicht recherchiert.")
    stark = sorted(((v, n) for n, v in (k.get("teile") or {}).items() if v >= 0.2), reverse=True)[:2]
    schwach = sorted((v, n) for n, v in (k.get("teile") or {}).items() if v <= -0.2)[:1]
    if stark:
        s.append("Dafür spricht: " + " und ".join(f"{TEIL_TEXT.get(n, n)} (Teilnote {v:+.1f})" for v, n in stark)
                 + (f"; dagegen: {TEIL_TEXT.get(schwach[0][1], schwach[0][1])} (Teilnote {schwach[0][0]:+.1f})".replace("-", "−") if schwach else "")
                 + ". Teilnoten reichen von −1 bis +1.")
    s.append(f"Eigene Erwartung {pct(k['erwartung_pct'])} in sechs Monaten gegen {pct(k['drift_pct'])} für den Markt ({k['erwartung_quelle']}); "
             f"nach {k['kosten_pct']:.2f} % Kosten für Kauf und Verkauf bleiben {k['netto_pct']:+.1f} Punkte Mehrertrag.")
    if sz:
        z = sz["szenarien"]
        s.append(f"Spanne: {pct(z['schlecht']['rendite_pct'], 0)} bis {pct(z['gut']['rendite_pct'], 0)}"
                 + (f"; grösstes Aussenrisiko: {sz['groesstes_risiko']}" if sz.get("groesstes_risiko") else "") + ".")
    s.append(k["platz"]["text"][0].upper() + k["platz"]["text"][1:] + ".")
    return s


def bauen(data, trichter=None, scout=None, steckbriefe=None, recherche=None, katalog=None, maerkte=None, einstellungen=None, heute=None, quellen=None):
    """Hauptfunktion ohne Netz: alle Eingaben als Python-Objekte, Rückgabe ist der Inhalt von radar_pro.json."""
    heute = heute or dt.date.today()
    p = parameter(einstellungen)
    trends, pool = landkarte(data, scout, katalog, recherche, trichter, steckbriefe)
    depot = depot_bild(data, pool, p, heute)
    zeilen = rangliste(trends, pool, data, depot, p)
    kandidaten, abgelehnt = auswahl(trends, zeilen, depot, data, p, heute)
    je_trend = {t["id"]: t for t in trends}
    hat_brief = {b["sym"]: b.get("stand") for b in steckbriefe or [] if b.get("sym")}
    notiz = {x.get("sym"): x for x in (recherche or {}).get("titel") or [] if isinstance(x, dict)}
    offen = []
    for k in kandidaten:
        t = je_trend[k["trend_id"]]
        k["aussenrisiken"] = _risiken(k["sym"], t, steckbriefe, maerkte, heute)
        sz = szenarien(k.get("kurs"), k["erwartung_pct"], k.get("vol"), k["aussenrisiken"], k.get("cur"))
        k["erwartung"] = sz
        k["begruendung"] = begruendung(k, t, sz)
        k["steckbrief_stand"] = hat_brief.get(k["sym"])
        if notiz.get(k["sym"]):
            k["recherche"] = {x: notiz[k["sym"]].get(x) for x in ("stand", "kurz", "trendbezug", "gegenthese", "quellen") if notiz[k["sym"]].get(x)}
        if not k["steckbrief_stand"] and not k.get("recherche"):
            offen.append({"art": "titel", "sym": k["sym"], "name": k["name"], "trend": t["name"], "grund": "Kandidat ohne Steckbrief: gründliche Recherche steht aus"})
        k["platz_im_depot"] = k["platz"]["art"]
    for t in trends:
        alt = datum(t["beleg_stand"])
        if t["n_titel"] and (alt is None or (heute - alt).days > 30):
            offen.append({"art": "trend", "trend_id": t["id"], "trend": t["name"],
                          "grund": "keine Belege mit Quelle und Datum" if alt is None else f"jüngster Beleg vom {tag(t['beleg_stand'])}, älter als 30 Tage"})
        t["kandidaten"] = [k["sym"] for k in kandidaten if k["trend_id"] == t["id"]]
    tausch = [{"neu": k["sym"], "neu_name": k["name"], **{x: k["platz"][x] for x in ("verdraengt", "verdraengt_name", "vorsprung_pct", "tauschkosten_pct", "text")}}
              for k in kandidaten if k["platz"]["art"] == "tausch"]
    depot["tausch"] = tausch
    depot["gesperrt"] = sum(b["gesperrt"] for b in depot["belegung"])
    n_wahl = sum(z["waehlbar"] for z in zeilen)
    return {"schema": SCHEMA, "version": VERSION, "stand": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(), "tag": str(heute),
            "quellen": quellen or {}, "parameter": p, "trends": trends, "rangliste": zeilen, "kandidaten": kandidaten, "abgelehnt": abgelehnt,
            "depot_plaetze": depot, "recherche_offen": offen, "methodik": METHODIK,
            "kurz": f"{len(trends)} Trends, {len(zeilen)} Titel in der Rangliste, {n_wahl} bestehen die Gebührenbedingung, {len(kandidaten)} Kandidaten "
                    f"({sum(k['platz']['art'] == 'frei' for k in kandidaten)} mit freiem Platz, {len(tausch)} als Tausch), {depot['frei']} von {depot['plaetze']} Plätzen frei"}
