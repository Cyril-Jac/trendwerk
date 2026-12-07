"""Eigene Erwartung je Kandidat in drei Szenarien und die Verknüpfung mit Aussenrisiken aus Prognosemärkten.
Keine übernommenen Kursziele: Die Mitte ist die Grunderwartung des Systems (Markterwartung plus Zuschlag aus Trend, Gewinnrevisionen,
Überraschungen, Wachstum, Bewertung), die Spanne ist die eigene Schwankung des Titels über sechs Monate.
Drei Punkte mit 25/50/25 % bei Mitte ± √2 × Schwankung treffen Mittelwert und Streuung der Verteilung genau."""
import math
from .basis import GEWICHTE, klemm, zahl, datum

P = {"gut": 25, "mittel": 50, "schlecht": 25}
WURZEL2 = math.sqrt(2)


def teilnoten(kurs, kennzahl, markt_mom=0.0):
    """Teilnoten −1 bis +1 wie im Grundmodell (basis.py der Pipeline), für Titel, die das Grundmodell noch nicht kennt."""
    t, kurs, kennzahl = {}, kurs or {}, kennzahl or {}
    mom = zahl(kurs.get("mom"))
    if mom is not None:
        x = klemm((mom - (markt_mom or 0.0)) / 0.6)
        hoch = zahl(kurs.get("vom_hoch"), 0.0)
        if x > 0 and hoch < -0.15:
            x *= klemm(1 + (hoch + 0.15) / 0.25, 0, 1)
        t["trend"] = x
    rev = zahl(kennzahl.get("rev90"), zahl(kurs.get("rev")))
    if rev is not None:
        t["revision"] = klemm(rev / 0.15)
    u = [klemm(v, -0.5, 0.5) for v in (kennzahl.get("ueberraschung") or kurs.get("ueberraschung") or []) if zahl(v) is not None][-4:]
    if u:
        t["ueberraschung"] = klemm(sum(u) / len(u) / 0.15)
    w = zahl(kennzahl.get("umsatz_wachstum"), zahl(kurs.get("umsatz_wachstum")))
    if w is not None:
        t["wachstum"] = klemm((w - 0.08) / 0.25)
    kgv = zahl(kennzahl.get("kgv_erwartet"), zahl(kurs.get("kgv_erwartet")))
    if kgv is not None:
        t["bewertung"] = klemm((18 - kgv) / 15) if kgv > 0 else -0.5
    return t


def grunderwartung(sym, kurs, data, p):
    """Erwartung für 6 Monate in Prozent mit Herkunft. Reihenfolge: Zustand (Grundmodell plus Schwarm-Meinung), Grundmodell, eigene Rechnung."""
    data = data or {}
    meta = data.get("basis_meta") or {}
    drift = zahl(meta.get("drift"), p["drift_pct"])
    z, b = (data.get("zustand") or {}).get(sym) or {}, (data.get("basis") or {}).get(sym) or {}
    if zahl(z.get("erw")) is not None:
        return {"e": zahl(z["erw"]), "drift": drift, "quelle": "Grundmodell mit Schwarm-Meinung", "note": zahl(b.get("note")), "teile": b.get("teile") or {},
                "signal": z.get("signal")}
    if zahl(b.get("e")) is not None:
        return {"e": zahl(b["e"]), "drift": drift, "quelle": "Grundmodell", "note": zahl(b.get("note")), "teile": b.get("teile") or {}, "signal": None}
    t = teilnoten(kurs, (data.get("kennzahlen") or {}).get(sym), zahl(data.get("markt_mom"), 0.0))
    if not t:
        return None
    note = sum(GEWICHTE[k] * v for k, v in t.items()) / sum(GEWICHTE.values())
    abzug = (meta.get("lotterie") or {}).get("abzug", 1.5) if zahl((kurs or {}).get("vol"), 0) > p["lotterie_vol"] else 0
    return {"e": round(drift + zahl(meta.get("a"), p["a_punkte"]) * note - abzug, 2), "drift": drift, "quelle": "eigene Rechnung nach Grundmodell",
            "note": round(note, 2), "teile": {k: round(v, 2) for k, v in t.items()}, "signal": None}


def auf_sechs_monate(p, ende, heute):
    """Wahrscheinlichkeit eines Marktes auf sechs Monate umrechnen (gleichmässige Eintrittsrate). Kürzere Märkte bleiben, wie sie sind."""
    e = datum(ende)
    if e is None or heute is None:
        return p
    tage = (e - heute).days
    if tage <= 183 or not 0 < p < 1:
        return p
    return 1 - (1 - p) ** (183 / tage)


def risiko_stand(r, maerkte, heute=None):
    """Aktuelle Wahrscheinlichkeit eines Aussenrisikos in Prozent. Mit verknüpftem Markt gilt der Markt, sonst die eigene Schätzung."""
    p0, wirkung = zahl(r.get("p_pct")), zahl(r.get("wirkung_pct"), 0.0)
    pm = r.get("pm") or ({"slug": r["slug"], "modus": r.get("modus") or "direkt", "richtung": r.get("richtung", 1)} if r.get("slug") else {})
    m = (maerkte or {}).get(pm.get("slug")) if pm.get("slug") else None
    out = {"ereignis": r.get("ereignis"), "wirkung_pct": wirkung, "p_basis_pct": p0, "p_pct": p0, "quelle": "eigene Schätzung",
           "erklaerung": r.get("erklaerung"), "slug": pm.get("slug"), "aus_steckbrief": r.get("aus_steckbrief")}
    if not m or zahl(m.get("ja")) is None or m.get("geschlossen"):
        if pm.get("slug"):
            out["quelle"] = "Markt verknüpft, aber ohne aktuellen Stand: Schätzung vom " + str(pm.get("verknuepft") or "Steckbrief")
        return out
    ja, richtung, basis = zahl(m["ja"]), -1 if zahl(pm.get("richtung"), 1) < 0 else 1, zahl(pm.get("basis"))
    if pm.get("modus") == "skaliert" and basis is not None and p0 is not None and 0 < basis < 1:
        faktor = ja / basis if richtung > 0 else (1 - ja) / (1 - basis)
        p = klemm(p0 * faktor, 0, 95)
        art = "skaliert"
    else:
        p = 100 * auf_sechs_monate(ja if richtung > 0 else 1 - ja, m.get("ende"), heute)
        art = "direkt"
    out.update({"p_pct": round(p, 1), "quelle": f"Prognosemarkt ({art})", "markt": {"frage": m.get("frage"), "ja": ja, "ende": m.get("ende"),
                "liquiditaet_usd": m.get("liquiditaet_usd"), "stand": m.get("stand")}})
    return out


def szenarien(kurs, erwartung_pct, vol_jahr, risiken=None, waehrung=None):
    """Drei Szenarien für sechs Monate. risiken: Liste aus risiko_stand(). Ihre Wirkung verschiebt die Mitte nur um die Veränderung
    der Wahrscheinlichkeit seit der Schätzung, denn das Grundrisiko steckt schon in Erwartung und Schwankung."""
    vol = zahl(vol_jahr)
    if zahl(erwartung_pct) is None or vol is None or vol <= 0:
        return None
    sigma6 = vol * math.sqrt(0.5) * 100
    schub = sum((r["p_pct"] - r["p_basis_pct"]) / 100 * r["wirkung_pct"] for r in risiken or []
                if r.get("p_pct") is not None and r.get("p_basis_pct") is not None)
    mitte = erwartung_pct + schub
    lage = {"gut": mitte + WURZEL2 * sigma6, "mittel": mitte, "schlecht": max(mitte - WURZEL2 * sigma6, -95.0)}
    k = zahl(kurs)
    sz = {n: {"p": P[n], "rendite_pct": round(r, 1), "kurs": round(k * (1 + r / 100), 2) if k else None} for n, r in lage.items()}
    sz["gut"]["text"] = "Trend und Gewinnschätzungen laufen weiter, keines der Aussenrisiken tritt ein"
    sz["mittel"]["text"] = "Grunderwartung des Systems" + (f", um {schub:+.1f} Punkte verschoben durch veränderte Prognosemärkte" if abs(schub) >= 0.05 else "")
    sz["schlecht"]["text"] = "eine normale Schwankung nach unten; tritt ein Aussenrisiko ein, kommt dessen Wirkung dazu"
    last = sum(r["p_pct"] / 100 * r["wirkung_pct"] for r in risiken or [] if r.get("p_pct") is not None)
    schlimmstes = min((r for r in risiken or [] if r.get("p_pct") is not None and r["wirkung_pct"] < 0),
                      key=lambda r: r["p_pct"] / 100 * r["wirkung_pct"], default=None)
    return {"szenarien": sz, "erwartung_pct": round(sum(P[n] * sz[n]["rendite_pct"] for n in P) / 100, 1), "sigma6_pct": round(sigma6, 1),
            "risiko_schub_pct": round(schub, 2), "risiko_last_pct": round(last, 2), "waehrung": waehrung,
            "groesstes_risiko": schlimmstes["ereignis"] if schlimmstes else None,
            "herleitung": f"Mitte {erwartung_pct:+.1f} % (eigene Grunderwartung), Spanne ± {WURZEL2 * sigma6:.0f} Punkte aus {vol * 100:.0f} % Jahresschwankung"}
