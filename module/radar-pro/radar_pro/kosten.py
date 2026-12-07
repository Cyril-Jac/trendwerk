"""Gebührenbedingung: Saxo-Kosten gegen den erwarteten Mehrertrag über 6 Monate.
Kostenmodell wie in data.json → kosten: Kommission mit Mindestgebühr je Handelswährung, Stempelabgabe, Währungswechsel."""
from .basis import zahl

KOSTEN_STD = {"kommission": 0.0008, "min": {"CHF": 3, "EUR": 3, "USD": 1}, "min_sonst_chf": 5,
              "stempel_inland": 0.00075, "stempel_ausland": 0.0015, "fx": 0.0025}


def modell(kosten=None):
    k = {**KOSTEN_STD, **{a: b for a, b in (kosten or {}).items() if b is not None}}
    k["min"] = {**KOSTEN_STD["min"], **((kosten or {}).get("min") or {})}
    return k


def waehrung(cur):
    return "GBP" if cur == "GBp" else (cur or "CHF")


def mindestgebuehr_chf(cur, kosten, fx):
    cur, k = waehrung(cur), modell(kosten)
    if cur in k["min"]:
        return k["min"][cur] * (zahl((fx or {}).get(cur), 1.0) if cur != "CHF" else 1.0)
    return k["min_sonst_chf"]


def anteile(cur, kosten):
    """Kosten je Handel, die mit der Grösse wachsen (Anteil am Betrag): Kommission, Stempel, Währungswechsel."""
    cur, k = waehrung(cur), modell(kosten)
    inland = cur == "CHF"
    return {"kommission": k["kommission"], "stempel": k["stempel_inland"] if inland else k["stempel_ausland"],
            "wechsel": 0.0 if inland else k["fx"]}


def handel_chf(betrag_chf, cur, kosten=None, fx=None):
    """Kosten eines Kaufs oder Verkaufs in CHF."""
    a = anteile(cur, kosten)
    kommission = max(betrag_chf * a["kommission"], mindestgebuehr_chf(cur, kosten, fx))
    return kommission + betrag_chf * (a["stempel"] + a["wechsel"])


def handel_pct(betrag_chf, cur, kosten=None, fx=None):
    return handel_chf(betrag_chf, cur, kosten, fx) / betrag_chf * 100 if betrag_chf > 0 else float("inf")


def hin_und_zurueck_pct(betrag_chf, cur, kosten=None, fx=None):
    """Kauf und späterer Verkauf zusammen, in Prozent der Position."""
    return 2 * handel_pct(betrag_chf, cur, kosten, fx)


def mindestgroesse_chf(cur, kosten=None, fx=None, aufschlag_pct=0.5):
    """Kleinste Position, bei der die Mindestgebühr Kauf und Verkauf zusammen höchstens um aufschlag_pct Punkte verteuert.
    Herleitung: 2 × (Mindestgebühr − Kommissionssatz × Grösse) / Grösse ≤ Aufschlag."""
    komm = anteile(cur, kosten)["kommission"]
    return 2 * mindestgebuehr_chf(cur, kosten, fx) / (aufschlag_pct / 100 + 2 * komm)


def pruefung(erwartung_pct, drift_pct, betrag_chf, cur, kosten=None, fx=None, anteil_max=0.5, min_netto_pct=1.0):
    """Lohnt sich der Titel bei dieser Positionsgrösse? Mehrertrag = Erwartung minus Markterwartung über 6 Monate."""
    k_pct = hin_und_zurueck_pct(betrag_chf, cur, kosten, fx)
    mehr = erwartung_pct - drift_pct
    netto = mehr - k_pct
    gruende = []
    if mehr <= 0:
        gruende.append("kein Mehrertrag gegenüber dem Markt erwartet")
    else:
        if netto < min_netto_pct:
            gruende.append(f"nach Kosten bleiben {netto:+.1f} Punkte Mehrertrag, verlangt sind {min_netto_pct:.1f}")
        if k_pct > anteil_max * mehr:
            gruende.append(f"die Kosten von {k_pct:.2f} % fressen {k_pct / mehr:.0%} des Mehrertrags, erlaubt sind {anteil_max:.0%}")
    return {"kosten_pct": round(k_pct, 2), "kosten_chf": round(k_pct / 100 * betrag_chf, 2), "mehrertrag_pct": round(mehr, 2),
            "netto_pct": round(netto, 2), "ok": not gruende, "gruende": gruende,
            "mindestgebuehr_greift": betrag_chf * anteile(cur, kosten)["kommission"] < mindestgebuehr_chf(cur, kosten, fx)}


def tausch_pct(betrag_chf, cur_alt, cur_neu, kosten=None, fx=None):
    """Kosten, einen bestehenden Titel zu verkaufen und einen neuen zu kaufen (je ein Handel). Der spätere Verkauf fällt bei beiden an."""
    return handel_pct(betrag_chf, cur_alt, kosten, fx) + handel_pct(betrag_chf, cur_neu, kosten, fx)
