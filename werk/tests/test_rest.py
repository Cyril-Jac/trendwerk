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


def test_laufende_sitzung_ist_kein_schlusskurs():
    """Der 10.12.2026: Werk-Lauf um 16:57 UTC, New York noch offen. Der Tagesbalken vom 10.12. darf nicht ins Archiv."""
    from werk.kurse import NACHLAUF_S, laufender_tag
    tz = dt.timezone.utc
    t9 = int(dt.datetime(2026, 12, 9, 14, 30, tzinfo=tz).timestamp())
    t10 = int(dt.datetime(2026, 12, 10, 14, 30, tzinfo=tz).timestamp())
    start, ende = t10, int(dt.datetime(2026, 12, 10, 21, 0, tzinfo=tz).timestamp())
    meta = {"symbol": "^GSPC", "currency": "USD", "gmtoffset": -18000,
            "currentTradingPeriod": {"regular": {"start": start, "end": ende, "gmtoffset": -18000}}}
    res = {"meta": meta, "timestamp": [t9, t10],
           "indicators": {"quote": [{"open": [1, 2], "high": [1, 2], "low": [1, 2], "close": [7258.07, 7121.30], "volume": [5e9, 1e9]}]}}
    mittag = dt.datetime(2026, 12, 10, 16, 57, tzinfo=tz).timestamp()
    assert laufender_tag(meta, mittag) == "2026-12-10"
    assert aus_yahoo(res, jetzt=mittag)["d"] == ["2026-12-09"]
    # kurz nach Börsenschluss (Schlussauktion, Nachmeldungen) noch nicht, eine halbe Stunde später schon
    assert aus_yahoo(res, jetzt=ende + 60)["d"] == ["2026-12-09"]
    nachts = dt.datetime(2026, 12, 11, 3, 48, tzinfo=tz).timestamp()
    assert ende + NACHLAUF_S <= nachts and aus_yahoo(res, jetzt=nachts)["d"] == ["2026-12-09", "2026-12-10"]
    # Terminkontrakt: Sitzung beginnt am Vorabend (18:00 New York), zählt aber zum Tag des Sitzungsendes
    fut = {"gmtoffset": -18000, "currentTradingPeriod": {"regular": {
        "start": int(dt.datetime(2026, 12, 9, 23, 0, tzinfo=tz).timestamp()), "end": int(dt.datetime(2026, 12, 10, 22, 0, tzinfo=tz).timestamp()),
        "gmtoffset": -18000}}}
    assert laufender_tag(fut, mittag) == "2026-12-10"
    # ohne Angaben zur Sitzung bleibt alles wie geliefert
    assert laufender_tag({}, mittag) is None


def test_kurse_ausgeschrieben_und_papier_eindeutig():
    from werk.kurse import zahl
    assert zahl(14918.2197) == "14'918.22" and zahl(7046.5698) == "7'046.57" and zahl(204.02) == "204.02"
    assert zahl(0.85341) == "0.8534" and zahl(4.929) == "4.9290" and zahl(None) == "–" and zahl(-1234.5) == "-1'234.50"
    r = leer("ROP.SW")
    r.update({"name": "Roche Holding AG", "kurzname": "ROCHE PS", "art": "EQUITY", "boerse": "Swiss", "waehrung": "CHF",
              "d": ["2026-12-09", "2026-12-10"], "c": [406.4, 394.5], "o": [None, None], "h": [None, None], "l": [None, None],
              "v": [1, 1], "div": [0, 0]})
    t = kursbild.text(kursbild.bild(r, 5e7))
    assert "e+" not in t and "Schlusskurs 394.50 CHF vom Do 10.12.2026 [D:KURS:ROP.SW:2026-12-10]" in t
    assert "Kurzbezeichnung «ROCHE PS»" in t and kursbild.iso_mit_tag("2026-12-10") == "2026-12-10 (Do)"


def test_zweitquellen_zerleger():
    from werk import zweitquellen as Z
    six = ("ShortName;ISIN;ValorSymbol;ValorNumber;ClosingPrice;DailyHighPrice;DailyLowPrice;LastDate\n"
           "ROCHE GS;CH0012032048;ROP;1203204;394.5;401;393;20261210\nKAPUTT;X;;1;;;;\n")
    assert Z.aus_six(six) == {"ROP": ("2026-12-10", 394.5)}
    liste = {"itemList": [{"rowId": "20261209", "columnId": "SwissBlueChipShares", "file": {"url": "/x/swiss_blue_chip_shares_2026-12-09.csv"}},
                          {"rowId": "20261210", "columnId": "SwissBlueChipShares", "file": {"url": "/x/swiss_blue_chip_shares_2026-12-10.csv"}},
                          {"rowId": "20261211", "columnId": "SwissBlueChipShares", "file": {"url": "/x/a_2026-12-11.csv", "isPreliminary": True}},
                          {"rowId": "20261210", "columnId": "BondsNonCHF", "file": {"url": "/x/bonds.csv"}},
                          {"rowId": "ReferenceData", "columnId": "SwissBlueChipShares", "file": {"url": "/x/ref.csv"}}]}
    assert Z.six_dateien(liste, tage=1) == ["swiss_blue_chip_shares_2026-12-10.csv"]
    assert Z.aus_cboe("DATE,OPEN,HIGH,LOW,CLOSE\n12/10/2026,21.7,26.53,19.89,26.23\n") == {"2026-12-10": 26.23}
    assert Z.aus_cboe("DATE,TNX\n12/10/2026,49.29\n", 0.1) == {"2026-12-10": 4.929}
    assert Z.aus_stoxx("Date;Symbol;Indexvalue;\n10.12.2026;SX5E;6120.96;\n") == {"2026-12-10": 6120.96}
    assert Z.aus_fred("observation_date,NASDAQ100\n2026-12-09,26852.44\n2026-12-10,.\n") == {"2026-12-09": 26852.44}
    assert Z.aus_massive({"results": [{"T": "NVDA", "c": 125.57}, {"T": "X"}]}) == {"NVDA": 125.57}
    assert Z.aus_eodhd([{"date": "2026-12-10", "close": 814.0, "adjusted_close": 810.1}]) == {"2026-12-10": 814.0}
    assert Z.aus_massive_reihe({"results": [{"t": 1796878800000, "c": 25980.12}]}) == {"2026-12-10": 25980.12}
    assert Z.eodhd_symbol("RHM.DE") == "RHM.XETRA" and Z.eodhd_symbol("^SSMI") == "SSMI.INDX" and Z.eodhd_symbol("NVDA") is None
    assert Z.us_titel("BRK-B") and not Z.us_titel("RO.SW") and not Z.us_titel("^GSPC") and not Z.us_titel("EURCHF=X")


def test_zweitquellen_ohne_netz_und_ohne_schluessel():
    """Ohne Schlüssel werden Massive, EODHD und Stooq nie gefragt; eine ausgefallene Quelle hält nichts an."""
    from werk.zweitquellen import Zweitquellen

    class Kaputt:
        def get(self, *a, **k):
            raise OSError("kein Netz")
    zq = Zweitquellen(Kaputt(), umgebung={}, heute=dt.date(2026, 12, 11))
    assert zq.reihe("NVDA", wichtig=True) == (None, None) and zq.reihe("RHM.DE", wichtig=True) == (None, None)
    assert zq.reihe("RO.SW") == (None, "six") and zq.stand["six"]["status"] == "keine_antwort"
    assert zq.stand["massive"]["status"] == "schluessel_fehlt" and zq.stand["eodhd"]["status"] == "schluessel_fehlt"


def test_kurzfassung_und_kandidaten_im_entwurf():
    """Startseite der App: kurz (1–3 Kernsätze) und kandidaten (Urteil + ein Satz) werden geprüft, fehlen nur als Hinweis."""
    e = {"art": "ausgabe", "titel": "Titel", "abschnitte": [{"titel": "A", "text": "Text ohne Zahlen."}]}
    r = pruefen(e, {}, {}, [], "2026-12-11")
    assert any("kurz fehlt" in h for h in r["hinweise"]) and any("kandidaten fehlt" in h for h in r["hinweise"])
    e2 = {**e, "kurz": ["Eins.", "Zwei.", "Drei.", "Vier."], "kandidaten": [{"name": "X", "urteil": "vielleicht", "grund": "weil"}]}
    f = pruefen(e2, {}, {}, [], "2026-12-11")["fehler"]
    assert any(x.startswith("kurz:") for x in f) and any(x.startswith("kandidaten:") for x in f)
    e3 = {**e, "kurz": ["Adobe fällt durch.", "Broadcom nur bedingt.", "Kein neuer Kauf."],
          "kandidaten": [{"name": "Costco", "symbol": "COST", "urteil": "nein", "grund": "Keine Sicherheitsmarge."}]}
    r3 = pruefen(e3, {}, {}, [], "2026-12-11")
    assert not [x for x in r3["fehler"] if x.startswith(("kurz", "kandidaten"))]
    assert not [h for h in r3["hinweise"] if "fehlt:" in h and ("kurz" in h or "kandidaten" in h)]


def test_kursluecke_erkennen_und_aus_zweitquelle_fuellen():
    """Der 18.12.2026: Yahoo lieferte 3069.HK und SNDK am Morgen ohne den 17.12., obwohl andere Titel derselben Börse ihn hatten."""
    from werk.kurse import erwarteter_tag, fehlende_tage
    from werk.lauf import Kurse
    tz = dt.timezone.utc
    # Hongkong, Sitzung 18.12. 01:30–08:10 UTC: um 08:26 UTC läuft der Nachlauf noch, erwartet ist der 17.12.
    meta = {"gmtoffset": 28800, "currentTradingPeriod": {"regular": {
        "start": int(dt.datetime(2026, 12, 18, 1, 30, tzinfo=tz).timestamp()), "end": int(dt.datetime(2026, 12, 18, 8, 10, tzinfo=tz).timestamp()),
        "gmtoffset": 28800}}}
    assert erwarteter_tag(meta, dt.datetime(2026, 12, 18, 8, 26, tzinfo=tz).timestamp()) == "2026-12-17"
    assert erwarteter_tag(meta, dt.datetime(2026, 12, 18, 9, 0, tzinfo=tz).timestamp()) == "2026-12-18"
    # Montagmorgen vor Börsenbeginn: erwartet ist der Freitag
    mo = {"gmtoffset": -18000, "currentTradingPeriod": {"regular": {
        "start": int(dt.datetime(2026, 12, 21, 14, 30, tzinfo=tz).timestamp()), "end": int(dt.datetime(2026, 12, 21, 21, 0, tzinfo=tz).timestamp())}}}
    assert erwarteter_tag(mo, dt.datetime(2026, 12, 21, 8, 0, tzinfo=tz).timestamp()) == "2026-12-18"
    assert erwarteter_tag({}, 0) is None

    def reihe(s, boerse, tage, erwartet):
        r = leer(s)
        r["boerse"], r["erwartet"], r["waehrung"] = boerse, erwartet, "USD"
        for d in tage:
            for k, v in (("d", d), ("o", 1), ("h", 1), ("l", 1), ("c", 10.0), ("v", 1), ("div", 0.0)):
                r[k].append(v)
        return r
    woche = ["2026-12-14", "2026-12-15", "2026-12-16"]
    assert fehlende_tage(reihe("A", "X", woche, "2026-12-17"), "2026-12-17") == ["2026-12-17"]
    assert fehlende_tage(reihe("A", "X", ["2026-12-11", "2026-12-15"], None)) == ["2026-12-14"]

    K = Kurse.__new__(Kurse)
    K.reihen, K.fehlt, K.zu_schreiben, K.luecken, K.luecken_gefuellt = {}, set(), [], [], 0
    K.reihen["MU"] = reihe("MU", "NasdaqGS", woche + ["2026-12-17"], "2026-12-17")
    K.reihen["SNDK"] = reihe("SNDK", "NasdaqGS", woche, "2026-12-17")          # Lücke, Zweitquelle hat den Tag
    K.reihen["3069.HK"] = reihe("3069.HK", "HKSE", woche, "2026-12-17")       # einziger Titel der Börse, keine Zweitquelle
    K.reihen["EXV1.DE"] = reihe("EXV1.DE", "XETRA", ["2026-12-23", "2026-12-28"], "2026-12-28")
    K.reihen["SAP.DE"] = reihe("SAP.DE", "XETRA", ["2026-12-23", "2026-12-28"], "2026-12-28")   # 24./25.12.: Feiertage, keine Lücke
    z = leer("SNDK")
    z["d"], z["c"] = ["2026-12-16", "2026-12-17"], [92.0, 96.55]
    K.zweit = {"SNDK": (z, "massive")}
    assert K.luecken_schliessen() == 1
    assert K.reihen["SNDK"]["d"][-1] == "2026-12-17" and K.reihen["SNDK"]["c"][-1] == 96.55
    assert [(x["symbol"], x["datum"], x["quelle"]) for x in K.zu_schreiben] == [("SNDK", "2026-12-17", "massive")]
    assert [(x["symbol"], x["datum"]) for x in K.luecken] == [("3069.HK", "2026-12-17")]
    # zweiter Aufruf (Depot-Teil mit derselben Sitzung) füllt nichts doppelt
    assert K.luecken_schliessen() == 0 and len(K.zu_schreiben) == 1


def test_yahoo_fragt_bei_luecke_ein_zweites_mal():
    from werk.kurse import yahoo
    tz = dt.timezone.utc
    jetzt = dt.datetime.now(tz)
    ende = int((jetzt - dt.timedelta(hours=2)).timestamp())
    tage = []
    t = jetzt.date() - dt.timedelta(days=1)
    while len(tage) < 3:
        if t.weekday() < 5:
            tage.append(t)
        t -= dt.timedelta(days=1)
    tage.reverse()   # die letzten drei abgeschlossenen Wochentage vor heute

    def antwort(liste):
        ts = [int(dt.datetime(d.year, d.month, d.day, 14, 30, tzinfo=tz).timestamp()) for d in liste]
        return {"chart": {"result": [{"meta": {"symbol": "ABC", "currency": "USD", "gmtoffset": 0,
                                               "currentTradingPeriod": {"regular": {"start": ende - 3600, "end": ende, "gmtoffset": 0}}},
                                      "timestamp": ts, "indicators": {"quote": [{"open": [1] * len(ts), "high": [1] * len(ts), "low": [1] * len(ts),
                                                                                  "close": [5.0] * len(ts), "volume": [1] * len(ts)}]}}]}}

    class Antwort:
        def __init__(self, j):
            self.status_code, self._j = 200, j

        def json(self):
            return self._j

    class Sitzung:
        def __init__(self):
            self.aufrufe = []

        def get(self, url, params=None, **_):
            self.aufrufe.append(params)
            return Antwort(antwort(tage[:-1] if len(self.aufrufe) == 1 else tage))
    s = Sitzung()
    r = yahoo("ABC", sitzung=s)
    # genau eine zweite Frage (Zeitraum statt Zeitstempel), deren Tag die erste Antwort ergänzt; nie mehr als zwei
    assert len(s.aufrufe) == 2 and "range" in s.aufrufe[1] and "period1" in s.aufrufe[0]
    assert r["d"] == [d.isoformat() for d in tage]
