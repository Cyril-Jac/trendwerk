# -*- coding: utf-8 -*-
"""Tests des Moduls risiko. Alle Daten sind erfunden. Aufruf: python -m pytest module/risiko/tests -q"""
import json, math
import numpy as np
import pytest
from module.risiko import basis, simulation, struktur, stress, hebel, cfd, groesse, daten, demo, lauf

RNG = lambda: np.random.default_rng(11)


# ------------------------------------------------------------------ basis
def test_reihe_sortiert_und_entdoppelt():
    t, k = basis.reihe([86400 * 3, 86400, 86400 + 60, 86400 * 2], [3.0, 1.0, 1.5, None])
    assert [str(x) for x in t] == ["1970-01-02", "1970-01-04"] and list(k) == [1.5, 3.0]


def test_auf_kalender_fuellt_vor_und_laesst_anfang_leer():
    kal = np.array(["2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04"], dtype="datetime64[D]")
    p = basis.auf_kalender(kal, np.array(["2024-01-02", "2024-01-04"], dtype="datetime64[D]"), np.array([10.0, 12.0]))
    assert math.isnan(p[0]) and list(p[1:]) == [10.0, 10.0, 12.0]


def test_renditen_wochenschritt_endet_am_letzten_tag():
    p = np.arange(1.0, 12.0)[:, None]
    assert np.allclose(basis.renditen(p, 5)[:, 0], [6 / 1 - 1, 11 / 6 - 1])


def test_ols_findet_beta():
    rng = RNG()
    x = rng.normal(0, 0.02, 500)
    a, b, r2, n, t = basis.ols(0.001 + 1.7 * x + rng.normal(0, 0.002, 500), x)
    assert abs(b[0] - 1.7) < 0.03 and r2 > 0.95 and n == 500 and t[0] > 20


def test_luecken_fuellen_behaelt_beta_und_echte_werte():
    rng = RNG()
    m = rng.normal(0, 0.01, 2000)
    r = np.c_[1.5 * m + rng.normal(0, 0.005, 2000), m]
    r[:1200, 0] = np.nan
    voll, echt = basis.luecken_fuellen(r, m, rng)
    assert np.isfinite(voll).all() and abs(echt[0] - 0.4) < 1e-9 and np.array_equal(voll[1200:], r[1200:])
    assert abs(basis.ols(voll[:1200, 0], m[:1200])[1][0] - 1.5) < 0.1


def test_var_cvar():
    x = np.arange(-100, 100) / 1000.0
    v, c = basis.var_cvar(x, 0.95)
    assert abs(v + 0.09) < 0.002 and c < v


def test_drawdown_episoden_und_erholung():
    w = np.array([1.0, 1.1, 0.88, 0.99, 1.1, 1.2, 1.08, 1.0])
    e = basis.drawdowns(w)
    assert e[0][0] == pytest.approx(-0.2) and e[0][1:] == (1, 2, 4) and e[1][3] is None
    tiefe, runter, erholt = basis.max_drawdown(np.array([w, w[::-1]]))
    assert tiefe[0] == pytest.approx(-0.2) and runter[0] == 1 and erholt[0] == 2 and math.isnan(erholt[1])


def test_rund_macht_json_tauglich():
    assert json.dumps(basis.rund({"a": np.float64("nan"), "b": [np.int64(2), np.bool_(True)], "c": float("inf")})) == '{"a": null, "b": [2, true], "c": null}'


# ------------------------------------------------------------------ simulation
def markt(n=4000, saat=3):
    return demo.markt_renditen(n, np.random.default_rng(saat))


def test_regime_erkennt_stress_und_matrix_ist_stochastisch():
    m = markt()
    reg, p, vol = simulation.regime(m)
    assert np.allclose(p.sum(axis=1), 1.0) and 0.1 < reg.mean() < 0.3
    assert np.std(m[reg == 1]) > 1.5 * np.std(m[reg == 0]) and p[1, 1] > 0.8      # Stress hält an: Volatilitäts-Cluster


def test_bootstrap_bleibt_im_regime_und_bildet_bloecke():
    reg, p, _ = simulation.regime(markt())
    idx = simulation.bootstrap_indizes(reg, p, 300, 200, 10, RNG(), start=1)
    assert idx.min() >= 0 and idx.max() < len(reg) and (reg[idx[:, 0]] == 1).all()
    anteil_fortsetzung = (np.diff(idx, axis=1) == 1).mean()
    assert 0.7 < anteil_fortsetzung < 0.95
    wechsel = (reg[idx][:, 1:] != reg[idx][:, :-1]).mean()
    assert wechsel < 0.1                                                         # Regime wechseln selten, nicht täglich


def test_monte_carlo_erhaelt_vol_cluster_und_ordnet_quantile():
    m = markt(5000)
    r = np.c_[m, 2 * m]
    cfg = {"pfade": 1500, "tage": 504, "block": 10, "stress_quantil": 0.8, "ewma": 0.94, "saat": 5}
    aus = simulation.monte_carlo(r, m, np.array([0.5, 0.25]), 0.25, 10000.0, cfg)
    f = aus["faecher"]
    assert f["tag"][0] == 0 and f["tag"][-1] == 504 and all(a <= b for a, b in zip(f["p5"], f["p95"]))
    v = {z["tage"]: z for z in aus["var"]}
    assert v[1]["cvar99"] <= v[1]["var99"] <= v[1]["var95"] < 0 and v[252]["var95"] < v[10]["var95"]
    assert v[10]["var95_chf"] == pytest.approx(v[10]["var95"] * 10000.0)
    # Volatilitäts-Cluster: wer im Stress startet, hat über 10 Tage ein klar grösseres Risiko als im ruhigen Regime
    reg, p, _ = simulation.regime(m)
    zehn = lambda start: np.std(m[simulation.bootstrap_indizes(reg, p, 10, 3000, 10, RNG(), start=start)].sum(axis=1))
    assert zehn(1) > 1.6 * zehn(0)
    dd = aus["drawdown"]["1 Jahr"]
    assert dd["p5"] <= dd["p50"] <= 0 and abs(sum(dd["histogramm"]["anteil"]) - 1) < 1e-9 and 0 <= dd["erholung"]["nicht_erholt"] <= 1
    assert aus["historisch"]["episoden"][0]["tiefe"] < -0.2 and aus["regime"]["vol_stress"] > aus["regime"]["vol_ruhig"]


def test_depot_pfade_cfd_gewichte_ueber_eins_und_boden_null():
    r = np.array([[-0.6], [-0.6], [0.1]])
    w = simulation.depot_pfade(r, np.array([[0, 1, 2]]), [2.0], -1.0)
    assert w[0, 0] == pytest.approx(0.0) and (w >= 0).all()


# ------------------------------------------------------------------ struktur
def test_cluster_trennt_zwei_bloecke():
    rng = RNG()
    a, b = rng.normal(0, 0.03, 200), rng.normal(0, 0.03, 200)
    rw = np.c_[a + rng.normal(0, 0.01, 200), b + rng.normal(0, 0.01, 200), a + rng.normal(0, 0.01, 200), b + rng.normal(0, 0.01, 200)]
    c = struktur.korrelation(rw)
    nr, ordnung = struktur.cluster(c, 0.5)
    assert nr[0] == nr[2] != nr[1] == nr[3] and sorted(ordnung) == [0, 1, 2, 3]
    bericht = struktur.cluster_bericht(c, list("ABCD"), [0.1, 0.2, 0.3, 0.4])
    assert len(bericht["gruppen"]) == 2 and sum(g["anteil"] for g in bericht["gruppen"]) == pytest.approx(1.0)
    assert np.allclose(np.diag(bericht["matrix"]), 1.0)


def test_korrelation_zu_wenig_daten_ist_nan():
    rw = np.c_[np.r_[np.full(190, np.nan), RNG().normal(0, 1, 10)], RNG().normal(0, 1, 200)]
    assert math.isnan(struktur.korrelation(rw)[0, 1])


def test_faktoren_finden_markt_und_waehrung():
    rng = RNG()
    n = 156
    px = {k: rng.normal(0, 0.02, n) for k in ("SPY", "IWM", "IWD", "IWF", "MTUM", "QUAL", "XLK", "XLV", "USDCHF", "EURCHF")}
    cfg = {"markt": "SPY", "stil": lauf.KONFIG["proxies"]["stil"], "sektoren": {"XLK": "Technologie", "XLV": "Gesundheit"}, "waehrungen": ["USD", "EUR"]}
    titel = 1.3 * px["SPY"] + 1.0 * px["USDCHF"] + 0.8 * (px["XLK"] - px["SPY"]) + rng.normal(0, 0.004, n)
    kurz = np.r_[np.full(n - 20, np.nan), titel[-20:]]
    aus = struktur.faktoren(np.c_[titel, kurz], px, [0.5, 0.5], ["A", "B"], cfg, {"min_wochen": 40, "ridge": 0.002})
    b = aus["je_titel"][0]["beta"]
    assert 0.3 < b["Markt"] < 0.9                                               # 1.3·Markt + 0.8·(Tech − Markt) = 0.5·Markt + 0.8·Tech
    assert abs(b["USD/CHF"] - 1.0) < 0.1 and aus["je_titel"][0]["sektor"] == "Technologie"
    assert aus["je_titel"][1]["belastbar"] is False and aus["depot"]["USD/CHF"] == pytest.approx(0.5 * b["USD/CHF"])
    assert aus["sektor_neigung"]["Technologie"] > aus["sektor_neigung"]["Gesundheit"]


def pos(sym, art, wert, thema="", cur="USD", hebel=1.0):
    return {"sym": sym, "name": sym, "art": art, "wert_chf": wert, "thema": thema, "waehrung": cur, "waehrung_oek": cur, "hebel": hebel}


def test_konzentrationsampel():
    k = lauf.KONFIG["konzentration"]
    ruhig = [pos("K", "kern", 5000)] + [pos(f"T{i}", "aktie", 500, f"Thema{i}", "CHF") for i in range(10)]
    a = struktur.konzentration(ruhig, 10000.0, [], k)
    assert a["ampel"] == "gruen" and {p["id"]: p for p in a["punkte"]}["eff_n"]["wert"] == pytest.approx(10.0)
    heiss = [pos("K", "kern", 5000, hebel=2.0), pos("A", "cfd", 3000, "KI"), pos("B", "aktie", 800, "KI"), pos("C", "aktie", 700, "KI")]
    b = struktur.konzentration(heiss, 8000.0, [{"titel": ["A", "B"], "anteil": 0.475}], k)
    p = {x["id"]: x for x in b["punkte"]}
    assert b["ampel"] == "rot" and p["groesste"]["ampel"] == "rot" and p["cfd"]["ampel"] == "rot" and p["titel_je_thema"]["ampel"] == "gelb"
    assert p["hebel"]["wert"] == pytest.approx((10000 + 4500) / 8000) and p["hebel"]["ampel"] == "rot"
    assert struktur.waehrungen(heiss, 8000.0)["USD"] == pytest.approx(14500 / 8000)


# ------------------------------------------------------------------ stress
def test_hebel_rendite_decay():
    assert stress.hebel_rendite(0.0, 2.0, 0.2, 252) == pytest.approx(math.exp(-0.04) - 1)      # Index flach, 2x verliert σ²
    assert stress.hebel_rendite(0.1, 1.0, 0.3, 252) == pytest.approx(0.1)                      # ohne Hebel kein Decay
    assert stress.hebel_rendite(-0.6, 2.0, 0.5, 252) > -1.0


def test_fenster_rendite():
    t = np.arange(np.datetime64("2020-01-01"), np.datetime64("2020-01-11"))
    k = np.array([100, 90, 80, 70, 60, 50, 60, 70, 80, 90.0])
    assert stress.fenster_rendite(t, k, "2020-01-01", "2020-01-10") == (pytest.approx(-0.1), pytest.approx(-0.5))
    assert stress.fenster_rendite(t, k, "2008-01-01", "2009-01-01") is None


def test_szenarien_je_position():
    t = np.arange(np.datetime64("2019-01-01"), np.datetime64("2021-01-01"))
    n = len(t)
    crash = np.where((t >= np.datetime64("2020-02-19")) & (t <= np.datetime64("2020-03-23")), -0.012, 0.0005)
    mk = 100 * np.cumprod(1 + crash)
    reihen = {"ALT": (t, 50 * np.cumprod(1 + 1.5 * crash))}
    fx = {"USD": (t, np.linspace(1.0, 0.9, n))}
    p = [pos("ALT", "aktie", 1000, "KI"), pos("NEU", "cfd", 2000, "Rüstung", "EUR"), pos("K", "kern", 5000, hebel=2.0, cur="EUR")]
    p[2]["waehrung_oek"] = "USD"
    szen = [s for s in lauf.KONFIG["szenarien"] if s["id"] in ("covid2020", "waffenstillstand", "ki_blase")]
    aus = {s["id"]: s for s in stress.szenarien(p, reihen, fx, (t, mk), {"ALT": 1.5, "NEU": 0.8}, 8000.0, szen, lauf.KONFIG["hebel"])}
    c = {z["sym"]: z for z in aus["covid2020"]["positionen"]}
    assert c["ALT"]["quelle"] == "echt" and c["ALT"]["lokal"] < aus["covid2020"]["markt"] < -0.2
    assert c["NEU"]["quelle"] == "geschätzt" and c["NEU"]["lokal"] == pytest.approx(0.8 * aus["covid2020"]["markt"])
    assert c["K"]["quelle"] == "nachgebaut" and 2 * aus["covid2020"]["markt"] < c["K"]["lokal"] < 1.5 * aus["covid2020"]["markt"] and c["ALT"]["fx"] < 0
    w = {z["sym"]: z for z in aus["waffenstillstand"]["positionen"]}
    assert w["NEU"]["lokal"] == pytest.approx(0.8 * 0.03 - 0.22) and w["ALT"]["lokal"] > 0 and w["NEU"]["chf"] < -300
    assert aus["waffenstillstand"]["summe_chf"] == pytest.approx(sum(z["chf"] for z in w.values()))
    ki = {z["sym"]: z for z in aus["ki_blase"]["positionen"]}
    assert ki["ALT"]["lokal"] == pytest.approx(1.5 * -0.30 - 0.30) and ki["K"]["lokal"] < -0.5 and aus["ki_blase"]["summe_anteil"] < -0.3


# ------------------------------------------------------------------ hebel
def test_hebel_tagesrenditen_und_kennzahlen():
    r = np.array([0.01, -0.01])
    assert np.allclose(hebel.hebel_tagesrenditen(r, 2.0, 0.0, 0.0, 0.0), [0.02, -0.02])
    assert hebel.hebel_tagesrenditen(np.array([0.0]), 2.0, 0.00504, 0.02, 0.0)[0] == pytest.approx(-(0.00504 + 0.02) / 252)
    k = hebel.decay_kennzahlen(RNG().normal(0.08 / 252, 0.16 / math.sqrt(252), 20000), 2.0, 0.03)
    assert k["decay_pa"] == pytest.approx(k["vol_pa"] ** 2) and k["wachstum_hebel_pa"] < 2 * k["wachstum_1x_pa"]
    assert 0.1 < k["vol_grenze"] < 0.4 and 2 < k["hebel_optimal"] < 5


def test_volatility_decay_im_pfad():
    """Gleicher Endstand des Index, mehr Schwankung -> der 2x-Pfad endet tiefer."""
    ruhig, wild = np.tile([0.001, -0.001], 126), np.tile([0.03, -0.03], 126)
    e = lambda r: np.prod(1 + hebel.hebel_tagesrenditen(r, 2.0, 0, 0, 0)) / np.prod(1 + r) ** 2
    assert e(wild) < e(ruhig) <= 1.0
    raster = hebel.pfad_raster(2.0, 0.0)
    flach = raster["index"].index(0.0)
    assert all(a > b for a, b in zip([z[flach] for z in raster["hebel"]], [z[flach] for z in raster["hebel"]][1:]))


def test_rollierend_sparplan_gegen_handrechnung():
    t = demo.werktage("2000-01-03", np.datetime64("2012-12-31"))
    r = np.full(len(t), 0.0003)
    roh = hebel.rollierend(t, r, 2 * r, 10)
    b = hebel.rollierend_bericht(roh, 10)
    assert b["fenster"] == len(roh["start"]) == 36 and b["hebel_besser_spar"] == 1.0 and b["spar_hebel"]["min"] > b["spar_1x"]["max"] > 1
    assert roh["einmal_1x"][0] == pytest.approx(1.0003 ** (np.searchsorted(t, np.datetime64("2010-01-01")) - 1))


def test_hebel_analyse_ganz():
    m = markt(60 * 252, saat=9)
    t = demo.werktage("1960-01-04")[:len(m)]
    cfg = {**lauf.KONFIG["hebel"], "pfade": 300, "jahre": 30}
    aus = hebel.analyse(t, m, None, cfg, (2 * m[-2000:] - 0.0002, m[-2000:]), RNG())
    assert [s["id"] for s in aus["szenarien"]] == ["basis", "tiefer", "stress", "zins"]
    basis_s, tiefer = aus["szenarien"][0], aus["szenarien"][1]
    assert tiefer["spar_hebel"]["p50"] < basis_s["spar_hebel"]["p50"] and len(basis_s["faecher_spar_hebel"]["jahr"]) == 30
    assert basis_s["spar_hebel"]["p5"] < basis_s["spar_1x"]["p5"] or basis_s["max_drawdown_hebel"]["p50"] < -0.6    # der Hebel verbreitert die Verteilung
    assert basis_s["spar_hebel"]["p95"] > basis_s["spar_1x"]["p95"] and 0 <= basis_s["wk_hebel_schlechter_spar"] <= 1
    assert aus["historie"]["max_drawdown_hebel"] < aus["historie"]["max_drawdown_1x"] < 0
    assert [b["jahre"] for b in aus["rollierend"]] == [10, 20, 30] and aus["gemessen"]["luecke_pa"] < 0


# ------------------------------------------------------------------ cfd
def test_finanzierung_konstanter_kurs():
    t = np.arange(np.datetime64("2026-01-01"), np.datetime64("2026-04-11"))
    kosten, tage = cfd.finanzierung(t, np.full(len(t), 100.0), np.full(len(t), 0.9), 10, "2026-01-01", 0.072, 360)
    assert tage == 99 and kosten == pytest.approx(100 * 10 * 0.9 * 0.072 * 99 / 360)


def cfd_fall(kurs_ende, markt_ende, vix, heute="2026-12-07", frist="2026-12-31"):
    n = 120
    t = demo.werktage("2026-06-01")[:n + len(kurs_ende)]
    rng = RNG()
    k = np.r_[100 + rng.normal(0, 0.8, n), kurs_ende]
    m = np.r_[1000 + rng.normal(0, 3, n), markt_ende]
    p = {"sym": "X.DE", "name": "X", "waehrung": "EUR", "stueck": 10, "einstand": 110.0, "seit": "2026-06-01"}
    return cfd.plan(p, t[:len(k)], k, np.full(len(k), 0.95), m, np.array(vix, dtype=float), heute, 0.08, frist,
                    [{"datum": "2026-12-17", "text": "Zinsentscheid", "art": "Makro"}, {"datum": "2027-06-01", "text": "zu spät", "art": "Makro"}], lauf.KONFIG["cfd"])


def test_cfd_fenster_offen_bei_gutem_dezember():
    a = cfd_fall([101, 103, 104, 106, 108, 109], [1005, 1012, 1020, 1026, 1030, 1034], [19, 18, 18, 17, 16, 15])
    assert a["signal"]["offen"] and a["ampel"] == "gruen" and a["signal"]["punkte"] >= 4
    assert a["gv_chf"] == pytest.approx((109 - 110) * 10 * 0.95) and a["gv_netto_chf"] < a["gv_chf"]
    assert a["finanzierung_woche_chf"] == pytest.approx(109 * 10 * 0.95 * 0.08 * 7 / 360)
    assert a["niveaus"]["einstand_netto"] > 110 and [e["text"] for e in a["ereignisse"]] == ["Zinsentscheid"] and a["tage_bis_frist"] == 24


def test_cfd_warten_stopp_und_frist():
    ruhig = cfd_fall([100, 100.2, 99.9, 100.1, 100, 100.1], [1000, 1001, 999, 1000, 1001, 1000], [22, 22, 23, 23, 24, 24])
    assert not ruhig["signal"]["offen"] and ruhig["ampel"] == "gelb" and "Warten" in ruhig["urteil"]
    stopp = cfd_fall([99, 97, 95, 93, 91, 89], [1000, 995, 990, 985, 980, 975], [22, 24, 26, 28, 30, 32])
    assert stopp["ampel"] == "rot" and "Stopp" in stopp["urteil"]
    frist = cfd_fall([100, 100, 100, 100, 100, 100], [1000] * 6, [20] * 6, heute="2027-01-02")
    assert frist["ampel"] == "rot" and "Zeit-Stopp" in frist["urteil"] and frist["finanzierung_bis_frist_chf"] == 0
    assert cfd.reihenfolge([{"sym": "a", "ampel": "gelb", "finanzierung_woche_chf": 9}, {"sym": "b", "ampel": "gruen", "finanzierung_woche_chf": 1},
                            {"sym": "c", "ampel": "gelb", "finanzierung_woche_chf": 12}]) == ["b", "c", "a"]


# ------------------------------------------------------------------ groesse
def test_kelly_diskret_gegen_formel():
    assert groesse.kelly_diskret([(0.6, 1.0), (0.4, -1.0)]) == pytest.approx(0.2, abs=1e-6)          # p − q bei Quote 1:1
    assert groesse.kelly_diskret([(0.5, 0.1), (0.5, -0.2)]) == 0.0
    assert groesse.kelly_diskret([(30, 0.35), (45, 0.05), (25, -0.25)]) > 0.5
    assert groesse.kelly_stetig(0.08, 0.2, 0.02) == pytest.approx(1.5) and groesse.kelly_stetig(0.01, 0.2, 0.02) == 0.0


def test_mindestgroesse_und_kosten():
    g = {"satz": 0.0008, "min_chf": 3.0, "fx": 0.0025, "stempel": 0.0015}
    m = groesse.mindestgroesse(g, 0.015)
    assert groesse.kosten_modell(m, g) / m == pytest.approx(0.015) and groesse.kosten_modell(m / 2, g) / (m / 2) > 0.015
    assert groesse.mindestgroesse(g, 0.009) is None and groesse.kosten_modell(100000, g) == pytest.approx(2 * 100000 * 0.0048)


def test_positionsgroessen():
    p = [pos("K", "kern", 5000), pos("A", "aktie", 2500), pos("B", "aktie", 100), pos("C", "cfd", 900), pos("D", "aktie", 500)]
    sig = {"A": {"kurs": 100.0, "szen": [(30, 135.0), (45, 105.0), (25, 75.0)]}, "D": {"kurs": 50.0, "szen": [(25, 55.0), (40, 50.0), (35, 30.0)]}}
    aus = groesse.positionsgroessen(p, 10000.0, sig, {"B": 0.3}, {"B": 1.2}, lauf.KONFIG["groesse"], 1000)
    z = {x["sym"]: x for x in aus["positionen"]}
    assert "K" not in z and z["A"]["ziel_anteil"] == 0.10 and z["A"]["urteil"] == "über der Zielgrösse"
    assert z["B"]["urteil"] == "unter der Zielgrösse" and "Beta" in z["B"]["quelle"] and z["C"]["urteil"].startswith("CFD")
    assert z["D"]["kelly_voll"] == 0.0 and "nicht positiv" in z["D"]["urteil"]
    assert all(m["empfohlen_chf"] >= 1000 for m in aus["maerkte"] if m["empfohlen_chf"])


# ------------------------------------------------------------------ daten
def test_saxo_zu_yahoo_und_prozent():
    assert daten.saxo_zu_yahoo("ICHN:xswx") == "ICHN.SW" and daten.saxo_zu_yahoo("03069:xhkg") == "3069.HK" and daten.saxo_zu_yahoo("ABC:xnas") == "ABC"
    assert daten.saxo_zu_yahoo("PAG/U26C60:xeur") is None and daten.saxo_zu_yahoo(None) is None
    assert daten.prozent("8.1 %", 0.07) == pytest.approx(0.081) and daten.prozent("0.5 %", 0.07) == pytest.approx(0.005)
    assert daten.prozent(0.08, 0.07) == 0.08 and daten.prozent(None, 0.07) == 0.07 and daten.waehrung_von("X.TO") == "CAD"


def test_signale_nimmt_juengste_zeile():
    text = ("datum;quelle;sym;name;signal;erw;kurs;cur;p_gut;k_gut;p_mittel;k_mittel;p_schlecht;k_schlecht\n"
            "2026-11-01;s;A;x;H;1;100;USD;30;130;45;105;25;80\n2026-11-30;s;A;x;H;1;110;USD;30;140;45;112;25;85\n2026-11-30;s;B;x;H;1;;USD;;;;;;\n")
    s = daten.signale(text)
    assert s["A"]["kurs"] == 110.0 and s["A"]["szen"][0] == (30.0, 140.0) and "B" not in s


def test_kurse_holen_ohne_netz():
    aus = daten.kurse_holen(["A", "B", None, "A"], holer=lambda s: {"cur": "USD", "t": list(range(10)), "c": [1.0] * 10} if s == "A" else None)
    assert list(aus) == ["A"]


# ------------------------------------------------------------------ ganzer Lauf
@pytest.fixture(scope="module")
def ergebnis():
    ein, roh = demo.eingabe()
    return ein, roh, lauf.rechne(ein, roh)


def test_lauf_ganz_mit_erfundenem_depot(ergebnis):
    ein, roh, e = ergebnis
    assert "fehler" not in e
    json.dumps(e, allow_nan=False)                                               # Edge Function nimmt nur gültiges JSON
    assert len(json.dumps(e)) < 400_000
    d = e["depot"]
    assert sum(p["anteil"] for p in d["positionen"]) > 1.0 and d["brutto"] > 1.5  # CFDs und Hebel-ETF zählen voll
    assert all(s["summe_anteil"] < -0.1 for s in e["stress"] if s["id"] in ("gfc2008", "covid2020", "ki_blase", "taiwan"))
    assert e["datenlage"]["ohne_kurse"] == ["Titel ohne Kurse"] and "Golf Streaming" in e["datenlage"]["kurze_historie"]
    assert {p["sym"] for p in e["cfd"]["plaene"]} == {"CHARLIE.DE", "DELTA.DE", "ECHO.TO", "FOXTROT.DE"} and e["cfd"]["satz"] == 0.075
    assert sorted(e["cfd"]["reihenfolge"]) == sorted(p["sym"] for p in e["cfd"]["plaene"]) and e["cfd"]["frist"] == "2026-12-31"
    assert len(e["stress"]) == 7 and all(len(s["positionen"]) == len(d["positionen"]) for s in e["stress"])
    waffen = next(s for s in e["stress"] if s["id"] == "waffenstillstand")
    rue = [z["lokal"] for z in waffen["positionen"] if z["name"] in ("Charlie Sensorik", "Delta Wehrtechnik")]
    assert all(x < -0.15 for x in rue)
    assert len(e["korrelation"]["matrix"]) == len(e["korrelation"]["namen"]) == len(d["positionen"])
    assert e["faktoren"]["depot"]["Markt"] > 1.0 and e["hebel"]["produkt"] == "Beispiel Hebel-ETF USA 2x" and e["hebel"]["gemessen"]["luecke_pa"] < 0
    assert e["konzentration"]["ampel"] in ("gelb", "rot") and "KI" in e["konzentration"]["themen"]
    assert next(p for p in d["positionen"] if p["name"] == "Bravo Litho")["haltefrist_erfuellt"] is False
    assert e["groesse"]["min_position_chf"] == 1000 and len(e["groesse"]["positionen"]) == len(d["positionen"]) - 1


def test_lauf_ist_reproduzierbar(ergebnis):
    ein, roh, e = ergebnis
    e2 = lauf.rechne(ein, roh)
    assert e2["monte_carlo"]["var"] == e["monte_carlo"]["var"] and e2["hebel"]["szenarien"][0]["spar_hebel"] == e["hebel"]["szenarien"][0]["spar_hebel"]


def test_ein_fehler_stoppt_den_rest_nicht(ergebnis, monkeypatch):
    ein, roh, _ = ergebnis
    monkeypatch.setattr(lauf.hebel, "analyse", lambda *a, **k: 1 / 0)
    e = lauf.rechne(ein, roh)
    assert list(e["fehler"]) == ["hebel"] and "monte_carlo" in e and "cfd" in e


def test_ohne_marktproxy_bricht_der_lauf_klar_ab(ergebnis):
    ein, roh, _ = ergebnis
    with pytest.raises(RuntimeError):
        lauf.rechne(ein, {k: v for k, v in roh.items() if k != "SPY"})


def test_main_ohne_schluessel_und_demo(tmp_path, monkeypatch, capsys):
    monkeypatch.delenv("TRENDWERK_KEY", raising=False)
    assert lauf.main([]) == 3
    assert lauf.main(["--demo", str(tmp_path / "d.json")]) == 0
    aus = capsys.readouterr().out
    assert json.loads((tmp_path / "d.json").read_text(encoding="utf-8"))["demo"] is True
    for wort in ("Alfa", "KERN2X", "5000", "CHARLIE"):                           # Protokoll nennt keine Positionen
        assert wort not in aus


def test_main_schreibt_ueber_edge_function(monkeypatch, capsys):
    ein, roh = demo.eingabe()
    gesendet = {}
    monkeypatch.setenv("TRENDWERK_KEY", "x" * 30)
    monkeypatch.setattr(daten, "eingabe_aus_supabase", lambda k: ein)
    monkeypatch.setattr(daten, "kurse_holen", lambda syms, **kw: {s: roh[s] for s in syms if s in roh})
    monkeypatch.setattr(daten, "anfrage", lambda m, pfad, k, d=None, **kw: gesendet.update({"pfad": pfad, "daten": d, "methode": m}) or {"ok": True})
    assert lauf.main([]) == 0
    d = gesendet["daten"]
    assert gesendet["pfad"] == "/schreiben" and gesendet["methode"] == "POST" and d["dateien"][0]["name"] == "risiko.json"
    assert d["dateien"][0]["inhalt"]["cfd"]["plaene"] and d["lauf"]["lauf"] == "risiko" and d["lauf"]["ergebnis"] == "ok" and len(d["lauf"]["schritte"]) == 9
    aus = capsys.readouterr().out
    assert "gespeichert" in aus and "Alfa" not in aus and "x" * 30 not in aus


def test_kern_ohne_kursreihe_wird_als_hebel_nachgebaut(ergebnis):
    ein, roh, e = ergebnis
    e2 = lauf.rechne(ein, {k: v for k, v in roh.items() if k != "KERN2X.DE"})
    assert e2["datenlage"]["nachgebaut"] == ["Beispiel Hebel-ETF USA 2x"] and "fehler" not in e2
    kern = e2["depot"]["positionen"][0]
    assert 5000 < kern["wert_chf"] < 5400 and 1.6 < kern["beta"] < 2.4           # Wert aus Stück mal Depotkurs, Verhalten wie 2x Markt
    assert e2["monte_carlo"]["var"][0]["var95"] < 0.7 * e["monte_carlo"]["var"][0]["var95"] or e2["monte_carlo"]["historisch"]["vol_pa"] > 0.2
