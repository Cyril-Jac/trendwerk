"""Ehrliche Ausführung: jede Regel des Statuts mit einem kleinen, erfundenen Kursverlauf."""
from werk import boersen
from werk.ausfuehrung import ausfuehren
from werk.kurse import leer

TAGE = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"]


def reihe(kerzen, symbol="ABC", div=None):
    r = leer(symbol)
    for d, (o, h, l, c) in zip(TAGE, kerzen):
        r["d"].append(d)
        r["o"].append(o)
        r["h"].append(h)
        r["l"].append(l)
        r["c"].append(c)
        r["v"].append(1e6)
        r["div"].append((div or {}).get(d, 0.0))
    return r


FLACH = [(100, 101, 99, 100)] * 7
MORGEN = "2026-12-07T06:00:00Z"   # 07:00 Zürich, vor der US-Eröffnung (15:30 Zürich)


def call(**k):
    p = {"art": "kauf", "symbol": "ABC", "veroeffentlicht_at": MORGEN, "ausfuehrung": {"typ": "markt"},
         "ausstieg": {}, "horizont_bis": "2027-06-30", "haltungen": []}
    p.update(k)
    return p


def test_naechste_sitzung_us_und_spaete_veroeffentlichung():
    assert boersen.naechste_sitzung("ABC", MORGEN, TAGE) == "2026-12-07"
    # 15:45 Zürich = nach der US-Eröffnung → nächster Tag
    assert boersen.naechste_sitzung("ABC", "2026-12-07T14:45:00Z", TAGE) == "2026-12-08"
    # Xetra öffnet 09:00 Berlin = 08:00 UTC; Veröffentlichung 08:30 UTC → nächster Tag
    assert boersen.naechste_sitzung("SAP.DE", "2026-12-07T08:30:00Z", TAGE) == "2026-12-08"
    assert boersen.naechste_sitzung("SAP.DE", "2026-12-07T06:00:00Z", TAGE) == "2026-12-07"
    assert boersen.naechste_sitzung("ABC", "2026-12-15T21:00:00Z", TAGE) is None


def test_markt_zur_eroeffnung_mit_luecke():
    k = list(FLACH)
    k[0] = (110, 112, 108, 111)   # Lücke nach oben am Morgen: der Autor zahlt die Lücke
    a = ausfuehren(call(), reihe(k))
    assert a["einstieg"] == {"datum": "2026-12-07", "kurs": 110, "art": "eroeffnung"}
    assert a["zustand"] == "laufend"


def test_wartet_bis_zur_ersten_sitzung():
    a = ausfuehren(call(veroeffentlicht_at="2026-12-15T21:00:00Z"), reihe(FLACH))
    assert a["zustand"] == "wartet" and a["einstieg"] is None


def test_limit_nicht_erreicht_und_hypothese():
    p = call(ausfuehrung={"typ": "limit", "limit": 95, "gueltig_bis": "2026-12-11"})
    a = ausfuehren(p, reihe(FLACH))
    assert a["zustand"] == "nicht_ausgefuehrt"
    assert a["hypothese"] == {"datum": "2026-12-07", "kurs": 100}


def test_limit_offen_solange_gueltig():
    p = call(ausfuehrung={"typ": "limit", "limit": 95, "gueltig_bis": "2026-12-31"})
    assert ausfuehren(p, reihe(FLACH), heute="2026-12-15")["zustand"] == "order_offen"


def test_limit_erreicht_und_eroeffnung_darunter():
    k = list(FLACH)
    k[2] = (99, 100, 94, 96)
    a = ausfuehren(call(ausfuehrung={"typ": "limit", "limit": 95, "gueltig_bis": "2026-12-31"}), reihe(k))
    assert a["einstieg"]["datum"] == "2026-12-09" and a["einstieg"]["kurs"] == 95 and a["einstieg"]["art"] == "grenze"
    k[2] = (93, 96, 92, 95)
    a = ausfuehren(call(ausfuehrung={"typ": "limit", "limit": 95, "gueltig_bis": "2026-12-31"}), reihe(k))
    assert a["einstieg"]["kurs"] == 93


def test_kursbedingung_ausbruch():
    k = list(FLACH)
    k[1] = (100, 106, 99, 105)
    k[3] = (108, 109, 107, 108)
    p = call(ausfuehrung={"typ": "kurs_bedingung", "richtung": "ueber", "kurs": 105, "gueltig_bis": "2026-12-31"})
    a = ausfuehren(p, reihe(k))
    assert a["einstieg"] == {"datum": "2026-12-08", "kurs": 105, "art": "grenze"}


def test_ereignis_erst_nach_bestaetigung():
    p = call(ausfuehrung={"typ": "ereignis_bedingung", "ereignis": "Zulassung", "gueltig_bis": "2026-12-31"})
    assert ausfuehren(p, reihe(FLACH), heute="2026-12-15")["zustand"] == "order_offen"
    p["haltungen"] = [{"zeit": "2026-12-09T06:00:00Z", "haltung": "bedingung_erfuellt"}]
    a = ausfuehren(p, reihe(FLACH))
    assert a["einstieg"]["datum"] == "2026-12-09"
    p2 = call(ausfuehrung={"typ": "ereignis_bedingung", "ereignis": "x", "gueltig_bis": "2026-12-10"})
    assert ausfuehren(p2, reihe(FLACH), heute="2026-12-15")["zustand"] == "verfallen"


def test_stopp_und_ziel_gleicher_tag_schlechterer_fall():
    k = list(FLACH)
    k[2] = (100, 121, 89, 100)
    a = ausfuehren(call(ausstieg={"stopp": 90, "kursziel": 120}), reihe(k))
    assert a["ausstieg"]["grund"] == "stopp_und_ziel_gleicher_tag" and a["ausstieg"]["kurs"] == 90


def test_luecke_durch_den_stopp():
    k = list(FLACH)
    k[3] = (80, 82, 78, 81)
    a = ausfuehren(call(ausstieg={"stopp": 90}), reihe(k))
    assert a["ausstieg"] == {"datum": "2026-12-10", "kurs": 80, "grund": "stopp_luecke", "zur_eroeffnung": True}


def test_ziel_erreicht():
    k = list(FLACH)
    k[4] = (100, 125, 99, 122)
    a = ausfuehren(call(ausstieg={"kursziel": 120}), reihe(k))
    assert a["ausstieg"]["grund"] == "ziel" and a["ausstieg"]["kurs"] == 120


def test_raus_zur_naechsten_eroeffnung():
    k = [(100 + i, 102 + i, 99 + i, 101 + i) for i in range(7)]
    p = call(haltungen=[{"zeit": "2026-12-09T16:00:00Z", "haltung": "raus"}])   # nach US-Eröffnung → 10.12.
    a = ausfuehren(p, reihe(k))
    assert a["ausstieg"]["datum"] == "2026-12-10" and a["ausstieg"]["kurs"] == 103 and a["ausstieg"]["grund"] == "redaktion"


def test_raus_vor_dem_einstieg_zieht_zurueck():
    p = call(ausfuehrung={"typ": "limit", "limit": 50, "gueltig_bis": "2026-12-31"},
             haltungen=[{"zeit": "2026-12-08T06:00:00Z", "haltung": "raus"}])
    assert ausfuehren(p, reihe(FLACH))["zustand"] == "zurueckgezogen"


def test_neuer_stopp_gilt_ab_naechster_sitzung():
    k = list(FLACH)
    k[2] = (100, 101, 95, 96)     # 09.12.: Tief 95
    p = call(ausstieg={"stopp": 90}, haltungen=[{"zeit": "2026-12-08T22:00:00Z", "haltung": "aendert", "aenderung": {"stopp": 97}}])
    a = ausfuehren(p, reihe(k))
    assert a["ausstieg"]["datum"] == "2026-12-09" and a["ausstieg"]["kurs"] == 97


def test_limitkauf_tag_nur_stopp_kein_ziel():
    k = list(FLACH)
    k[1] = (100, 130, 90, 100)
    p = call(ausfuehrung={"typ": "limit", "limit": 95, "gueltig_bis": "2026-12-31"}, ausstieg={"kursziel": 120})
    a = ausfuehren(p, reihe(k))
    assert a["einstieg"]["kurs"] == 95 and a["ausstieg"] is None


def test_dividende_nach_einstieg_bis_ausstieg():
    k = list(FLACH)
    p = call(haltungen=[{"zeit": "2026-12-11T06:00:00Z", "haltung": "raus"}])
    a = ausfuehren(p, reihe(k, div={"2026-12-07": 5.0, "2026-12-09": 1.5, "2026-12-14": 9.0}))
    assert a["dividenden"] == 1.5 and a["ausstieg"]["datum"] == "2026-12-11"


def test_warnung_endet_am_horizont():
    k = [(100 - i, 101 - i, 99 - i, 100 - i) for i in range(7)]
    a = ausfuehren(call(art="warnung", horizont_bis="2026-12-12"), reihe(k))
    assert a["einstieg"]["kurs"] == 100 and a["ausstieg"]["datum"] == "2026-12-11" and a["ausstieg"]["grund"] == "horizont"
    assert ausfuehren(call(art="warnung", horizont_bis="2027-01-30"), reihe(k))["zustand"] == "laufend"


def test_faellig_nach_horizont():
    a = ausfuehren(call(horizont_bis="2026-12-10"), reihe(FLACH), heute="2026-12-15")
    assert a["zustand"] == "faellig"


def test_saxo_yahoo():
    assert boersen.yahoo_aus_saxo("SAP:xetr") == "SAP.DE"
    assert boersen.yahoo_aus_saxo("ABCX:xetr", {"ABCX:xetr": "ABC.DE"}) == "ABC.DE"
    assert boersen.yahoo_aus_saxo("00700:xhkg") == "0700.HK"
    assert boersen.yahoo_aus_saxo("MSFT:xnas") == "MSFT"
    assert boersen.yahoo_aus_saxo("PAG/U26C60:xeur") is None
    assert boersen.handelbar("^GSPC", 1e9)[0] is False
    assert boersen.handelbar("MSFT", 5e9)[0] is True
    assert boersen.handelbar("MSFT", 1e5)[0] is False
