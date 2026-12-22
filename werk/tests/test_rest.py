"""Kurse, Quellen, Entwurfsprüfung und Lauf-Helfer mit erfundenen Daten."""
import datetime as dt

from werk import kursbild, quellen, recherche
from werk.kurse import (aus_ezb, aus_ezb_xml, aus_massive_tag, aus_yahoo, ezb_chf, ezb_einsetzen, leer, massive_einsetzen, massive_tag, plausibel,
                        umsatz_median, us_titel, zeilen, zusammenfuehren)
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


def _reihe(sym, tage, schluss, hoch=None, tief=None):
    r = leer(sym)
    for i, (d, c) in enumerate(zip(tage, schluss)):
        for k, v in (("d", d), ("o", c), ("h", (hoch or schluss)[i]), ("l", (tief or schluss)[i]), ("c", c), ("v", 1), ("div", 0.0)):
            r[k].append(v)
    return r


def test_plausibilitaet_ohne_zweitquelle():
    """Sprung über 20 % ohne Split, Kerze ausserhalb von Hoch und Tief, Lücke über zehn Tage – ein Split erklärt den Sprung."""
    r = _reihe("ABC", ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-17"], [100, 101, 130, 129, 128],
               hoch=[101, 102, 131, 125, 129], tief=[99, 100, 128, 124, 127])
    assert plausibel(r) == {"2026-12-03": "sprung", "2026-12-04": "kerze", "2026-12-17": "luecke"}
    r["splits"] = ["2026-12-03"]
    assert "2026-12-03" not in plausibel(r)
    assert plausibel(_reihe("X", ["2026-12-01", "2026-12-02"], [10, 10.5])) == {}


def test_massive_und_ezb_ersetzen_tage_mit_quelle_je_tag():
    k = aus_massive_tag({"results": [{"T": "BRK.B", "o": 1, "h": 3, "l": 1, "c": 2, "v": 9}, {"T": "NVDA", "c": 0}, {"c": 5}]})
    assert k == {"BRK-B": {"o": 1.0, "h": 3.0, "l": 1.0, "c": 2.0, "v": 9.0}}
    r = _reihe("BRK-B", ["2026-12-17", "2026-12-18"], [1.9, 2.1])
    assert massive_einsetzen(r, {"2026-12-18": k, "2026-12-19": {"BRK-B": {"o": 2, "h": 2.2, "l": 2, "c": 2.2, "v": 1}}}) == ["2026-12-18", "2026-12-19"]
    assert r["d"] == ["2026-12-17", "2026-12-18", "2026-12-19"] and r["c"] == [1.9, 2.0, 2.2] and r["quelle"] == [None, "massive", "massive"]
    z = zeilen(r, {"2026-12-19": "sprung"})
    assert [x["quelle"] for x in z] == ["yahoo", "massive", "massive"] and z[2]["pruefung"] == "sprung" and z[0]["pruefung"] is None
    fx = _reihe("USDCHF=X", ["2026-12-04", "2026-12-08"], [0.81, 0.82])
    usd = ezb_chf(aus_ezb("KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\n"
                          "EXR.D.CHF.EUR.SP00.A,D,CHF,EUR,SP00,A,2026-12-04,0.9200,\nEXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,2026-12-04,1.1500,\n"), "USD")
    assert ezb_einsetzen(fx, usd) == 1 and abs(fx["c"][0] - 0.8) < 1e-12 and fx["h"][0] == fx["c"][0] and fx["c"][1] == 0.82
    assert fx["quelle"] == ["ezb", None] and ezb_einsetzen(fx, None) == 0
    assert massive_tag("2026-12-18", "") == (None, "schluessel_fehlt")
    assert us_titel("BRK-B") and not us_titel("RO.SW") and not us_titel("^GSPC") and not us_titel("EURCHF=X")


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


def test_ezb_kreuzkurse():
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
    assert aus_ezb("<html>Fehler</html>") == {}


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


def test_ich_form_zahlendichte_und_auffaelliger_kurs():
    """Statut 0.10: kein «wir» (Fehler, Zitate ausgenommen), zu viele Zahlen je Absatz (Hinweis), auffälliger Kurs ist kein Beleg."""
    e = {"art": "these", "titel": "Titel", "abschnitte": [{"titel": "A", "text": "Unser Call läuft. Ein Analyst sagt «wir erhöhen»."}]}
    f = pruefen(e, {}, {}, [], "2026-12-21")["fehler"]
    assert any("Ich-Form" in x and "Unser" in x for x in f) and not any("«wir»" in x and "erhöhen" in x for x in f)
    e2 = {"art": "these", "titel": "Titel", "abschnitte": [{"titel": "B", "text": "Umsatz 12, Marge 34, Schulden 56, Kurs 78 und 90."}]}
    r = pruefen(e2, {}, {}, [], "2026-12-21")
    assert not [x for x in r["fehler"] if "Ich-Form" in x] and any("Zahlen in 1 Absätzen" in h for h in r["hinweise"])
    kb = {"ABC": {"symbol": "ABC", "datum": "2026-12-18", "_tage": ["2026-12-17", "2026-12-18"], "auffaellig": {"2026-12-18": "sprung"}}}
    e3 = {"art": "these", "titel": "Titel", "abschnitte": [{"titel": "C", "text": "Der Kurs stieg [D:KURS:ABC:2026-12-18]."}]}
    assert any("auffälliger Kurs (sprung)" in x for x in pruefen(e3, {}, kb, [], "2026-12-21")["fehler"])
    f4 = {"lokal": "F1", "aussage": "x", "typ": "aussage", "quelle_url": "https://www.stockanalysis.com/stocks/mu/", "quelle_datum": "2026-12-20", "stufe": "D"}
    r4 = pruefen({"art": "these", "titel": "T", "abschnitte": [{"titel": "A", "text": "Text [F1]."}]}, {}, {}, [f4], "2026-12-21")
    assert any("Quelle gesperrt" in x for x in r4["fehler"]) and not any("Stufe A, B, C oder D" in x for x in r4["fehler"])
    assert recherche.gesperrt("https://finance.yahoo.com/news/x") and not recherche.gesperrt("https://www.reuters.com/x")


def test_recherche_texte_und_ablage(tmp_path):
    md = recherche.text_maerkte({"begriff": "fed january", "polymarket": [{"frage": "Fed hike?", "auspraegung": "25 bps", "ja": 0.85,
        "volumen_usd": 4_884_455, "liquiditaet_usd": 1_061_484, "ende": "2027-01-28", "url": "https://polymarket.com/event/x"}],
        "kalshi": [{"frage": "Fed rate", "auspraegung": "Above 5.50%", "ja": 0.83, "volumen_kontrakte": 25000, "offene_kontrakte": 9000,
                    "ende": "2027-04-30", "url": "https://kalshi.com/markets/kxfed"}], "hinweise": ["Kalshi langsam"]})
    assert "| Polymarket | Fed hike? | 25 bps | 85 % | 4.9 Mio. USD | 1.1 Mio. USD |" in md and "25'000 Kontrakte" in md and "Kalshi langsam" in md
    assert "kein Konsens" in recherche.text_maerkte({"begriff": "x", "polymarket": [], "kalshi": []}).replace("keinen Konsens", "kein Konsens")
    p, text = recherche.ablegen(tmp_path, "etf", "XSD", {"symbol": "XSD", "name": "Halbleiter (USA)", "stand": "17-Dec-2026", "anzahl": 1,
                                                       "sektoren": {}, "posten": [{"name": "LATTICE", "ticker": "LSCC", "gewicht_prozent": 3.4}]})
    assert p.name == "etf_xsd.md" and "| LATTICE | LSCC | 3.4 % | – | – | – |" in text and "quellen/etf_xsd.md" in (tmp_path / "quellen.md").read_text()
    assert recherche.dateiname("news", '"memory chip" sourcelang:english') == "news_memory-chip-sourcelang-english"

    class Netz:
        class Fehler(Exception):
            pass

        def get(self, *a, **k):
            raise Netz.Fehler("weg")
    assert "nicht erreichbar" in recherche.holen(Netz(), tmp_path, "cot", "gold", q="gold")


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


def test_termine_text_finnhub_und_hinweis():
    md = recherche.text_termine({"von": "2026-12-21", "bis": "2027-01-04", "hinweise": ["Konjunkturkalender (ForexFactory) antwortet nicht (503)"],
                                 "quartalszahlen": [{"datum": "2026-12-23", "symbol": "WS", "umsatz_schaetzung_mrd_usd": 3, "zeit": "nach Börsenschluss"}],
                                 "konjunktur": []})
    assert "- 2026-12-23 WS · Umsatz geschätzt 3 Mrd. USD, nach Börsenschluss" in md and "ForexFactory) antwortet nicht" in md
    md = recherche.text_termine({"von": "2026-12-21", "bis": "2026-12-31", "quartalszahlen": [],
                                 "konjunktur": [{"datum": "2026-12-23", "zeit": "13:30 UTC", "land": "USA", "ereignis": "Final GDP q/q",
                                                 "wichtigkeit": "hoch", "prognose": "4.3%", "vorher": "3.8%"}]})
    assert "13:30 UTC · USA: Final GDP q/q (wichtig) (Prognose 4.3%, vorher 3.8%)" in md


def test_news_und_schlagzeilen_text(tmp_path):
    d = {"begriff": "inflation", "tage": 3, "artikel": [
        {"titel": "Inflation cools", "url": "https://www.ft.com/a", "quelle": "Financial Times (Märkte)", "datum": "2026-12-21", "text": "Kurz", "herkunft": "rss"},
        {"titel": "Prices up", "url": "https://x.com/b", "quelle": "x.com", "datum": "2026-12-20", "land": "US", "sprache": "English", "herkunft": "gdelt"}]}
    md = recherche.text_news(d)
    assert md.index("**Grosse Redaktionen**") < md.index("Inflation cools") < md.index("**GDELT") < md.index("Prices up")
    assert "x.com (US, English, GDELT)" in md and "  Kurz" in md
    md = recherche.text_schlagzeilen({"seit": "2026-12-19", "zeitungen": {"NZZ (Finanzen)": [{"datum": None, "titel": "T", "url": "https://www.nzz.ch/t"}]}})
    assert "**NZZ (Finanzen)**" in md and "- ohne Datum: T · https://www.nzz.ch/t" in md
    p, _ = recherche.ablegen(tmp_path, "schlagzeilen", "", {"zeitungen": {}})
    assert p.name == "schlagzeilen.md"


def test_massive_ohne_laufenden_tag_new_york():
    import datetime as dt
    from werk import lauf
    assert lauf.letzte_werktage(dt.date(2026, 12, 21), 5) == ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]
    assert "2026-12-21" in lauf.letzte_werktage(dt.date(2026, 12, 22), 5)
    assert isinstance(lauf.heute_new_york(), dt.date)
