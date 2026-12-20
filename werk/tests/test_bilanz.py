"""Bilanz aus Saxo-Buchungen mit erfundenen Zahlen: Gebühren, Dividenden, CFD-Finanzierung je Position und die
Rückschau seit Eröffnung (Depotwert minus Einzahlungen geht ohne Rest auf)."""
import pytest

from werk.depot import bilanz_je_titel, bilanz_position, rueckschau, teil_von, titel_schluessel


def b(i, datum, typ, chf, symbol="", asset="", klasse="NotAssigned/NotAssigned"):
    return {"id": str(i), "datum": datum, "typ": typ, "betrag_chf": chf, "symbol": symbol, "asset": asset, "name": symbol, "klasse": klasse}


BUCHUNGEN = [
    b(1, "2025-02-03", "Cash Amount", 6000.0, "CASHDEPWI", "Cash"),
    # Aktie in Fremdwährung: Kauf, Courtage, Stempel, Dividende mit Quellensteuer
    b(2, "2025-02-03", "Share Amount", -1000.0, "AAA:xnas", "Stock"),
    b(3, "2025-02-03", "Commission", -5.0, "AAA:xnas", "Stock", "TransactionCosts/TransactionCosts"),
    b(4, "2025-02-03", "Swiss Stamp Duty Foreign", -1.5, "AAA:xnas", "Stock", "TransactionCosts/TransactionCosts"),
    b(5, "2025-06-01", "Corporate Actions - Cash Dividends", 20.0, "AAA:xnas", "Stock", "OngoingPayment/NotAssigned"),
    b(6, "2025-06-01", "Corporate Actions - Withholding Tax", -3.0, "AAA:xnas", "Stock", "TransactionCosts/TransactionCosts"),
    # CFD: Courtage, Finanzierung über Nacht, Dividendenausgleich, eine neue Gebührenart nach Kostenklasse
    b(7, "2025-03-03", "Commission", -12.0, "CCC:xetr", "CfdOnStock", "TransactionCosts/TransactionCosts"),
    b(8, "2025-11-30", "Client CFD Finance", -40.0, "CCC:xetr", "CfdOnStock", "OngoingCharges/OngoingCosts"),
    b(9, "2025-12-10", "Client CFD Finance", -8.0, "CCC:xetr", "CfdOnStock", "OngoingCharges/OngoingCosts"),
    b(10, "2025-05-14", "CFD Cash Adjustment", 8.0, "CCC:xetr", "CfdOnStock", "OngoingPayment/NotAssigned"),
    b(11, "2025-05-14", "CFD Cash Adjustment", -2.0, "CCC:xetr", "CfdOnStock", "TransactionCosts/TransactionCosts"),
    b(12, "2025-07-01", "French Financial Transaction Tax", -1.0, "CCC:xetr", "CfdOnStock", "TransactionCosts/TransactionCosts"),
    # verkaufter Titel: Kauf, Verkauf, Courtage beidseitig; Split als Verkauf und Kauf am selben Tag zählt nicht doppelt
    b(13, "2025-04-01", "Share Amount", -500.0, "OLD:xswx", "Etf"),
    b(14, "2025-04-01", "Commission", -3.0, "OLD:xswx", "Etf", "TransactionCosts/TransactionCosts"),
    b(15, "2025-05-01", "Share Amount", 500.0, "OLD:xswx", "Etf"),
    b(16, "2025-05-01", "Share Amount", -500.0, "OLD:xswx", "Etf"),
    b(17, "2025-09-01", "Share Amount", 560.0, "OLD:xswx", "Etf"),
    b(18, "2025-09-01", "Commission", -3.0, "OLD:xswx", "Etf", "TransactionCosts/TransactionCosts"),
    # Konto: Zinsen, Depotgebühr, Auszahlung
    b(19, "2025-08-01", "Client Interest", -4.0),
    b(20, "2025-08-01", "Swiss Withholding Tax Interest", -0.5),
    b(21, "2025-03-03", "Client Custody Fee", -0.2),
    b(22, "2025-10-01", "Cash Amount", -100.0, "CASHDEPWI", "Cash"),
]


def test_teil_nach_typ_und_kostenklasse():
    assert teil_von({"typ": "Client CFD Finance", "symbol": "X", "asset": "CfdOnStock"}) == "finanzierung"
    assert teil_von({"typ": "Neu", "symbol": "X", "asset": "Stock", "klasse": "TransactionCosts/TransactionCosts"}) == "gebuehren"
    assert teil_von({"typ": "Neu", "symbol": "X", "asset": "CfdOnStock", "klasse": "OngoingCharges/OngoingCosts"}) == "finanzierung"
    assert teil_von({"typ": "Neu", "symbol": "X", "asset": "Stock", "klasse": "NotAssigned/NotAssigned"}) == "uebrige"
    assert teil_von({"typ": "Neu", "symbol": "", "asset": ""}) == "konto_uebrige"


def test_bilanz_je_titel():
    titel, konto = bilanz_je_titel(BUCHUNGEN, "2025-12-20")
    a = titel[titel_schluessel("AAA:xnas", False)]
    assert a["teile"] == {"kurs": -1000.0, "gebuehren": -6.5, "dividenden": 17.0, "finanzierung": 0.0, "uebrige": 0.0}
    assert a["eingesetzt_chf"] == 1000.0
    c = titel[titel_schluessel("CCC:xetr", True)]
    assert c["teile"] == {"kurs": 0.0, "gebuehren": -13.0, "dividenden": 6.0, "finanzierung": -48.0, "uebrige": 0.0}
    assert c["finanzierung_30t"] == -48.0 and c["eingesetzt_chf"] is None
    o = titel[titel_schluessel("OLD:xswx", False)]
    assert o["eingesetzt_chf"] == 500.0            # der Split am 01.05. verdoppelt nichts
    assert o["total_chf"] == 54.0
    assert konto == {"einzahlungen": 5900.0, "zinsen": -4.5, "kontogebuehren": -0.2, "konto_uebrige": 0.0}


def test_bilanz_position_aktie_mit_zerlegung_und_cfd():
    titel, _ = bilanz_je_titel(BUCHUNGEN, "2025-12-20")
    p = {"saxo": "AAA:xnas", "art": "Aktie", "wert_chf": 1200.0, "gv_chf": 230.0}
    z = {"art": "kasse", "vollstaendig": True, "kurs_chf": 150.0}
    r = bilanz_position(p, titel[titel_schluessel("AAA:xnas", False)], z)
    assert r["kurs_und_waehrung_chf"] == 200.0 and r["kurs_chf"] == 150.0 and r["waehrung_chf"] == 50.0
    assert r["total_chf"] == pytest.approx(200 - 6.5 + 17)
    assert r["pct"] == pytest.approx(210.5 / 1000)
    c = {"saxo": "CCC:xetr", "art": "CFD", "wert_chf": -100.0, "gv_chf": -100.0}
    rc = bilanz_position(c, titel[titel_schluessel("CCC:xetr", True)])
    assert rc["total_chf"] == pytest.approx(-100 - 13 + 6 - 48)
    assert rc["pct"] is None and rc["finanzierung_30t_chf"] == -48.0
    assert bilanz_position(p, None) is None
    # nach einem Teilverkauf keine Aufteilung in Kurs und Währung (die Zerlegung gilt nur für die offenen Lose)
    assert bilanz_position(p, titel[titel_schluessel("AAA:xnas", False)], z, True)["waehrung_chf"] is None


def test_rueckschau_geht_auf():
    titel, konto = bilanz_je_titel(BUCHUNGEN, "2025-12-20")
    pos = [{"saxo": "AAA:xnas", "art": "Aktie", "wert_chf": 1200.0, "gv_chf": 230.0},
           {"saxo": "CCC:xetr", "art": "CFD", "wert_chf": -100.0, "gv_chf": -100.0}]
    for p in pos:
        p["bilanz"] = bilanz_position(p, titel[titel_schluessel(p["saxo"], p["art"] == "CFD")])
    cash = sum(x["betrag_chf"] for x in BUCHUNGEN)          # Cash = Summe aller Buchungen, ohne Wechselkurseffekt
    depotwert = 1200.0 - 100.0 + cash
    r = rueckschau(pos, titel, konto, depotwert, [{"datum": "2025-02-03"}, {"datum": "2025-12-19"}])
    assert r["einzahlungen_chf"] == 5900.0
    assert r["gewinn_chf"] == pytest.approx(depotwert - 5900)
    assert r["rest_chf"] == pytest.approx(0.0, abs=0.01)
    assert r["abgeschlossen_chf"] == 54.0 and [x["symbol"] for x in r["abgeschlossen"]] == ["OLD:xswx"]
    assert r["gebuehren_chf"] == pytest.approx(-6.5 - 13 - 6) and r["finanzierung_chf"] == -48.0 and r["dividenden_chf"] == 23.0
    assert r["vollstaendig"] and r["seit"] == "2025-02-03"


def test_rueckschau_ohne_buchungen_aus_der_zeitreihe():
    r = rueckschau([], {}, {}, 1100.0, [{"datum": "2025-02-03", "einzahlungen_chf": 1000.0}])
    assert r["gewinn_chf"] == 100.0 and not r["vollstaendig"]
    assert rueckschau([], {}, {}, 1100.0, [{"datum": "2025-02-03"}]) == {"vollstaendig": False}
