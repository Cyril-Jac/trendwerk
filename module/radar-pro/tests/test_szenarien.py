import datetime as dt
import pytest
from radar_pro.basis import PARAMETER
from radar_pro.szenarien import auf_sechs_monate, grunderwartung, risiko_stand, szenarien, teilnoten

HEUTE = dt.date(2026, 12, 7)
MARKT = {"m": {"frage": "?", "ja": 0.45, "ende": "2027-12-31", "geschlossen": False}}


def test_drei_szenarien_treffen_mittelwert_und_streuung():
    s = szenarien(100.0, 6.0, 0.40)
    z = s["szenarien"]
    assert [z[n]["p"] for n in ("gut", "mittel", "schlecht")] == [25, 50, 25]
    assert s["erwartung_pct"] == pytest.approx(6.0, abs=0.1)
    varianz = sum(z[n]["p"] / 100 * (z[n]["rendite_pct"] - 6.0) ** 2 for n in z)
    assert varianz ** 0.5 == pytest.approx(s["sigma6_pct"], rel=0.01)
    assert z["gut"]["kurs"] == pytest.approx(100 * (1 + z["gut"]["rendite_pct"] / 100), abs=0.01)
    assert z["schlecht"]["rendite_pct"] <= -0.7 * s["sigma6_pct"]          # Plausibilitätsgrenze aus dem Auftrag an die Research-Agenten


def test_ohne_schwankung_keine_szenarien():
    assert szenarien(100, 5, None) is None and szenarien(100, None, 0.3) is None


def test_skaliertes_risiko_folgt_dem_markt():
    r = {"ereignis": "Rezession", "p_pct": 18, "wirkung_pct": -15, "pm": {"slug": "m", "basis": 0.38, "richtung": 1, "modus": "skaliert"}}
    s = risiko_stand(r, MARKT, HEUTE)
    assert s["p_pct"] == pytest.approx(18 * 0.45 / 0.38, abs=0.1) and s["quelle"] == "Prognosemarkt (skaliert)"
    gegen = risiko_stand({**r, "pm": {**r["pm"], "richtung": -1}}, MARKT, HEUTE)
    assert gegen["p_pct"] == pytest.approx(18 * 0.55 / 0.62, abs=0.1)


def test_direkter_markt_wird_auf_sechs_monate_umgerechnet():
    s = risiko_stand({"ereignis": "x", "p_pct": 30, "wirkung_pct": -10, "slug": "m", "modus": "direkt"}, MARKT, HEUTE)
    tage = (dt.date(2027, 12, 31) - HEUTE).days
    assert s["p_pct"] == pytest.approx(100 * (1 - 0.55 ** (183 / tage)), abs=0.1)
    assert auf_sechs_monate(0.2, "2027-03-01", HEUTE) == 0.2               # kürzer als sechs Monate: bleibt


def test_ohne_markt_bleibt_die_schaetzung_und_ist_so_benannt():
    s = risiko_stand({"ereignis": "Chef geht", "p_pct": 10, "wirkung_pct": -20}, MARKT, HEUTE)
    assert s["p_pct"] == 10 and s["quelle"] == "eigene Schätzung"
    weg = risiko_stand({"ereignis": "x", "p_pct": 10, "wirkung_pct": -5, "pm": {"slug": "fehlt", "verknuepft": "2026-12-01"}}, MARKT, HEUTE)
    assert weg["p_pct"] == 10 and "ohne aktuellen Stand" in weg["quelle"]
    zu = risiko_stand({"ereignis": "x", "p_pct": 10, "wirkung_pct": -5, "slug": "m"}, {"m": {**MARKT["m"], "geschlossen": True}}, HEUTE)
    assert zu["p_pct"] == 10


def test_gestiegene_marktwahrscheinlichkeit_senkt_die_mitte():
    r = [{"ereignis": "Rezession", "p_basis_pct": 18, "p_pct": 28, "wirkung_pct": -15}]
    s = szenarien(100, 6.0, 0.4, r)
    assert s["risiko_schub_pct"] == pytest.approx(-1.5) and s["szenarien"]["mittel"]["rendite_pct"] == pytest.approx(4.5)
    assert s["groesstes_risiko"] == "Rezession" and s["risiko_last_pct"] == pytest.approx(-4.2)


def test_grunderwartung_reihenfolge():
    p = dict(PARAMETER)
    data = {"basis_meta": {"drift": 3.5, "a": 3.4}, "markt_mom": 0.1, "basis": {"A": {"e": 6.0, "note": 0.7, "teile": {"trend": 1}}},
            "zustand": {"A": {"erw": 5.0, "signal": "Halten"}}, "kennzahlen": {"B": {"rev90": 0.15, "kgv_erwartet": 18}}}
    assert grunderwartung("A", {}, data, p)["e"] == 5.0                     # Zustand (mit Schwarm) vor Grundmodell
    data["zustand"] = {}
    assert grunderwartung("A", {}, data, p)["quelle"] == "Grundmodell"
    g = grunderwartung("B", {"mom": 0.7, "vom_hoch": -0.02, "vol": 0.3}, data, p)
    assert g["quelle"].startswith("eigene Rechnung") and g["e"] == pytest.approx(3.5 + 3.4 * (0.25 * 1 + 0.30 * 1 + 0.10 * 0) / 0.95, abs=0.01)
    assert grunderwartung("C", {}, data, p) is None
    assert grunderwartung("B", {"mom": 0.7, "vom_hoch": -0.02, "vol": 0.9}, data, p)["e"] == pytest.approx(g["e"] - 1.5, abs=0.01)   # Lotterie-Abzug


def test_teilnoten_trend_zaehlt_nur_nahe_am_hoch():
    assert teilnoten({"mom": 0.7, "vom_hoch": -0.40}, {}, 0.1)["trend"] == 0
    assert teilnoten({"mom": 0.7, "vom_hoch": -0.05}, {}, 0.1)["trend"] == 1
