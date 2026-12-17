"""Bewertung in Franken: Wechselkurse, Kosten, Vergleich über dasselbe Fenster, Horizonte, Vierfeld, Zeugnis."""
import pytest

from werk import kosten as K
from werk.ausfuehrung import ausfuehren
from werk.bewertung import bewerten, plus_monate, zeugnis
from werk.kurse import leer


def reihe(symbol, tage, schluss, eroeffnung=None, waehrung="USD", div=None):
    r = leer(symbol)
    r["waehrung"] = waehrung
    for i, d in enumerate(tage):
        c = schluss[i]
        o = (eroeffnung or schluss)[i]
        r["d"].append(d)
        r["o"].append(o)
        r["h"].append(max(o, c))
        r["l"].append(min(o, c))
        r["c"].append(c)
        r["v"].append(1e6)
        r["div"].append((div or {}).get(d, 0.0))
    return r


TAGE = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]


def welt_und_fx(welt_kurse=(50, 50, 50, 55)):
    return {
        "IUSQ.DE": reihe("IUSQ.DE", TAGE, list(welt_kurse), waehrung="EUR"),
        "EURCHF=X": reihe("EURCHF=X", TAGE, [0.95] * 4, waehrung="CHF"),
        "USDCHF=X": reihe("USDCHF=X", TAGE, [0.80, 0.80, 0.80, 0.88], waehrung="CHF"),
    }


def call(**k):
    p = {"id": "C-0001", "art": "kauf", "symbol": "ABC", "veroeffentlicht_at": "2026-12-07T06:00:00Z", "einsatz": "normal",
         "ausfuehrung": {"typ": "markt"}, "ausstieg": {}, "horizont_bis": "2027-06-30", "haltungen": [],
         "benchmark_welt": "IUSQ.DE", "benchmark_thema": "IUSQ.DE", "fahrplan": [{"ereignis": "x", "erwartet_bis": "2026-12-09"}]}
    p.update(k)
    return p


def test_laufend_in_chf_mit_wechselkurs_und_kosten():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 100, 100, 110])
    p = call()
    a = ausfuehren(p, reihen["ABC"])
    d = bewerten(p, a, reihen, "2026-12-10")
    brutto = 110 * 0.88 / (100 * 0.80) - 1          # +21 % (Kurs +10 %, Dollar +10 %)
    assert d["ergebnis"]["brutto_chf"] == pytest.approx(brutto, abs=1e-5)
    assert d["ergebnis"]["netto_chf"] == pytest.approx(K.netto_rendite(brutto, 5000, "USD", 0.8, 0.88), abs=1e-5)
    welt = K.netto_rendite(55 / 50 - 1, 5000, "EUR", 0.95, 0.95)
    assert d["ergebnis"]["relativ_welt"] == pytest.approx(d["ergebnis"]["netto_chf"] - welt, abs=1e-5)
    assert d["ergebnis"]["art"] == "laufend"


def test_kosten_mindestgebuehr():
    assert K.handel_chf(100, "USD", 0.8) == pytest.approx(0.8 + 100 * (0.0015 + 0.0025))
    assert K.handel_chf(10000, "CHF") == pytest.approx(8 + 10000 * 0.00075)


def test_realisiert_und_vierfeld():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 100, 100, 130], eroeffnung=[100, 100, 100, 120])
    p = call(haltungen=[{"zeit": "2026-12-09T22:00:00Z", "haltung": "raus"}],
             fahrplan_urteile=[{"punkt": 0, "urteil": "eingetreten", "zeit": "2026-12-10T05:00:00Z"}])
    a = ausfuehren(p, reihen["ABC"])
    assert a["ausstieg"]["kurs"] == 120 and a["ausstieg"]["zur_eroeffnung"]
    d = bewerten(p, a, reihen, "2026-12-10")
    assert d["ergebnis"]["art"] == "realisiert"
    assert d["vierfeld"] == {"kurs": "richtig", "begruendung": "richtig", "feld": "treffer", "fahrplan_quote": 1.0}


def test_warnung_richtig_wenn_hinter_der_welt():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 95, 92, 90])
    p = call(art="warnung", horizont_bis="2026-12-10")
    a = ausfuehren(p, reihen["ABC"])
    d = bewerten(p, a, reihen, "2026-12-10")
    assert d["ergebnis"]["relativ_welt"] > 0
    assert d["vierfeld"]["kurs"] == "richtig"


def test_nicht_ausgefuehrt_verpasst():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 105, 110, 120])
    p = call(ausfuehrung={"typ": "limit", "limit": 90, "gueltig_bis": "2026-12-09"})
    a = ausfuehren(p, reihen["ABC"])
    d = bewerten(p, a, reihen, "2026-12-10")
    assert d["zustand"] == "nicht_ausgefuehrt" and d["verpasst"]["instrument"] > 0


def test_horizont_offen():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100] * 4)
    d = bewerten(call(), ausfuehren(call(), reihen["ABC"]), reihen, "2026-12-10")
    assert d["horizonte"][0] == {"h": "1M", "bis": "2027-01-07", "offen": True}


def test_plus_monate_monatsende():
    assert plus_monate("2026-01-31", 1) == "2026-02-28"
    assert plus_monate("2026-11-30", 3) == "2027-02-28"


def test_zeugnis_zwischenstand_und_qualitaet():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 100, 100, 110])
    p = call()
    e = [{"call": p, "stand": bewerten(p, ausfuehren(p, reihen["ABC"]), reihen, "2026-12-10")}]
    ausg = [{"art": "ausgabe", "kennzahlen": {"aussagen_geprueft": 20, "aussagen_gestrichen": 1, "haltungen_noetig": 4,
                                             "haltungen_fehlend": 0, "kandidat_klar": True}}]
    z = zeugnis(e, ausg, heute="2026-12-10")
    assert z["zwischenstand"] is True and z["n_calls"] == 1 and z["ausgefuehrt"] == 1
    assert z["qualitaet"]["halluzinationsrate"] == 0.05 and z["qualitaet"]["laehmungsrate"] == 0.0
    assert "Zwischenstand" in z["text"]


def test_verzicht_wie_warnung_richtig_wenn_hinter_der_welt():
    """Verzicht (bester Kandidat ohne Kauf, 17.12.2026): positiv, wenn der Titel hinter der Welt bleibt."""
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 95, 92, 90])
    p = call(art="verzicht", horizont_bis="2026-12-10")
    d = bewerten(p, ausfuehren(p, reihen["ABC"]), reihen, "2026-12-10")
    assert d["ergebnis"]["relativ_welt"] > 0
    assert d["ergebnis"]["netto_chf"] is None


def test_verzicht_zu_vorsichtig_wenn_titel_steigt():
    reihen = welt_und_fx()
    reihen["ABC"] = reihe("ABC", TAGE, [100, 110, 118, 125])
    p = call(art="verzicht", horizont_bis="2026-12-10")
    d = bewerten(p, ausfuehren(p, reihen["ABC"]), reihen, "2026-12-10")
    assert d["ergebnis"]["relativ_welt"] < 0
