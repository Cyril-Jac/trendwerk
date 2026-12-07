"""Depot-Sicht mit erfundenen Zahlen: Gewichte, Schattendepot, Lose und «du gegen den Autor»."""
import pytest

from werk.depot import aufteilung, lose, schattendepot, vergleich, zeitgewichtet, zuordnen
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
