"""Kurse, Quellen, Entwurfsprüfung und Lauf-Helfer mit erfundenen Daten."""
import datetime as dt

from werk import kursbild, quellen
from werk.kurse import aus_ezb, aus_ezb_xml, aus_stooq, aus_yahoo, ezb_chf, gegenpruefen, leer, stooq, stooq_symbol, umsatz_median, zusammenfuehren
from werk.lauf import anlaesse_fuer, festhalten
from werk.pruefen import pruefen, zahlen_in
from werk.tests import attrappen as A


def test_yahoo_lokales_datum_pence_und_dividende():
    ts = int(dt.datetime(2026, 12, 7, 8, 0, tzinfo=dt.timezone.utc).timestamp())
    res = {"meta": {"symbol": "ABC.L", "currency": "GBp", "gmtoffset": 0, "longName": "Erfunden plc"},
           "timestamp": [ts, ts + 86400], "events": {"dividends": {str(ts + 86400): {"date": ts + 86400, "amount": 12.0}}},
           "indicators": {"quote": [{"open": [1000, 1010], "high": [1020, 1030], "low": [990, 1000], "close": [1005, None], "volume": [5, 6]}]}}
    r = aus_yahoo(res)
    assert r["waehrung"] == "GBP" and r["d"] == ["2026-12-07"] and r["c"] == [10.05] and r["o"] == [10.0]
    # Sydney: Kerze um 23:00 UTC gehört zum nächsten Kalendertag
    ts2 = int(dt.datetime(2026, 12, 6, 23, 0, tzinfo=dt.timezone.utc).timestamp())
    r2 = aus_yahoo({"meta": {"symbol": "X.AX", "currency": "AUD", "gmtoffset": 39600}, "timestamp": [ts2],
                    "indicators": {"quote": [{"open": [1], "high": [1], "low": [1], "close": [1], "volume": [1]}]}})
    assert r2["d"] == ["2026-12-07"]


def test_stooq_und_gegenpruefung():
    z = aus_stooq("Date,Open,High,Low,Close,Volume\n2026-12-07,1,2,0.5,10.1,100\n", "ABC")
    e = leer("ABC")
    e["d"], e["c"] = ["2026-12-07"], [10.0]
    assert gegenpruefen(e, z) == {"2026-12-07": round((10.0 / 10.1 - 1) * 100, 3)}
    assert aus_stooq("Exceeded the daily hits limit", "ABC")["d"] == []
    assert stooq_symbol("BRK-B") == "brk.b.us" and stooq_symbol("SAP.DE") == "sap.de" and stooq_symbol("ROG.SW") is None


def test_zusammenfuehren_behaelt_archivtage():
    alt, neu = leer("A"), leer("A")
    for r, tage in ((alt, ["2026-12-01", "2026-12-02"]), (neu, ["2026-12-02", "2026-12-03"])):
        for d in tage:
            for k, v in (("d", d), ("o", 1), ("h", 1), ("l", 1), ("c", 2 if r is neu else 1), ("v", 1), ("div", 0)):
                r[k].append(v)
    m = zusammenfuehren(alt, neu)
    assert m["d"] == ["2026-12-01", "2026-12-02", "2026-12-03"] and m["c"] == [1, 2, 2]


def test_umsatz_und_kursbild():
    r = leer("MSFT")
    for i in range(30):
        for k, v in (("d", f"2026-11-{i + 1:02d}"), ("o", 10), ("h", 10), ("l", 10), ("c", 10.0), ("v", 200000), ("div", 0)):
            r[k].append(v)
    assert umsatz_median(r, 0.8) == 1_600_000
    b = kursbild.bild(r, umsatz_median(r, 0.8))
    assert b["handelbar"] and b["beleg"] == "D:KURS:MSFT:2026-11-30"


def test_quellen_parser():
    assert quellen.csv_lesen(A.FRED_CSV)[-1] == ("2026-03-10", -0.03)
    g = quellen.form4_lesen(A.FORM4)
    assert g and quellen.zusammenfassung(g)["kaeufe"] >= 0
    assert quellen.form4_lesen('<!DOCTYPE x [<!ENTITY a "b">]><ownershipDocument/>') == []
    assert quellen.suche_lesen(A.PM_SUCHE, "Zinsen", "x")[0]["ja"] == 0.3


def test_zahlen_im_text():
    assert zahlen_in("Umsatz 57,0 Mrd. und 12.5 % sowie 1'250") == [57.0, 12.5, 1250.0]


def lage_mit_call(zustand="laufend"):
    return {"offene_calls": [{"id": "C-0001", "name": "X", "ausfuehrung": {"typ": "markt"}, "stand": {"zustand": zustand}}],
            "geschlossene_calls": [], "fakten": [], "markt": {}, "daten": []}


def test_pflicht_zur_haltung_und_faellig():
    e = {"art": "ausgabe", "titel": "T", "abschnitte": [{"text": "x"}], "haltungen": [],
         "bester_kandidat": {"symbol": "X", "name": "X", "kaufen": False, "begruendung": "Nein, weil die Bewertung zu hoch ist und die Zahlen schwächer werden als erwartet."}}
    r = pruefen(e, lage_mit_call(), {}, [], "2026-12-09")
    assert any("Pflicht zur Haltung" in f for f in r["fehler"])
    e["haltungen"] = [{"call": "C-0001", "haltung": "bleibt", "begruendung": "kurz"}]
    r = pruefen(e, lage_mit_call("faellig"), {}, [], "2026-12-09")
    assert any("fällig" in f for f in r["fehler"]) and r["kennzahlen"]["haltungen_fehlend"] == 1


def test_vielleicht_gilt_nicht():
    e = {"art": "ausgabe", "titel": "T", "abschnitte": [{"text": "x"}], "haltungen": [],
         "bester_kandidat": {"symbol": "X", "name": "X", "kaufen": None, "begruendung": "…"}}
    r = pruefen(e, {"offene_calls": []}, {}, [], "2026-12-09")
    assert any("vielleicht" in f for f in r["fehler"])


def test_festhalten_erst_nach_abgeschlossenem_tag():
    c = {"id": "C-0001", "ereignisse": [], "ausfuehrung": {"typ": "markt"}}
    ausf = {"zustand": "laufend", "einstieg": {"datum": "2000-01-03", "kurs": 10.0, "art": "eroeffnung"}, "ausstieg": None}
    _, neu = festhalten(c, dict(ausf))
    assert neu[0]["art"] == "ausgefuehrt"
    c["ereignisse"] = [{"art": "ausgefuehrt", "datum": "2000-01-03", "kurs": 9.5, "daten": {"art": "eroeffnung"}}]
    a2, neu2 = festhalten(c, dict(ausf))
    assert a2["einstieg"]["kurs"] == 9.5 and neu2 == []


def test_anlass_stopp_nah():
    r = leer("X")
    for i in range(30):
        for k, v in (("d", f"2026-11-{i + 1:02d}"), ("o", 100), ("h", 100), ("l", 100), ("c", 100.0), ("v", 1), ("div", 0)):
            r[k].append(v)
    a = anlaesse_fuer({"id": "C-0001", "ausfuehrung": {}}, {"zustand": "laufend", "stopp": 98.0, "fahrplan": []}, r, [], "2026-11-30")
    assert a and a[0]["art"] == "stopp_nah" and a[0]["eilig"]


def test_ezb_kreuzkurse_und_stooq_ohne_schluessel():
    text = ("KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\n"
            "EXR.D.CHF.EUR.SP00.A,D,CHF,EUR,SP00,A,2026-12-04,0.9200,\n"
            "EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-12-04,1.1500,\n"
            "EXR.D.CHF.EUR.SP00.A,D,CHF,EUR,SP00,A,2026-12-07,0.9300,\n")
    k = aus_ezb(text)
    assert k == {"CHF": {"2026-12-04": 0.92, "2026-12-07": 0.93}, "USD": {"2026-12-04": 1.15}}
    usd = ezb_chf(k, "USD")
    assert usd["d"] == ["2026-12-04"] and abs(usd["c"][0] - 0.8) < 1e-12 and usd["symbol"] == "USDCHF=X"
    eur = ezb_chf(k, "EUR")
    assert eur["d"] == ["2026-12-04", "2026-12-07"] and eur["c"] == [0.92, 0.93]
    e = leer("USDCHF=X"); e["d"], e["c"] = ["2026-12-04"], [0.804]
    assert gegenpruefen(e, usd) == {"2026-12-04": 0.5}
    assert aus_ezb("<html>Fehler</html>") == {}
    assert stooq("MSFT", schluessel=None) == (None, "schluessel_fehlt")
    assert stooq("ROG.SW", schluessel="x") == (None, "nicht_gefuehrt")


def test_ezb_xml():
    xml = ('<?xml version="1.0" encoding="UTF-8"?><gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" '
           'xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref"><Cube><Cube time="2026-12-07">'
           '<Cube currency="USD" rate="1.0865"/><Cube currency="CHF" rate="0.9300"/></Cube></Cube></gesmes:Envelope>')
    assert aus_ezb_xml(xml) == {"USD": {"2026-12-07": 1.0865}, "CHF": {"2026-12-07": 0.93}}
    assert aus_ezb_xml("kein xml") == {}


def test_symbolsuche_und_unbekanntes_symbol(monkeypatch, tmp_path, capsys):
    from werk import kursbild, netz
    antworten = {"suche": {"treffer": [{"symbol": "NEU.SW", "name": "Beispiel AG PS", "boerse": "Swiss", "art": "EQUITY"}]},
                 "kurse": {"ALT.SW": {"symbol": "ALT.SW", "zeilen": [], "unbekannt": True, "hinweis": "Symbol prüfen."}}}
    monkeypatch.setattr(netz, "get", lambda rolle, pfad, **p: antworten[pfad])
    assert kursbild.suchen("redaktion", "Beispiel")[0]["symbol"] == "NEU.SW"
    kursbild.holen("redaktion", ["ALT.SW"], tmp_path)
    aus = capsys.readouterr().out
    assert "NEU.SW" in aus and "keine Kurse für ALT.SW" in aus
