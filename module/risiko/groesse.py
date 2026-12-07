# -*- coding: utf-8 -*-
"""Positionsgrössen: fraktionales Kelly (diskrete Szenarien oder stetig) und gebührenbewusste Mindestgrösse."""
import numpy as np


def kelly_diskret(szen):
    """Kelly-Anteil für Ausgänge [(Wahrscheinlichkeit, Rendite)]: maximiert Σ p·ln(1 + f·r), f in [0, Grenze]."""
    p = np.array([s[0] for s in szen], dtype=float)
    r = np.array([s[1] for s in szen], dtype=float)
    if p.sum() <= 0:
        return 0.0
    p = p / p.sum()
    if float(p @ r) <= 0:
        return 0.0
    oben = 0.999 / -r.min() if r.min() < 0 else 5.0
    abl = lambda f: float(np.sum(p * r / (1.0 + f * r)))
    if abl(oben) > 0:
        return float(oben)
    a, b = 0.0, oben
    for _ in range(80):
        m = (a + b) / 2.0
        a, b = (m, b) if abl(m) > 0 else (a, m)
    return float((a + b) / 2.0)


def kelly_stetig(mu, sigma, zins=0.0):
    return max((mu - zins) / sigma ** 2, 0.0) if sigma > 0 else 0.0


def kosten_modell(betrag, g):
    """Kosten eines Kaufs plus eines späteren Verkaufs in CHF (Kommission mit Minimum, Währungswechsel, Stempel)."""
    einfach = max(betrag * g["satz"], g["min_chf"]) + betrag * (g["fx"] + g["stempel"])
    return 2.0 * einfach


def mindestgroesse(g, max_anteil):
    """Kleinste Position, bei der Kauf plus Verkauf höchstens «max_anteil» des Betrags kosten. None = mit diesem Satz nie erreichbar."""
    variabel = 2.0 * (g["fx"] + g["stempel"])
    if variabel + 2.0 * g["satz"] >= max_anteil:
        return None
    return float(2.0 * g["min_chf"] / (max_anteil - variabel))    # darunter frisst die Mindestkommission den Rahmen auf


def positionsgroessen(positionen, depotwert, signale, vols, betas, cfg, min_chf=None):
    """Zielgrösse je Position. signale: sym -> {kurs, szen: [(p, kurs_ziel)]}. vols: sym -> Volatilität p.a."""
    min_chf = min_chf or cfg["min_position_chf_ersatz"]
    zeilen = []
    for p in positionen:
        if p["art"] == "kern":
            continue
        sig = signale.get(p["sym"])
        if sig and sig.get("kurs") and sig.get("szen"):
            szen = [(w, k / sig["kurs"] - 1.0) for w, k in sig["szen"] if w and k]
            voll, quelle = kelly_diskret(szen), "Szenarien aus dem Steckbrief (gut/mittel/schlecht)"
            erw = float(sum(w * r for w, r in szen) / max(sum(w for w, _ in szen), 1e-9))
        else:
            vol = vols.get(p["sym"]) or 0.35
            erw = cfg["zins"] + betas.get(p["sym"], 1.0) * cfg["marktpraemie"]
            voll, quelle = kelly_stetig(erw, vol, cfg["zins"]), "Markt-Beta mal Marktprämie (keine eigenen Szenarien)"
        ziel = min(voll * cfg["kelly_bruchteil"], cfg["max_anteil"])
        ist = p["wert_chf"] / depotwert
        g = cfg["gebuehren"].get(p["waehrung"], cfg["gebuehren"]["sonst"])
        if p["art"] == "cfd":
            urteil = "CFD: wird geschlossen, keine Zielgrösse"
        elif voll <= 0:
            urteil = "Erwartung nicht positiv: Kelly rät zu keiner Position"
        elif ist > ziel * 1.5:
            urteil = "über der Zielgrösse"
        elif ist < ziel * 0.5:
            urteil = "unter der Zielgrösse"
        else:
            urteil = "im Rahmen"
        zeilen.append({"sym": p["sym"], "name": p["name"], "art": p["art"], "erwartung": erw, "kelly_voll": voll, "ziel_anteil": ziel, "ziel_chf": ziel * depotwert,
                       "ist_anteil": ist, "ist_chf": p["wert_chf"], "urteil": urteil, "quelle": quelle,
                       "kosten_hin_zurueck_chf": kosten_modell(p["wert_chf"], g), "kosten_anteil": kosten_modell(p["wert_chf"], g) / p["wert_chf"] if p["wert_chf"] else None})
    maerkte = []
    for cur, g in cfg["gebuehren"].items():
        m = mindestgroesse(g, cfg["max_kostenanteil"])
        maerkte.append({"markt": cur, "mindest_chf": m, "empfohlen_chf": max(m or 0.0, min_chf) if m is not None else None,
                        "kosten_bei_min_chf": kosten_modell(min_chf, g), "kosten_anteil_bei_min": kosten_modell(min_chf, g) / min_chf})
    return {"positionen": zeilen, "maerkte": maerkte, "kelly_bruchteil": cfg["kelly_bruchteil"], "max_anteil": cfg["max_anteil"], "min_position_chf": min_chf,
            "max_kostenanteil": cfg["max_kostenanteil"],
            "lesehilfe": f"Kelly maximiert das langfristige Wachstum, überschätzt aber bei unsicheren Annahmen. Deshalb gilt nur {cfg['kelly_bruchteil']:.0%} davon, "
                         f"gedeckelt bei {cfg['max_anteil']:.0%} des Depots. Die Mindestgrösse hält Kauf plus Verkauf unter {cfg['max_kostenanteil']:.0%} des Betrags."}
