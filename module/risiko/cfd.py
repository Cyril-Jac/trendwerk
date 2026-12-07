# -*- coding: utf-8 -*-
"""CFD-Ausstiegsplaner: Gewinn/Verlust, Finanzierungskosten, messbare Auslöser und das Dezember-Fenster."""
import numpy as np


def finanzierung(tage, kurs, fx, stueck, seit, satz, basis=360):
    """Aufgelaufene Finanzierung in CHF: Summe über Kalendertage aus Kurs × Stück × Wechselkurs × Satz / Basis."""
    seit = np.datetime64(seit)
    if not len(tage) or tage[-1] <= seit:
        return 0.0, 0
    alle = np.arange(seit, tage[-1])
    pos = np.clip(np.searchsorted(tage, alle, side="right") - 1, 0, len(tage) - 1)
    return float(np.sum(kurs[pos] * fx[pos] * stueck) * satz / basis), int(len(alle))


def dezember_signal(kurs, markt, vola, c):
    """«Gute News» messbar gemacht: fünf Bedingungen aus Kursdaten. Fenster offen ab «punkte_gruen» Punkten, wenn der Titel-Impuls dabei ist."""
    r = kurs[1:] / kurs[:-1] - 1.0
    sig = float(np.std(r[-60:])) if len(r) >= 20 else float(np.std(r))
    r5 = float(kurs[-1] / kurs[-6] - 1.0) if len(kurs) > 6 else 0.0
    m5 = float(markt[-1] / markt[-6] - 1.0) if len(markt) > 6 else 0.0
    hoch, tief = float(kurs[-20:].max()), float(kurs[-20:].min())
    lage = (kurs[-1] - tief) / (hoch - tief) if hoch > tief else 0.5
    beste = float(r[-3:].max()) if len(r) >= 3 else 0.0
    bed = [
        {"id": "impuls", "name": "Titel-Impuls", "erfuellt": bool(beste >= c["impuls_sigma"] * sig or r5 >= c["impuls_sigma"] * sig * np.sqrt(5)),
         "wert": max(beste / sig if sig else 0.0, r5 / (sig * np.sqrt(5)) if sig else 0.0), "schwelle": c["impuls_sigma"],
         "text": f"Tagessprung in den letzten 3 Tagen oder 5-Tage-Rendite ab {c['impuls_sigma']:g} Standardabweichungen"},
        {"id": "markt", "name": "Rückenwind vom Markt", "erfuellt": bool(m5 >= c["markt_5t"] and markt[-1] > markt[-20:].mean()), "wert": m5, "schwelle": c["markt_5t"],
         "text": f"Heimatindex 5 Tage ab +{c['markt_5t']:.1%} und über dem 20-Tage-Schnitt"},
        {"id": "staerke", "name": "Stärker als der Markt", "erfuellt": bool(r5 - m5 > 0), "wert": r5 - m5, "schwelle": 0.0, "text": "5-Tage-Rendite über dem Heimatindex"},
        {"id": "vola", "name": "Nervosität tief", "erfuellt": bool(vola is not None and len(vola) > 5 and vola[-1] < c["vola_ruhig"] and vola[-1] <= vola[-6]),
         "wert": float(vola[-1]) if vola is not None and len(vola) else None, "schwelle": c["vola_ruhig"], "text": f"VIX unter {c['vola_ruhig']:g} und nicht höher als vor 5 Tagen"},
        {"id": "lage", "name": "Kurs im oberen Drittel", "erfuellt": bool(lage >= 2 / 3), "wert": float(lage), "schwelle": 2 / 3, "text": "Lage in der 20-Tage-Spanne"},
    ]
    punkte = sum(b["erfuellt"] for b in bed)
    offen = punkte >= c["punkte_gruen"] and bed[0]["erfuellt"]
    return {"punkte": punkte, "von": len(bed), "offen": bool(offen), "bedingungen": bed, "sigma_tag": sig}


def plan(pos, tage, kurs, fx, markt, vola, heute, satz, frist, termine, c):
    """Ausstiegsplan für eine CFD-Position. kurs in Titelwährung, fx: Titelwährung -> CHF je Tag, markt: Heimatindex auf denselben Tagen."""
    heute, frist = np.datetime64(heute), np.datetime64(frist)
    k, f = float(kurs[-1]), float(fx[-1])
    stueck, einstand = pos["stueck"], pos["einstand"]
    nominal = k * stueck * f
    gv_lokal = (k - einstand) * stueck
    fin, tage_gehalten = finanzierung(tage, kurs, fx, stueck, pos["seit"], satz, c["tagesbasis"])
    woche = nominal * satz * 7 / c["tagesbasis"]
    rest_tage = max(int((frist - heute) / np.timedelta64(1, "D")), 0)
    sig = dezember_signal(kurs, markt, vola, c)
    sig_w = sig["sigma_tag"] * np.sqrt(5)
    hoch20, hoch60 = float(kurs[-20:].max()), float(kurs[-60:].max())
    tief60 = float(kurs[-61:-1].min()) if len(kurs) > 2 else k      # ohne den heutigen Tag: ein neues Tief reisst den Stopp
    stopp = tief60
    netto_schwelle = einstand + (fin / f / stueck if stueck and f else 0.0)
    ausloeser = [
        {"id": "fenster", "name": "Dezember-Fenster offen", "erfuellt": sig["offen"], "text": f"{sig['punkte']} von {sig['von']} Bedingungen, Titel-Impuls {'ja' if sig['bedingungen'][0]['erfuellt'] else 'nein'}"},
        {"id": "ziel", "name": "20-Tage-Hoch erreicht", "erfuellt": bool(k >= hoch20 * 0.995), "text": f"Niveau {hoch20:.2f}"},
        {"id": "einstand", "name": "Einstand inkl. Finanzierung erreicht", "erfuellt": bool(k >= netto_schwelle), "text": f"Niveau {netto_schwelle:.2f}"},
        {"id": "stopp", "name": "Stopp-Niveau gerissen", "erfuellt": bool(k < stopp), "text": f"Niveau {stopp:.2f} (60-Tage-Tief), entspricht {(1 - stopp / k) / sig_w if sig_w else 0:.1f} Wochenschwankungen Abstand"},
        {"id": "frist", "name": "Zeit-Stopp erreicht", "erfuellt": bool(heute >= frist), "text": f"{str(frist)}: noch {rest_tage} Tage"},
    ]
    if ausloeser[3]["erfuellt"] or ausloeser[4]["erfuellt"]:
        ampel, urteil = "rot", "Schliessen: " + ("Zeit-Stopp erreicht" if ausloeser[4]["erfuellt"] else "Stopp-Niveau gerissen")
    elif sig["offen"]:
        ampel, urteil = "gruen", "Fenster offen: Bedingungen für den Ausstieg erfüllt"
    elif rest_tage <= 7 or sig["punkte"] >= c["punkte_gruen"] - 1:
        ampel, urteil = "gelb", "Bereit halten: " + ("Zeit-Stopp in wenigen Tagen" if rest_tage <= 7 else "Fenster fast offen")
    else:
        ampel, urteil = "gelb", "Warten: Fenster zu, Position im Plus" if gv_lokal * f - fin > 0 else "Warten kostet: Fenster zu, Position im Minus"
    ereignisse = [e for e in termine if heute <= np.datetime64(e["datum"]) <= frist + np.timedelta64(45, "D")]
    return {"sym": pos["sym"], "name": pos["name"], "waehrung": pos["waehrung"], "stueck": stueck, "einstand": einstand, "kurs": k, "seit": str(pos["seit"]),
            "tage_gehalten": tage_gehalten, "nominal_chf": nominal, "gv_chf": gv_lokal * f, "gv_anteil": k / einstand - 1.0 if einstand else None,
            "finanzierung_bisher_chf": fin, "gv_netto_chf": gv_lokal * f - fin, "finanzierung_woche_chf": woche, "finanzierung_bis_frist_chf": nominal * satz * rest_tage / c["tagesbasis"],
            "kosten_woche_anteil": satz * 7 / c["tagesbasis"], "satz": satz,
            "niveaus": {"kurs": k, "einstand": einstand, "einstand_netto": netto_schwelle, "hoch_20": hoch20, "hoch_60": hoch60, "tief_60": tief60, "stopp": stopp},
            "abstand": {"einstand_netto": netto_schwelle / k - 1.0, "hoch_20": hoch20 / k - 1.0, "stopp": stopp / k - 1.0},
            "signal": sig, "ausloeser": ausloeser, "ampel": ampel, "urteil": urteil, "frist": str(frist), "tage_bis_frist": rest_tage, "ereignisse": ereignisse[:6]}


def reihenfolge(plaene):
    """Welche Position zuerst: offene Fenster vor Stopps vor dem Rest, bei Gleichstand die teurere Finanzierung zuerst."""
    rang = {"gruen": 0, "rot": 1, "gelb": 2}
    return [p["sym"] for p in sorted(plaene, key=lambda p: (rang[p["ampel"]], -p["finanzierung_woche_chf"]))]
