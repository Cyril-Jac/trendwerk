# -*- coding: utf-8 -*-
"""Monte-Carlo des Gesamtdepots: Block-Bootstrap der gemeinsamen Tagesrenditen, gesteuert von einem Zwei-Regime-Modell
(ruhig / Stress, erkannt an der EWMA-Volatilität des Marktes). So bleiben Korrelationen, fette Ränder und Volatilitäts-Cluster erhalten."""
import numpy as np
from .basis import TAGE_JAHR, ewma_vol, var_cvar, max_drawdown, drawdowns


def regime(markt, quantil=0.8, lam=0.94):
    """Regime je Tag (0 ruhig, 1 Stress) und Übergangsmatrix P[von, nach]."""
    vol = ewma_vol(markt, lam)
    reg = (vol > np.quantile(vol, quantil)).astype(int)
    p = np.full((2, 2), 1.0)                      # Laplace-Glättung: kein Zustand ist absorbierend
    np.add.at(p, (reg[:-1], reg[1:]), 1.0)
    p = p / p.sum(axis=1, keepdims=True)
    return reg, p, vol


def bootstrap_indizes(reg, p, tage, pfade, block, rng, start=None):
    """Historische Tagesindizes je Pfad und Tag. Regime folgt der Markow-Kette; innerhalb eines Regimes laufen Blöcke
    mit mittlerer Länge «block» weiter (stationärer Bootstrap), sonst Sprung auf einen Zufallstag desselben Regimes."""
    reg = np.asarray(reg)
    t_hist = len(reg)
    topf = [np.flatnonzero(reg == k) for k in (0, 1)]
    for k in (0, 1):
        if not len(topf[k]):
            topf[k] = topf[1 - k]
    zustand = np.full(pfade, int(reg[-1]) if start is None else int(start))

    def ziehen(z):
        u = rng.random(pfade)
        return np.where(z == 0, topf[0][(u * len(topf[0])).astype(int)], topf[1][(u * len(topf[1])).astype(int)])

    aus = np.empty((pfade, tage), dtype=np.int32)
    zeiger = ziehen(zustand)
    aus[:, 0] = zeiger
    for t in range(1, tage):
        neu = (rng.random(pfade) < p[zustand, 1]).astype(int)
        weiter = zeiger + 1
        ok = (weiter < t_hist) & (neu == zustand) & (rng.random(pfade) > 1.0 / block)
        ok &= reg[np.minimum(weiter, t_hist - 1)] == neu
        zeiger = np.where(ok, weiter, ziehen(neu))
        zustand = neu
        aus[:, t] = zeiger
    return aus


def depot_pfade(r, idx, gewichte, bar):
    """Buy-and-hold-Wertpfade (Startwert 1). gewichte: Engagement je Titel / Depotwert; bar: Rest, der sich nicht bewegt
    (bei CFDs zählt das volle Engagement, deshalb darf die Summe der Gewichte über 1 liegen)."""
    wert = np.full(idx.shape, float(bar))
    for j, g in enumerate(gewichte):
        if g == 0:
            continue
        wert += g * np.cumprod(1.0 + r[:, j][idx], axis=1)
    return np.maximum(wert, 0.0)                  # Depot kann nicht unter null fallen (Nachschuss ausgeklammert)


def auswertung(pfade_wert, depotwert, proforma=None, tage_hist=None):
    """Kennzahlen aus simulierten Wertpfaden (Start = 1) plus historischer Pro-forma-Reihe des heutigen Depots."""
    w = np.c_[np.ones(len(pfade_wert)), pfade_wert]
    n = w.shape[1] - 1
    stuetzen = sorted(set([0] + list(range(5, min(n, TAGE_JAHR) + 1, 5)) + list(range(TAGE_JAHR, n + 1, 21)) + [n]))
    q = np.percentile(w[:, stuetzen], [5, 25, 50, 75, 95], axis=0)
    faecher = {"tag": stuetzen, "p5": q[0], "p25": q[1], "p50": q[2], "p75": q[3], "p95": q[4]}
    risiko = []
    for name, h in (("1 Tag", 1), ("2 Wochen", 10), ("1 Monat", 21), ("1 Jahr", TAGE_JAHR)):
        if h > n:
            continue
        x = w[:, h] - 1.0
        zeile = {"horizont": name, "tage": h}
        for niveau in (0.95, 0.99):
            v, c = var_cvar(x, niveau)
            s = str(int(niveau * 100))
            zeile.update({"var" + s: v, "cvar" + s: c, "var" + s + "_chf": v * depotwert, "cvar" + s + "_chf": c * depotwert})
        risiko.append(zeile)
    dd = {}
    for name, h in (("1 Jahr", TAGE_JAHR), ("5 Jahre", n)):
        h = min(h, n)
        tiefe, runter, erholt = max_drawdown(w[:, :h + 1])
        gross = tiefe <= -0.10
        dauer = np.where(np.isfinite(erholt), erholt, np.inf)[gross]
        sortiert = np.sort(dauer)                                  # inf = bis zum Ende des Horizonts nicht erholt
        qd = [sortiert[int(x * (len(sortiert) - 1))] for x in (0.25, 0.5, 0.75, 0.9)] if gross.any() else [np.nan] * 4
        dd[name] = {
            "tage": h, "p50": np.percentile(tiefe, 50), "p25": np.percentile(tiefe, 25), "p10": np.percentile(tiefe, 10),
            "p5": np.percentile(tiefe, 5), "p1": np.percentile(tiefe, 1),
            "wk_20": float((tiefe <= -0.20).mean()), "wk_30": float((tiefe <= -0.30).mean()), "wk_50": float((tiefe <= -0.50).mean()),
            "histogramm": histogramm(tiefe), "tage_bis_tief_median": float(np.median(runter)),
            "erholung": {"basis": "Pfade mit Drawdown ab 10 %", "anteil_pfade": float(gross.mean()),
                         "p25": qd[0], "p50": qd[1], "p75": qd[2], "p90": qd[3],
                         "nicht_erholt": float((~np.isfinite(erholt))[gross].mean()) if gross.any() else 0.0}}
    aus = {"faecher": faecher, "var": risiko, "drawdown": dd,
           "endwert_1j": {"p5": q[0][stuetzen.index(min(TAGE_JAHR, n))], "p50": q[2][stuetzen.index(min(TAGE_JAHR, n))],
                          "p95": q[4][stuetzen.index(min(TAGE_JAHR, n))], "wk_verlust": float((w[:, min(TAGE_JAHR, n)] < 1).mean())}}
    if proforma is not None and len(proforma) > 30:
        wert = np.cumprod(1.0 + proforma)
        v95, c95 = var_cvar(proforma, 0.95)
        v99, c99 = var_cvar(proforma, 0.99)
        epi = []
        for tiefe, a, b, e in drawdowns(np.r_[1.0, wert])[:6]:
            epi.append({"tiefe": tiefe, "von": str(tage_hist[max(a - 1, 0)]) if tage_hist is not None else None,
                        "tief": str(tage_hist[min(b - 1, len(tage_hist) - 1)]) if tage_hist is not None else None,
                        "erholt": (str(tage_hist[e - 1]) if e is not None else None) if tage_hist is not None else None,
                        "tage_runter": b - a, "tage_erholung": (e - b) if e is not None else None})
        aus["historisch"] = {"vol_pa": float(np.std(proforma) * np.sqrt(TAGE_JAHR)), "vol_60t": float(np.std(proforma[-60:]) * np.sqrt(TAGE_JAHR)),
                             "var95_1t": v95, "cvar95_1t": c95, "var99_1t": v99, "cvar99_1t": c99,
                             "schlechtester_tag": float(proforma.min()), "episoden": epi, "tage": len(proforma)}
    return aus


def histogramm(tiefe, kanten=(-1.0, -0.6, -0.5, -0.4, -0.3, -0.25, -0.2, -0.15, -0.1, -0.05, 0.0)):
    h, _ = np.histogram(tiefe, bins=np.array(kanten) + 1e-9)
    return {"kanten": list(kanten), "anteil": (h / max(len(tiefe), 1)).tolist()}


def monte_carlo(r, markt, gewichte, bar, depotwert, cfg, tage_hist=None, rng=None):
    """Ganzer Ablauf für das Depot. r: gefüllte Tagesrenditen (Zeit x Titel) in CHF, markt: Marktrenditen derselben Tage."""
    rng = rng or np.random.default_rng(cfg.get("saat"))
    reg, p, vol = regime(markt, cfg["stress_quantil"], cfg["ewma"])
    idx = bootstrap_indizes(reg, p, cfg["tage"], cfg["pfade"], cfg["block"], rng)
    wert = depot_pfade(r, idx, gewichte, bar)
    proforma = bar * 0.0 + r @ np.asarray(gewichte)
    aus = auswertung(wert, depotwert, proforma, tage_hist)
    stat = p[0, 1] / (p[0, 1] + p[1, 0])
    aus["regime"] = {"aktuell": "Stress" if reg[-1] else "ruhig", "vol_markt_aktuell": float(vol[-1]), "vol_schwelle": float(np.quantile(vol, cfg["stress_quantil"])),
                     "anteil_stress": float(stat), "dauer_stress_tage": float(1.0 / max(p[1, 0], 1e-9)), "dauer_ruhig_tage": float(1.0 / max(p[0, 1], 1e-9)),
                     "vol_ruhig": float(np.std(proforma[reg == 0]) * np.sqrt(TAGE_JAHR)) if (reg == 0).any() else None,
                     "vol_stress": float(np.std(proforma[reg == 1]) * np.sqrt(TAGE_JAHR)) if (reg == 1).any() else None}
    aus["methode"] = (f"{cfg['pfade']} Pfade über {cfg['tage']} Handelstage. Gezogen werden zusammenhängende Blöcke echter Tage (mittlere Länge {cfg['block']}), "
                      "getrennt nach ruhigem Regime und Stress-Regime; der Wechsel folgt der historisch geschätzten Übergangsmatrix und startet im heutigen Regime. "
                      "Titel mit kurzer Historie sind davor über ihr Markt-Beta plus eigene Reststreuung ergänzt. Buy and hold, ohne Sparplan und ohne Umschichtung.")
    return aus
