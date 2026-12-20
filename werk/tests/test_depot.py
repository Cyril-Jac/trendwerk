"""Depot-Sicht mit erfundenen Zahlen: Gewichte, Schattendepot, Lose und «du gegen den Autor»."""
import pytest

from werk.depot import aufteilung, buchung_chf, lose, schattendepot, verlauf_vergleich, vergleich, zeitgewichtet, zerlegung, zuordnen
from werk.kurse import leer


def reihe(symbol, tage, kurse, w="EUR"):
    r = leer(symbol)
    r["waehrung"] = w
    for d, c in zip(tage, kurse):
        for k, v in (("d", d), ("o", c), ("h", c), ("l", c), ("c", c), ("v", 1), ("div", 0.0)):
            r[k].append(v)
    return r


T = ["2026-12-01", "2026-12-02", "2026-12-03"]
REIHEN = {"IUSQ.DE": reihe("IUSQ.DE", T, [100, 110, 121]), "CL2.PA": reihe("CL2.PA", T, [10, 10, 10]),
          "EURCHF=X": reihe("EURCHF=X", T, [1.0, 1.0, 1.0], "CHF")}


def test_gewichte_nach_engagement_mit_hebel_und_cfd():
    pos = [{"symbol": "AAA:xetr", "name": "A", "art": "Etf", "wert_chf": 600, "engagement_chf": 600, "waehrung": "EUR"},
           {"symbol": "BBB:xnas", "name": "B", "art": "Stock", "wert_chf": 300, "engagement_chf": 300, "waehrung": "USD"},
           {"symbol": "CCC:xetr", "name": "C", "art": "CFD", "wert_chf": -50, "engagement_chf": 400, "waehrung": "EUR"}]
    a = aufteilung(pos, 150, {"AAA:xetr": 2}, [{"symbol": "AAA.DE", "saxo": "AAA:xetr", "thema": "Welt", "region": "USA"}])
    assert a["depotwert_chf"] == 1000
    g = {p["saxo"]: p["gewicht"] for p in a["positionen"]}
    assert g == {"AAA:xetr": 1.2, "BBB:xnas": 0.3, "CCC:xetr": 0.4}
    assert a["hebel"] == pytest.approx(1.9)
    assert a["nach"]["thema"][0] == {"name": "Welt", "chf": 1200.0, "gewicht": 1.2}
    assert a["positionen"][1]["region"] == "Europa"   # CFD auf Xetra ohne Stammdaten → Vorschlag aus der Börse


def test_schattendepot_und_zeitgewichtet_mit_einzahlung():
    v = [{"datum": T[0], "wert_chf": 1000, "einzahlungen_chf": 0}, {"datum": T[1], "wert_chf": 1100, "einzahlungen_chf": 0},
         {"datum": T[2], "wert_chf": 1500, "einzahlungen_chf": 300}]
    s = schattendepot(v, REIHEN, "IUSQ.DE")
    assert [x["wert"] for x in s] == [1000, 1100, 1510]
    z = zeitgewichtet(v)
    assert z[-1]["index"] == pytest.approx(100 * 1.1 * (1200 / 1100))
    assert [x["index"] for x in s] == [100, 110, 121]


def test_verlauf_vergleich_rendite_ohne_einzahlungen():
    """Rendite des Schattendepots zeitgewichtet: die Einzahlung von 300 zählt nicht als Gewinn (vorher +51 %)."""
    v = [{"datum": T[0], "wert_chf": 1000, "einzahlungen_chf": 0}, {"datum": T[1], "wert_chf": 1100, "einzahlungen_chf": 0},
         {"datum": T[2], "wert_chf": 1500, "einzahlungen_chf": 300}]
    r = verlauf_vergleich(v, REIHEN)["rendite"]
    assert r["welt"] == pytest.approx(0.21) and r["kern"] == pytest.approx(0.0)
    assert r["depot"] == pytest.approx(1.1 * 1200 / 1100 - 1, abs=1e-5)


def test_lose_fifo_und_vergleich():
    trades = [{"id": "1", "datum": T[0], "symbol": "XYZ:xnas", "richtung": "Kauf", "menge": 10, "betrag_chf": -1000},
              {"id": "2", "datum": T[1], "symbol": "XYZ:xnas", "richtung": "Verkauf", "menge": 5, "betrag_chf": 600},
              {"id": "3", "datum": T[0], "symbol": "OPT/X:xeur", "richtung": "Kauf", "menge": 1, "betrag_chf": -10}]
    l = lose(trades, set())
    assert len(l) == 1 and l[0]["rest"] == 5 and l[0]["verkaeufe"][0]["erloes_chf"] == 600
    pos = [{"symbol": "XYZ:xnas", "menge": 5, "wert_chf": 650}]
    calls = [{"id": "C-0001", "art": "kauf", "symbol": "XYZ", "veroeffentlicht_at": "2026-11-28T06:00:00Z",
              "stand": {"einstieg": {"datum": T[0]}, "ergebnis": {"relativ_welt": 0.02}}}]
    v = vergleich(trades, pos, set(), calls, [], REIHEN, "2026-11-01", T[2])
    los = v["lose"][0]
    assert los["art"] == "gefolgt" and los["call_id"] == "C-0001"
    assert los["rendite"] == pytest.approx(0.25)
    assert los["welt"] == pytest.approx((500 * 1.1 + 500 * 1.21) / 1000 - 1)
    assert v["gefolgt"]["autor_dieselben_calls"]["mittel_relativ_welt"] == 0.02
    assert v["ignoriert"]["n"] == 0


def test_manuelle_zuordnung_gilt():
    los = {"trade_id": "9", "symbol": "XYZ:xnas", "datum": T[0]}
    assert zuordnen(los, [], {"9": {"art": "gefolgt", "call_id": "C-0002"}}) == ("gefolgt", "C-0002")
    assert zuordnen(los, [], {}) == ("eigene_idee", None)


FX = {"USDCHF=X": reihe("USDCHF=X", ["2026-01-05", "2026-06-01", "2026-12-01"], [0.80, 0.84, 0.86], "CHF"),
      "EURCHF=X": reihe("EURCHF=X", ["2026-01-05", "2026-06-01", "2026-12-01"], [0.94, 0.93, 0.93], "CHF")}


def test_buchung_in_chf_oder_fremdwaehrung():
    # 10 × 100 USD zu 0.80: in CHF gebucht (805 = 800 + 5 Gebühr) oder vom USD-Konto (1'004 USD = 1'000 + 4 Gebühr)
    assert buchung_chf(-805, 10, 100, 0.80, True) == ("chf", 805)
    art, chf = buchung_chf(-1004, 10, 100, 0.80, True)
    assert art == "lokal" and chf == pytest.approx(803.2)
    assert buchung_chf(-1003, 10, 100, 1.0, True) == ("chf", 1003)        # Franken-Titel: nichts umzurechnen
    assert buchung_chf(795, 10, 100, 0.80, False) == ("chf", 795)         # Verkauf: Erlös abzüglich Gebühr


def test_split_veraendert_offene_lose_statt_zu_verkaufen():
    trades = [{"id": "1", "datum": "2026-01-05", "symbol": "NF:xnas", "richtung": "Kauf", "menge": 1, "kurs": 1000, "betrag_chf": -805},
              {"id": "2", "datum": "2026-06-01", "symbol": "NF:xnas", "richtung": "Verkauf", "menge": 1, "kurs": 1100, "betrag_chf": 1100},
              {"id": "3", "datum": "2026-06-01", "symbol": "NF:xnas", "richtung": "Kauf", "menge": 10, "kurs": 110, "betrag_chf": -1100}]
    l = lose(trades, set(), FX, {"NF:xnas": "USD"})
    assert len(l) == 1 and l[0]["datum"] == "2026-01-05" and l[0]["rest"] == pytest.approx(10)
    assert l[0]["preis"] == pytest.approx(100) and l[0]["kosten_chf"] == 805 and l[0]["gebuehr_chf"] == pytest.approx(5)


def test_zerlegung_kurs_waehrung_kosten_und_cfd():
    trades = [{"id": "1", "datum": "2026-01-05", "symbol": "US:xnas", "richtung": "Kauf", "menge": 10, "kurs": 100, "betrag_chf": -805},
              {"id": "2", "datum": "2026-01-05", "symbol": "EU:xetr", "richtung": "Kauf", "menge": 5, "kurs": 200, "betrag_chf": -1004},
              {"id": "3", "datum": "2026-06-01", "symbol": "CF:xetr", "richtung": "Kauf", "menge": 15, "kurs": 90, "betrag_chf": -15}]
    w = {"US:xnas": "USD", "EU:xetr": "EUR", "CF:xetr": "EUR"}
    l = lose(trades, {"CF:xetr"}, FX, w, mit_cfd=True)
    eig = lambda s: [x for x in l if x["symbol"] == s]
    # USD-Aktie: heute 90 USD zu 0.86 → Wert 774; Saxo zeigt nur den Kurs (−80 zum Kauf-Wechselkurs)
    z = zerlegung({"art": "Aktie", "menge": 10, "kurs": 90, "wert_chf": 774, "gv_chf": -80, "einstand_chf": 854}, eig("US:xnas"))
    assert z["kurs_chf"] == pytest.approx(-80) and z["waehrung_chf"] == pytest.approx(54) and z["kosten_chf"] == pytest.approx(5)
    assert z["total_chf"] == pytest.approx(774 - 805) and z["investiert_chf"] == pytest.approx(805)
    assert z["pct"] == pytest.approx((774 - 805) / 805, abs=1e-5) and z["fx_kauf"] == 0.8 and z["vollstaendig"]
    # EUR-Titel, vom EUR-Konto bezahlt: Gebühr 4 EUR zu 0.94
    e = zerlegung({"art": "ETF", "menge": 5, "kurs": 220, "wert_chf": 1023, "gv_chf": 93, "einstand_chf": 930}, eig("EU:xetr"))
    assert e["kosten_chf"] == pytest.approx(3.76) and e["total_chf"] == pytest.approx(1023 - 1004 * 0.94)
    assert e["kurs_chf"] + e["waehrung_chf"] - e["kosten_chf"] == pytest.approx(e["total_chf"], abs=0.02)
    # CFD: Saxos G/V minus Courtage, keine Währung, Finanzierung unbekannt
    c = zerlegung({"art": "CFD", "menge": 15, "kurs": 100, "wert_chf": 139.5, "gv_chf": 139.5}, eig("CF:xetr"))
    assert (c["art"], c["kosten_chf"], c["total_chf"], c["waehrung_chf"], c["finanzierung_chf"]) == ("cfd", 15, 124.5, None, None)
    # ohne passende Lose: Saxos Zahlen, als unvollständig markiert
    f = zerlegung({"art": "Aktie", "menge": 3, "kurs": 50, "wert_chf": 120, "gv_chf": -30, "einstand_chf": 150}, [])
    assert (f["total_chf"], f["pct"], f["vollstaendig"], f["waehrung_chf"]) == (-30, -0.2, False, None)
    # Einstandskurs: Kaufkurs der offenen Lose in der Währung des Titels; ohne passende Lose keiner
    assert (z["einstandskurs"], e["einstandskurs"], c["einstandskurs"], f["einstandskurs"]) == (100, 200, 90, None)


def test_einstandskurs_fifo_nach_teilverkauf():
    from werk.depot import einstandskurs
    offen = [{"rest": 4, "preis": 100.0}, {"rest": 6, "preis": 120.0}]
    assert einstandskurs(offen, 10) == 112.0
    assert einstandskurs(offen, 12) is None                     # Lose decken die Menge nicht: lieber keiner als ein falscher
    assert einstandskurs([{"rest": 5, "preis": None}], 5) is None


def test_gv_pct_als_bruch_aus_franken():
    a = aufteilung([{"symbol": "A:xnas", "name": "A", "art": "Stock", "wert_chf": 90, "einstand_chf": 120, "gv_chf": -30, "gv_pct": -25}],
                   10, {}, [])
    assert a["positionen"][0]["gv_pct"] == -0.25


def test_tief_schreibt_nur_tage_vor_dem_archivbeginn(monkeypatch):
    import datetime as dt
    from werk import lauf
    heute = dt.date.today()
    tage = [(heute - dt.timedelta(days=i)).isoformat() for i in range(2000, -1, -1)]
    reihe = {"symbol": "XYZ", "d": tage, "o": [1.0] * len(tage), "h": [1.0] * len(tage), "l": [1.0] * len(tage), "c": [1.0] * len(tage),
             "div": [0] * len(tage), "v": [0] * len(tage), "waehrung": "USD"}
    aufrufe = []
    monkeypatch.setattr(lauf, "yahoo", lambda s, tage, sitzung=None: aufrufe.append(s) or reihe)
    monkeypatch.setattr(lauf.time, "sleep", lambda x: None)
    monkeypatch.setattr(lauf, "quellen_schluessel", lambda: {})
    beginn = (heute - dt.timedelta(days=800)).isoformat()
    K = lauf.Kurse({"XYZ": beginn, "ALT": (heute - dt.timedelta(days=1900)).isoformat()})
    n = K.tief({"XYZ", "ALT"}, jahre=5)
    assert aufrufe == ["XYZ"]                                    # ALT reicht schon 5 Jahre zurück
    assert n == len([d for d in tage if d < beginn]) and all(z["datum"] < beginn for z in K.zu_schreiben)
    assert K.abdeckung["XYZ"] == tage[0]
    assert K.tief({"XYZ"}, jahre=5) == 0                         # beim nächsten Lauf nichts mehr
