import pytest
from radar_pro import kosten as ko

FX = {"CHF": 1, "EUR": 0.92, "USD": 0.85, "GBP": 1.10}


def test_mindestgebuehr_greift_bei_kleiner_position():
    # CHF 1000 in der Schweiz: 0.08 % wären 0.80, die Mindestgebühr ist 3; dazu 0.075 % Stempel
    assert ko.handel_chf(1000, "CHF", None, FX) == pytest.approx(3 + 0.75)
    assert ko.pruefung(8, 3.5, 1000, "CHF", None, FX)["mindestgebuehr_greift"] is True


def test_grosse_position_zahlt_den_satz():
    assert ko.handel_chf(10000, "CHF", None, FX) == pytest.approx(8 + 7.5)


def test_ausland_kostet_stempel_und_wechsel():
    # USD: Mindestgebühr 1 USD = 0.85 CHF, Satz 0.08 % = 1.60 > Mindestgebühr; Stempel 0.15 %, Wechsel 0.25 %
    assert ko.handel_chf(2000, "USD", None, FX) == pytest.approx(1.6 + 3 + 5)
    assert ko.hin_und_zurueck_pct(2000, "USD", None, FX) == pytest.approx(0.96)


def test_pence_zaehlt_als_pfund_und_fremde_waehrung_hat_pauschale():
    assert ko.mindestgebuehr_chf("GBp", None, FX) == 5
    assert ko.mindestgebuehr_chf("SEK", None, FX) == 5


def test_mindestgroesse_haelt_den_aufschlag_ein():
    g = ko.mindestgroesse_chf("CHF", None, FX, 0.5)
    satz = sum(ko.anteile("CHF", None).values())
    assert ko.hin_und_zurueck_pct(g, "CHF", None, FX) == pytest.approx(2 * satz * 100 + 0.5, abs=1e-6)
    assert ko.mindestgroesse_chf("USD", None, FX, 0.5) < g   # 1 USD Mindestgebühr erlaubt kleinere Positionen


def test_pruefung_lehnt_ab_wenn_kosten_den_mehrertrag_fressen():
    p = ko.pruefung(4.2, 3.5, 1500, "EUR", None, FX)
    assert not p["ok"] and p["netto_pct"] < 0 and len(p["gruende"]) == 2
    assert ko.pruefung(3.0, 3.5, 1500, "CHF", None, FX)["gruende"] == ["kein Mehrertrag gegenüber dem Markt erwartet"]
    assert ko.pruefung(7.5, 3.5, 1500, "USD", None, FX)["ok"]


def test_eigenes_kostenmodell_ueberschreibt_standard():
    assert ko.handel_chf(1000, "CHF", {"min": {"CHF": 10}}, FX) == pytest.approx(10.75)


def test_tausch_ist_ein_verkauf_plus_ein_kauf():
    assert ko.tausch_pct(2000, "CHF", "USD", None, FX) == pytest.approx(ko.handel_pct(2000, "CHF", None, FX) + ko.handel_pct(2000, "USD", None, FX))
