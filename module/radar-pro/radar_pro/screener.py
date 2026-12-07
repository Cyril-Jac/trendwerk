"""Screener über den Trichter: Rangliste je Trend, Gebührenbedingung, Depot-Plätze, Verdrängung und Überschneidung mit dem Depot.
Regeln: höchstens 1 bis 2 Titel pro Trend, Mindesthaltedauer 6 Monate, nur Aktien (keine CFDs, kein Hebel)."""
import datetime as dt
import math
from . import kosten as ko
from .basis import zahl, datum, pct, chf, tag
from .szenarien import grunderwartung

SPERR_SIGNALE = ("Kein Einstieg", "These gebrochen", "Verkaufen")
TEIL_TEXT = {"trend": "Kurstrend", "revision": "Gewinnrevisionen", "ueberraschung": "Quartalsüberraschungen", "wachstum": "Umsatzwachstum",
             "bewertung": "Bewertung", "insider": "Insider"}


def depot_bild(data, pool, p, heute):
    """Plätze im Depot. Kapital = Aktienpositionen plus Kasse; CFD-Positionen belegen keinen Platz und werden nur ausgewiesen."""
    d = (data or {}).get("depot") or {}
    fx, kost = (data or {}).get("fx") or {}, (data or {}).get("kosten")
    alle = [x for x in d.get("positionen") or [] if x.get("sym")]
    aktien, cfd = [x for x in alle if not x.get("cfd")], [x for x in alle if x.get("cfd")]
    kasse = zahl(d.get("kasse_chf"), zahl((data or {}).get("cash_chf"), 0.0))
    kapital = sum(zahl(x.get("wert_chf"), 0.0) for x in aktien) + max(kasse, 0.0)
    hergeleitet = max(ko.mindestgroesse_chf(c, kost, fx, p["mindestgebuehr_aufschlag_pct"]) for c in ("CHF", "EUR", "USD"))
    mindest = p["min_position_chf"] or hergeleitet
    plaetze = int(max(1, min(p["max_plaetze"], math.floor(kapital / mindest)))) if kapital > 0 else 0
    groesse = kapital / plaetze if plaetze else 0.0
    belegung = []
    for x in aktien:
        g = grunderwartung(x["sym"], {**(pool.get(x["sym"]) or {}), **x}, data, p) or {}
        seit, frei = datum(x.get("seit")), datum(x.get("frei_ab"))
        if seit:
            frist = seit + dt.timedelta(days=p["haltedauer_tage"])
            frei = max(frei, frist) if frei else frist
        belegung.append({"sym": x["sym"], "name": x.get("name") or x["sym"], "cur": x.get("cur"), "wert_chf": zahl(x.get("wert_chf")),
                         "anteil": round(zahl(x.get("wert_chf"), 0.0) / kapital, 3) if kapital else None, "seit": str(seit) if seit else None,
                         "frei_ab": str(frei) if frei else None, "gesperrt": bool(frei and frei > heute) or (seit is None and frei is None),
                         "erwartung_pct": g.get("e"), "signal": g.get("signal"), "trends": []})
    return {"kapital_chf": round(kapital, 2), "kasse_chf": round(kasse, 2), "plaetze": plaetze, "belegt": len(aktien),
            "frei": max(0, plaetze - len(aktien)), "ueberbelegt": max(0, len(aktien) - plaetze), "positionsgroesse_chf": round(groesse, 2),
            "min_position_chf": round(mindest, 2), "min_position_quelle": "Einstellung" if p["min_position_chf"] else "aus den Saxo-Kosten hergeleitet",
            "belegung": belegung, "cfd": [{"sym": x["sym"], "name": x.get("name") or x["sym"]} for x in cfd],
            "text": f"{plaetze} Plätze zu je rund {chf(groesse)}: kleinere Positionen als {chf(mindest)} lohnen sich wegen der Gebühren nicht."
            if plaetze else "kein Kapital für Aktienpositionen erkannt"}


def zeile(sym, t_eintrag, trend, pool, data, depot, p):
    """Eine Zeile der Rangliste: Erwartung, Kosten, Netto-Mehrertrag und alle Gründe, die gegen einen Einstieg sprechen."""
    x = pool.get(sym) or {}
    fx, kost, cur = (data or {}).get("fx") or {}, (data or {}).get("kosten"), x.get("cur")
    g = grunderwartung(sym, x, data, p)
    im_depot = any(b["sym"] == sym for b in depot["belegung"])
    aus = []
    z = {"sym": sym, "name": t_eintrag.get("name") or x.get("name") or sym, "trend_id": trend["id"], "trend": trend["name"], "rolle": t_eintrag.get("rolle"),
         "zuordnung": t_eintrag.get("zuordnung"), "cur": cur, "kurs": x.get("kurs"), "mom": x.get("mom"), "r6m": x.get("r6m"), "vol": x.get("vol"),
         "vom_hoch": x.get("vom_hoch"), "im_depot": im_depot, "trichter": x.get("trichter_stufe"), "trichter_punkte": x.get("punkte"),
         "gruende": x.get("gruende") or [], "spark": x.get("spark"), "zahlen_naechste": x.get("zahlen_naechste")}
    if not g or not x:
        z.update({"punkte": None, "erwartung_pct": None, "netto_pct": None, "gebuehr_ok": False, "waehlbar": False,
                  "ausschluss": ["keine Kursdaten oder Kennzahlen im Gedächtnis"]})
        return z
    note = g.get("note")
    k = ko.pruefung(g["e"], g["drift"], depot["positionsgroesse_chf"] or 1.0, cur, kost, fx, p["kostenanteil_max"], p["min_netto_pct"])
    mind = ko.mindestgroesse_chf(cur, kost, fx, p["mindestgebuehr_aufschlag_pct"])
    aus += k["gruende"]
    if depot["positionsgroesse_chf"] and mind > depot["positionsgroesse_chf"] * 1.001:
        aus.append(f"Mindestgrösse in {ko.waehrung(cur)} wäre {chf(mind)}, ein Platz fasst {chf(depot['positionsgroesse_chf'])}")
    if zahl(x.get("vol"), 0) > p["lotterie_vol"]:
        aus.append(f"Lotterie-Aktie ({x['vol'] * 100:.0f} % Jahresschwankung)")
    if zahl(x.get("vom_hoch"), 0) < p["max_unter_hoch"]:
        aus.append(f"{abs(x['vom_hoch']) * 100:.0f} % unter dem Jahreshoch: Trend gebrochen")
    if g.get("signal") in SPERR_SIGNALE:
        aus.append(f"Signal «{g['signal']}» aus dem Steckbrief")
    if zahl(x.get("vol")) is None:
        aus.append("keine Schwankung bekannt, Szenarien nicht rechenbar")
    z.update({"punkte": round(50 + 50 * note) if note is not None else x.get("punkte"), "teile": g.get("teile") or {}, "erwartung_pct": round(g["e"], 2),
              "erwartung_quelle": g["quelle"], "drift_pct": g["drift"], "signal": g.get("signal"), "mehrertrag_pct": k["mehrertrag_pct"],
              "kosten_pct": k["kosten_pct"], "kosten_chf": k["kosten_chf"], "netto_pct": k["netto_pct"], "gebuehr_ok": k["ok"],
              "mindestgroesse_chf": round(mind), "ausschluss": aus, "waehlbar": not aus and not im_depot})
    return z


def rangliste(trends, pool, data, depot, p):
    """Rangliste je Trend: wählbare Titel zuerst, dann nach Mehrertrag nach Kosten. Ein Titel in mehreren Trends erscheint in jedem."""
    zeilen = []
    for t in trends:
        zs = [zeile(e["sym"], e, t, pool, data, depot, p) for e in t["titel"]]
        zs.sort(key=lambda z: (not z["waehlbar"], -(z["netto_pct"] if z["netto_pct"] is not None else -999), z["sym"]))
        for i, z in enumerate(zs, 1):
            z["rang_im_trend"] = i
        t["rangliste"] = [z["sym"] for z in zs]
        zeilen += zs
        for b in depot["belegung"]:
            if any(e["sym"] == b["sym"] for e in t["titel"]) and t["id"] not in b["trends"]:
                b["trends"].append(t["id"])
    return zeilen


def ueberschneidung(z, trends_je_sym, depot):
    """Was der Kandidat mit dem Depot gemeinsam hat: gleicher Trend, gleiche Handelswährung."""
    eigene = set(trends_je_sym.get(z["sym"], []))
    gleiche = [b for b in depot["belegung"] if eigene & set(b["trends"])]
    cur = [b for b in depot["belegung"] if b.get("cur") == z.get("cur")]
    a_trend, a_cur = sum(b["anteil"] or 0 for b in gleiche), sum(b["anteil"] or 0 for b in cur)
    if gleiche:
        text = f"{len(gleiche)} Depot-Titel im selben Trend ({', '.join(b['name'] for b in gleiche)}), zusammen {a_trend:.0%} des Aktienkapitals"
    else:
        text = "kein Depot-Titel im selben Trend: der Kandidat bringt ein neues Thema"
    return {"im_trend": [b["sym"] for b in gleiche], "anteil_trend": round(a_trend, 3), "anteil_waehrung": round(a_cur, 3),
            "waehrung": z.get("cur"), "stufe": "hoch" if len(gleiche) >= 2 or a_trend >= 0.35 else "mittel" if gleiche else "keine", "text": text}


def auswahl(trends, zeilen, depot, data, p, heute):
    """Kandidaten mit Platz: frei, Tausch gegen einen bestehenden Titel oder Warteliste, jeweils mit Begründung."""
    fx, kost = (data or {}).get("fx") or {}, (data or {}).get("kosten")
    trends_je_sym = {}
    for t in sorted(trends, key=lambda t: -(t["staerke"] or 0)):
        for e in t["titel"]:
            trends_je_sym.setdefault(e["sym"], []).append(t["id"])
    je_trend = {t["id"]: t for t in trends}
    belegt = {t["id"]: [b for b in depot["belegung"] if t["id"] in b["trends"]] for t in trends}
    vor, gesehen, abgelehnt = [], set(), []
    for t in trends:
        gruende = []
        if (t["staerke"] or 0) < p["min_staerke"]:
            gruende.append(f"Stärke {t['staerke']} unter {p['min_staerke']:.0f}")
        if (t["reife"] or {}).get("stufe") == "abkühlend":
            gruende.append("Trend kühlt ab")
        frei_im_trend, genommen = p["max_je_trend"] - len(belegt[t["id"]]), 0
        t["plaetze_im_trend"] = {"max": p["max_je_trend"], "belegt": len(belegt[t["id"]]), "frei": max(0, frei_im_trend)}
        if gruende:
            t["kein_kandidat"] = "; ".join(gruende)
            continue
        for z in (z for z in zeilen if z["trend_id"] == t["id"] and z["waehlbar"]):
            if z["sym"] in gesehen or trends_je_sym[z["sym"]][0] != t["id"]:
                continue   # ein Titel zählt nur in seinem stärksten Trend
            hat_schon = len(belegt[t["id"]]) + genommen
            nur_gegen = [b["sym"] for b in belegt[t["id"]]] if frei_im_trend <= 0 else None
            if hat_schon >= 1 and z["netto_pct"] < p["zweiter_titel_vorsprung"]:
                # als zweiter Titel zu schwach: er kommt nur als Ersatz für einen Depot-Titel desselben Trends in Frage
                if genommen or not belegt[t["id"]]:
                    abgelehnt.append({"sym": z["sym"], "trend": t["name"], "grund": f"zweiter Titel im Trend bräuchte "
                                      f"{p['zweiter_titel_vorsprung']:.1f} Punkte Mehrertrag nach Kosten, hat {z['netto_pct']:+.1f}"})
                    break
                nur_gegen = [b["sym"] for b in belegt[t["id"]]]
            if genommen >= max(frei_im_trend, 1):
                break
            vor.append({**z, "nur_gegen": nur_gegen})
            gesehen.add(z["sym"])
            genommen += 1
    vor.sort(key=lambda z: -z["netto_pct"])
    frei, verdraengt, kandidaten = depot["frei"], set(), []
    for z in vor:
        platz = None
        if frei > 0 and not z["nur_gegen"]:
            frei -= 1
            platz = {"art": "frei", "text": f"freier Platz: Einstieg mit rund {chf(depot['positionsgroesse_chf'])} möglich"}
        else:
            wahl = [b for b in depot["belegung"] if b["sym"] not in verdraengt and b["erwartung_pct"] is not None
                    and (not z["nur_gegen"] or b["sym"] in z["nur_gegen"])]
            offen = sorted((b for b in wahl if not b["gesperrt"]), key=lambda b: (b["signal"] not in SPERR_SIGNALE, b["erwartung_pct"]))
            warum_voll = (f"nur als Ersatz im selben Trend ({len(z['nur_gegen'])} Titel im Depot)" if z["nur_gegen"] else "kein Platz frei")
            if offen:
                b = offen[0]
                tk = ko.tausch_pct(depot["positionsgroesse_chf"] or 1.0, b.get("cur"), z.get("cur"), kost, fx)
                vorsprung, noetig = z["erwartung_pct"] - b["erwartung_pct"], tk + p["tausch_puffer_pct"]
                if vorsprung >= noetig or b["signal"] in SPERR_SIGNALE:
                    verdraengt.add(b["sym"])
                    platz = {"art": "tausch", "verdraengt": b["sym"], "verdraengt_name": b["name"], "vorsprung_pct": round(vorsprung, 2),
                             "tauschkosten_pct": round(tk, 2), "noetig_pct": round(noetig, 2),
                             "text": f"{warum_voll}: würde {b['name']} verdrängen. Erwartung {pct(z['erwartung_pct'])} gegen {pct(b['erwartung_pct'])}, "
                             f"Vorsprung {vorsprung:.1f} Punkte bei {tk:.2f} % Tauschkosten und {p['tausch_puffer_pct']:.0f} Punkten Puffer"
                             + (f"; {b['name']} steht ohnehin auf «{b['signal']}»" if b["signal"] in SPERR_SIGNALE else "")
                             + f". {b['name']} ist seit {tag(b['frei_ab'])} frei (Haltedauer erfüllt)"}
                else:
                    platz = {"art": "warteliste", "gegen": b["sym"], "vorsprung_pct": round(vorsprung, 2), "noetig_pct": round(noetig, 2),
                             "text": f"{warum_voll}: schwächster freier Titel ist {b['name']} ({pct(b['erwartung_pct'])}). Der Vorsprung von "
                             f"{vorsprung:.1f} Punkten reicht nicht, nötig sind {noetig:.1f} (Tauschkosten {tk:.2f} % plus Puffer)"}
            else:
                frueh = min((b["frei_ab"] for b in wahl if b["gesperrt"] and b["frei_ab"]), default=None)
                platz = {"art": "warteliste", "frei_ab": frueh,
                         "text": f"{warum_voll} und alle Titel stehen noch in der Mindesthaltedauer von 6 Monaten"
                         + (f"; der erste wird am {tag(frueh)} frei" if frueh else "")}
        kandidaten.append({**z, "platz": platz, "ueberschneidung": ueberschneidung(z, trends_je_sym, depot),
                           "trend_staerke": je_trend[z["trend_id"]]["staerke"], "trend_reife": je_trend[z["trend_id"]]["reife"]})
    for i, k in enumerate(kandidaten, 1):
        k["rang"] = i
        k.pop("nur_gegen", None)
    return kandidaten, abgelehnt
