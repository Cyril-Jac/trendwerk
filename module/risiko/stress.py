# -*- coding: utf-8 -*-
"""Stressszenarien je Position: historische Fenster (echte Kurse, sonst Beta-Schätzung) und hypothetische Schocks."""
import numpy as np


def hebel_rendite(r_basis, faktor, vol, tage, kosten_pa=0.0):
    """Rendite eines täglich gehebelten Produkts über eine Strecke: (1+R)^L · exp(−(L²−L)/2 · σ² · T) − Kosten.
    Der zweite Term ist der Volatility Decay."""
    t = tage / 252.0
    return max((1.0 + r_basis) ** faktor * np.exp(-(faktor ** 2 - faktor) / 2.0 * vol ** 2 * t) * np.exp(-kosten_pa * t) - 1.0, -1.0)


def fenster_rendite(tage, kurs, von, bis):
    """Rendite und tiefster Stand im Fenster; None, wenn die Reihe das Fenster nicht abdeckt."""
    von, bis = np.datetime64(von), np.datetime64(bis)
    if not len(tage) or tage[0] > von + np.timedelta64(7, "D") or tage[-1] < bis - np.timedelta64(7, "D"):
        return None
    a = np.searchsorted(tage, von, side="right") - 1
    b = np.searchsorted(tage, bis, side="right") - 1
    a = max(a, 0)
    if b <= a:
        return None
    return float(kurs[b] / kurs[a] - 1.0), float(kurs[a:b + 1].min() / kurs[a] - 1.0)


def szenarien(positionen, reihen, fx_reihen, markt_reihe, betas, depotwert, cfg_szen, hebel_cfg):
    """positionen: Liste mit sym, name, art, wert_chf, waehrung, thema, hebel. reihen/fx_reihen: sym bzw. Währung -> (tage, kurs).
    Rückgabe: Szenarien mit Wirkung je Position in Prozent und CHF."""
    aus = []
    for s in cfg_szen:
        zeilen, summe = [], 0.0
        if s["typ"] == "historisch":
            m = fenster_rendite(*markt_reihe, s["von"], s["bis"])
            markt = m[0] if m else s["ersatz"]["markt"]
            a = np.searchsorted(markt_reihe[0], np.datetime64(s["von"]), side="right") - 1
            b = np.searchsorted(markt_reihe[0], np.datetime64(s["bis"]), side="right") - 1
            tag_r = markt_reihe[1][max(a, 0) + 1:b + 1] / markt_reihe[1][max(a, 0):b] - 1.0 if m else np.array([])
        for p in positionen:
            cur = p["waehrung"]
            if s["typ"] == "historisch":
                f = fenster_rendite(*fx_reihen[cur], s["von"], s["bis"]) if cur in fx_reihen else None
                fx = 0.0 if cur == "CHF" else (f[0] if f else s["ersatz"]["fx"].get(cur, 0.0))
                eig = fenster_rendite(*reihen[p["sym"]], s["von"], s["bis"]) if p["sym"] in reihen else None
                if eig:
                    lokal, quelle = eig[0], "echt"
                elif p.get("hebel", 1.0) > 1.0 and len(tag_r):
                    kosten = (hebel_cfg["ter"] + (p["hebel"] - 1) * hebel_cfg["kurzzins_ersatz"]) / 252.0
                    lokal, quelle = float(np.prod(1.0 + p["hebel"] * tag_r - kosten) - 1.0), "nachgebaut"
                    oek = hebel_cfg.get("waehrung_oekonomisch", cur)
                    f2 = fenster_rendite(*fx_reihen[oek], s["von"], s["bis"]) if oek in fx_reihen else None
                    fx = 0.0 if oek == "CHF" else (f2[0] if f2 else s["ersatz"]["fx"].get(oek, 0.0))
                elif p.get("hebel", 1.0) > 1.0:
                    lokal, quelle = hebel_rendite(markt, p["hebel"], 0.35, 250), "geschätzt"
                else:
                    lokal, quelle = max(betas.get(p["sym"], 1.0) * markt, -0.95), "geschätzt"
            else:
                fx = 0.0 if cur == "CHF" else s["fx"].get(p.get("waehrung_oek", cur), s["fx"].get(cur, 0.0))
                if p.get("hebel", 1.0) > 1.0:
                    lokal = hebel_rendite(s["markt"], p["hebel"], s["vol"], s["tage"], hebel_cfg["ter"] + (p["hebel"] - 1) * hebel_cfg["kurzzins_ersatz"])
                else:
                    lokal = max(betas.get(p["sym"], 1.0) * s["markt"] + s["themen"].get(p.get("thema") or "", 0.0), -0.95)
                quelle = "Annahme"
            wirkung = (1.0 + lokal) * (1.0 + fx) - 1.0
            chf = wirkung * p["wert_chf"]
            summe += chf
            zeilen.append({"sym": p["sym"], "name": p["name"], "art": p["art"], "lokal": lokal, "fx": fx, "wirkung": wirkung, "chf": chf, "quelle": quelle})
        aus.append({"id": s["id"], "name": s["name"], "typ": s["typ"], "zeitraum": f"{s['von']} bis {s['bis']}" if s["typ"] == "historisch" else f"{s['tage']} Handelstage",
                    "annahme": s.get("annahme") or "Echte Kursverläufe im Fenster; wo ein Titel damals noch nicht kotiert war, Schätzung über sein Markt-Beta.",
                    "markt": markt if s["typ"] == "historisch" else s["markt"], "positionen": zeilen, "summe_chf": summe, "summe_anteil": summe / depotwert})
    return aus
