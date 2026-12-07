# -*- coding: utf-8 -*-
"""Hebel-ETF-Analyse (täglich 2x): Volatility Decay, Pfadabhängigkeit, 30-Jahres-Szenarien für Einmalanlage und Sparplan."""
import numpy as np
from .basis import TAGE_JAHR, max_drawdown
from .simulation import regime, bootstrap_indizes
from .stress import hebel_rendite


def hebel_tagesrenditen(r, faktor, ter, zins_pa, aufschlag):
    """Tagesrenditen des gehebelten Produkts: L·r − (TER + (L−1)·(Kurzzins + Aufschlag)) / 252."""
    kosten = (ter + (faktor - 1.0) * (np.asarray(zins_pa) + aufschlag)) / TAGE_JAHR
    return np.maximum(faktor * np.asarray(r) - kosten, -0.999)


def decay_kennzahlen(r, faktor, kosten_pa):
    """Zerlegung der erwarteten Wachstumsrate: g_L ≈ L·μ − L²σ²/2 − Kosten (μ arithmetisch, alles pro Jahr)."""
    mu = float(np.mean(r) * TAGE_JAHR)
    sig = float(np.std(r) * np.sqrt(TAGE_JAHR))
    g1 = mu - sig ** 2 / 2.0
    gl = faktor * mu - faktor ** 2 * sig ** 2 / 2.0 - kosten_pa
    # Volatilität, ab der 2x langfristig nicht mehr besser ist als 1x: L·μ − L²σ²/2 − c = μ − σ²/2
    d = 2.0 * ((faktor - 1.0) * mu - kosten_pa) / (faktor ** 2 - 1.0)
    return {"rendite_arith_pa": mu, "vol_pa": sig, "wachstum_1x_pa": g1, "wachstum_hebel_pa": gl, "decay_pa": (faktor ** 2 - faktor) / 2.0 * sig ** 2,
            "kosten_pa": kosten_pa, "vol_grenze": float(np.sqrt(d)) if d > 0 else 0.0,
            "hebel_optimal": float(mu / sig ** 2) if sig > 0 else None}


def pfad_raster(faktor, kosten_pa, renditen=(-0.4, -0.2, -0.1, 0.0, 0.1, 0.2, 0.4), vols=(0.10, 0.15, 0.20, 0.30, 0.40)):
    """Pfadabhängigkeit über ein Jahr: gleiche Indexrendite, verschiedene Schwankung."""
    return {"index": list(renditen), "vol": list(vols),
            "hebel": [[hebel_rendite(r, faktor, v, TAGE_JAHR, kosten_pa) for r in renditen] for v in vols]}


def rollierend(tage, r1, rl, jahre):
    """Alle historischen Startmonate: Endwert je eingezahltem Franken für Einmalanlage und monatlichen Sparplan, 1x und gehebelt."""
    v1, vl = np.cumprod(1.0 + r1), np.cumprod(1.0 + rl)
    monat = tage.astype("datetime64[M]")
    erst = np.flatnonzero(np.r_[True, monat[1:] != monat[:-1]])
    n = jahre * 12
    aus = {"einmal_1x": [], "einmal_hebel": [], "spar_1x": [], "spar_hebel": [], "start": []}
    for k in range(0, len(erst) - n):
        e = erst[k:k + n]
        ende = erst[k + n] - 1
        aus["start"].append(str(monat[e[0]]))
        for name, v in (("1x", v1), ("hebel", vl)):
            aus["einmal_" + name].append(float(v[ende] / v[e[0]]))
            aus["spar_" + name].append(float(np.mean(v[ende] / v[e])))
    return aus


def rollierend_bericht(roh, jahre):
    if not roh["start"]:
        return None
    e1, eh, s1, sh = (np.array(roh[k]) for k in ("einmal_1x", "einmal_hebel", "spar_1x", "spar_hebel"))
    q = lambda x: {"min": float(x.min()), "p10": float(np.percentile(x, 10)), "p50": float(np.median(x)), "p90": float(np.percentile(x, 90)), "max": float(x.max())}
    schlecht = int(np.argmin(sh))
    return {"jahre": jahre, "fenster": len(e1), "von": roh["start"][0], "bis": roh["start"][-1],
            "einmal_1x": q(e1), "einmal_hebel": q(eh), "spar_1x": q(s1), "spar_hebel": q(sh),
            "hebel_besser_einmal": float((eh > e1).mean()), "hebel_besser_spar": float((sh > s1).mean()),
            "spar_hebel_unter_einzahlung": float((sh < 1.0).mean()), "schlechtester_start": roh["start"][schlecht],
            "verlauf": {"start": roh["start"][::6], "spar_1x": s1[::6].tolist(), "spar_hebel": sh[::6].tolist()}}


def simulation(r1, zins, cfg, rng, drift_pa=0.0, stress_mal=1.0, zins_plus=0.0):
    """Regime-Bootstrap über «jahre»: Sparplan (1 Einheit pro Monat) und Einmalanlage, 1x gegen gehebelt."""
    faktor, tage_n = cfg["faktor"], cfg["jahre"] * TAGE_JAHR
    reg, p, _ = regime(r1)
    p = p.copy()
    if stress_mal != 1.0:
        p[0, 1] = min(p[0, 1] * stress_mal, 0.5)
        p[0, 0] = 1.0 - p[0, 1]
    idx = bootstrap_indizes(reg, p, tage_n, cfg["pfade"], cfg["block"], rng)
    r_basis = r1 + (cfg["dividende_pa"] + drift_pa) / TAGE_JAHR
    r_hebel = hebel_tagesrenditen(r_basis, faktor, cfg["ter"], zins + zins_plus, cfg["leih_aufschlag"])
    n = cfg["pfade"]
    spar = {"1x": np.zeros(n), "hebel": np.zeros(n)}
    einmal = {"1x": np.ones(n), "hebel": np.ones(n)}
    gipfel, tiefster = np.ones(n), np.zeros(n)
    jahr_q = {"1x": [], "hebel": []}
    for t in range(tage_n):
        if t % 21 == 0:
            spar["1x"] += 1.0
            spar["hebel"] += 1.0
        g1, gh = 1.0 + r_basis[idx[:, t]], 1.0 + r_hebel[idx[:, t]]
        spar["1x"] *= g1
        spar["hebel"] *= gh
        einmal["1x"] *= g1
        einmal["hebel"] *= gh
        gipfel = np.maximum(gipfel, einmal["hebel"])
        tiefster = np.minimum(tiefster, einmal["hebel"] / gipfel - 1.0)
        if (t + 1) % TAGE_JAHR == 0:
            ein = (t // 21 + 1)
            for k in ("1x", "hebel"):
                jahr_q[k].append(np.percentile(spar[k] / ein, [5, 25, 50, 75, 95]))
    ein = (tage_n - 1) // 21 + 1
    q = lambda x: {"p5": float(np.percentile(x, 5)), "p25": float(np.percentile(x, 25)), "p50": float(np.median(x)), "p75": float(np.percentile(x, 75)), "p95": float(np.percentile(x, 95))}
    s1, sh = spar["1x"] / ein, spar["hebel"] / ein
    fach = lambda k: {"jahr": list(range(1, cfg["jahre"] + 1)), **{name: [float(z[i]) for z in jahr_q[k]] for i, name in enumerate(("p5", "p25", "p50", "p75", "p95"))}}
    return {"spar_1x": q(s1), "spar_hebel": q(sh), "einmal_1x": q(einmal["1x"]), "einmal_hebel": q(einmal["hebel"]),
            "wk_hebel_schlechter_spar": float((sh < s1).mean()), "wk_hebel_schlechter_einmal": float((einmal["hebel"] < einmal["1x"]).mean()),
            "wk_spar_hebel_unter_einzahlung": float((sh < 1.0).mean()), "wk_spar_1x_unter_einzahlung": float((s1 < 1.0).mean()),
            "max_drawdown_hebel": {"p50": float(np.median(tiefster)), "p5": float(np.percentile(tiefster, 5)), "wk_80": float((tiefster <= -0.8).mean())},
            "faecher_spar_hebel": fach("hebel"), "faecher_spar_1x": fach("1x")}


def analyse(tage, r_index, zins_pa, cfg, etf=None, rng=None):
    """tage/r_index: lange Tageshistorie des Basisindex (Kursindex). zins_pa: Kurzzins je Tag (Dezimal) oder None.
    etf: optional (r_etf, r_basis_gleiche_tage) für die gemessene Abweichung des echten Produkts."""
    rng = rng or np.random.default_rng(1)
    zins = np.full(len(r_index), cfg["kurzzins_ersatz"]) if zins_pa is None else np.where(np.isfinite(zins_pa), zins_pa, cfg["kurzzins_ersatz"])
    faktor = cfg["faktor"]
    kosten = cfg["ter"] + (faktor - 1.0) * (float(np.mean(zins[-TAGE_JAHR:])) + cfg["leih_aufschlag"])
    r1 = r_index + cfg["dividende_pa"] / TAGE_JAHR
    rl = hebel_tagesrenditen(r1, faktor, cfg["ter"], zins, cfg["leih_aufschlag"])
    aus = {"faktor": faktor, "historie": {"von": str(tage[0]), "bis": str(tage[-1]), "jahre": len(tage) / TAGE_JAHR},
           "kennzahlen": {"gesamt": decay_kennzahlen(r1, faktor, kosten), "letzte_3_jahre": decay_kennzahlen(r1[-3 * TAGE_JAHR:], faktor, kosten)},
           "raster": pfad_raster(faktor, kosten)}
    tiefe, _, _ = max_drawdown(np.cumprod(1.0 + np.vstack([r1, rl]), axis=1))
    aus["historie"].update({"max_drawdown_1x": float(tiefe[0]), "max_drawdown_hebel": float(tiefe[1])})
    aus["rollierend"] = [b for b in (rollierend_bericht(rollierend(tage, r1, rl, j), j) for j in (10, 20, cfg["jahre"])) if b]
    varianten = [("basis", "Geschichte wiederholt sich im Mittel", {}),
                 ("tiefer", "Rendite 2 Punkte pro Jahr tiefer", {"drift_pa": -0.02}),
                 ("stress", "Stressphasen doppelt so häufig", {"stress_mal": 2.0}),
                 ("zins", "Finanzierung 2 Punkte teurer", {"zins_plus": 0.02})]
    aus["szenarien"] = []
    for vid, name, arg in varianten:
        s = simulation(r_index, zins, cfg, rng, **arg)
        if vid != "basis":
            s.pop("faecher_spar_hebel"), s.pop("faecher_spar_1x")
        aus["szenarien"].append({"id": vid, "name": name, **s})
    if etf is not None and len(etf[0]) > TAGE_JAHR:
        re, rb = etf
        jahre = len(re) / TAGE_JAHR
        ist = float(np.prod(1.0 + re) ** (1 / jahre) - 1.0)
        basis = float(np.prod(1.0 + rb) ** (1 / jahre) - 1.0)
        naiv = float(np.prod(1.0 + rb) ** (faktor / jahre) - 1.0)
        aus["gemessen"] = {"jahre": jahre, "etf_pa": ist, "basis_pa": basis, "faktor_mal_basis_pa": faktor * basis, "basis_hoch_faktor_pa": naiv,
                           "luecke_pa": ist - naiv, "vol_basis": float(np.std(rb) * np.sqrt(TAGE_JAHR)),
                           "lesehilfe": "Lücke = Rendite des Produkts minus Basis hoch Hebel: Volatility Decay plus Kosten, pro Jahr."}
    aus["annahmen"] = (f"Basis: lange Tageshistorie des US-Aktienmarkts als Näherung für den MSCI USA, plus {cfg['dividende_pa']:.1%} Dividende pro Jahr. "
                       f"Produkt: täglich {faktor:g}-fach, TER {cfg['ter']:.2%}, Finanzierung des Hebels zum Kurzzins plus {cfg['leih_aufschlag']:.2%}. "
                       "Sparplan: jeden Monat gleich viel; Ergebnis als Endwert je eingezahltem Franken, ohne Steuern und Währung.")
    return aus
