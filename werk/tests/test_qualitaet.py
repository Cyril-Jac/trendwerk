"""Qualität der Belege: Satztrennung, Zahlen gegen Beleg, Nachprüfung, unbekannte Seiten, Prognosemärkte, Gedächtnis der Kandidaten."""
from werk import belege, quellen, redaktion
from werk.pruefen import pruefen, saetze, treiber_pruefen, ungeprueft, zahl_gegen_beleg, zahlen_in


def test_saetze_trennen_nicht_an_abkuerzung_und_datum():
    t = "Der Umsatz stieg auf 6,76 Mrd. USD [F1]. Am 17. Dezember meldet Micron. Die Micron Inc. liefert z. B. HBM. Ende.\n\n**Neu** beginnt hier."
    assert saetze(t) == ["Der Umsatz stieg auf 6,76 Mrd. USD [F1].", "Am 17. Dezember meldet Micron.", "Die Micron Inc. liefert z. B. HBM.", "Ende.",
                         "**Neu** beginnt hier."]
    # Marke nach dem Punkt gehört zum Satz davor
    assert saetze("Das stimmt. [F1] Weiter geht es.")[0] == "Das stimmt. [F1]"


def test_vierstellige_zahlen_ganz_lesen():
    assert zahlen_in("Ziel 1100 USD, 1'409,5 Punkte, 18 093,4 Mio., 2027") == [1100.0, 1409.5, 18093.4, 2027.0]


def entwurf(text):
    return {"art": "ausgabe", "titel": "T", "abschnitte": [{"titel": "a", "text": text}]}


FAKTEN = {"F1": {"lokal": "F1", "aussage": "Der Umsatz stieg auf 6,76 Mrd. USD, plus 13 Prozent.", "stufe": "A"}}


def test_zahl_die_nicht_im_genannten_beleg_steht():
    z = lambda t: zahl_gegen_beleg(entwurf(t), FAKTEN, {}, {"treiber": [{"wahrscheinlichkeit": 0.65}]})
    assert z("Der Umsatz stieg auf 6,76 Mrd. USD, also 13 % [F1].") == []
    assert "67.6" in z("Der Umsatz stieg auf 67,6 Mrd. USD [F1].")[0]
    assert z("Ich halte das zu 65 % für wahrscheinlich [F1].") == []          # eigenes Urteil
    assert z("Das sind 41 % mehr (eigene Rechnung aus [F1]).") == []           # Rechnung prüft der Faktenprüfer
    assert z("Am 17. Dezember und am 22. Januar kommen Zahlen [F1].") == []


def test_geaenderte_saetze_muessen_nachgeprueft_werden():
    alt = entwurf("Der Umsatz stieg im Quartal auf 6,76 Mrd. USD [F1]. Das halte ich für stark.")
    neu = entwurf("Der Umsatz stieg im Quartal um 13 % auf **6,76 Mrd. USD** [F1]. Das halte ich für stark.")
    assert ungeprueft(alt, alt, {}) == []
    assert ungeprueft(entwurf("Der Umsatz stieg im Quartal auf **6,76 Mrd. USD** [F9]. Das halte ich für stark."), alt, {}) == []   # nur Form
    offen = ungeprueft(neu, alt, {"aussagen": []})
    assert len(offen) == 1
    satz = offen[0][1]
    assert ungeprueft(neu, alt, {"aussagen": [{"satz": satz, "urteil": "gedeckt"}]}) == []
    f = pruefen(neu, {}, {}, list(FAKTEN.values()), "2026-12-21", endgueltig=True, faktenpruefung={"aussagen": []}, geprueft=alt)["fehler"]
    assert any("ungeprüft" in x for x in f)
    f = pruefen(neu, {}, {}, list(FAKTEN.values()), "2026-12-21", endgueltig=True, faktenpruefung={"aussagen": [{"satz": satz, "urteil": "gedeckt"}]}, geprueft=alt)["fehler"]
    assert not any("ungeprüft" in x for x in f)


def test_unbekannte_seiten():
    c = lambda url, **k: {"stufe": "C", "quelle_url": url, **k}
    assert not belege.schwach(c("https://www.reuters.com/x")) and not belege.schwach(c("https://think.ing.com/x"))
    assert belege.schwach(c("https://blog.beispiel.invalid/x")) and not belege.schwach({**c("https://blog.beispiel.invalid/x"), "stufe": "A"})
    assert not belege.schwach(c("https://blog.beispiel.invalid/x", zweitquelle_url="https://www.ft.com/y"))
    assert belege.schwach(c("https://blog.beispiel.invalid/x", zweitquelle_url="https://blog.beispiel.invalid/y"))
    assert belege.schwach(c("https://blog.beispiel.invalid/x", zweitquelle_url="https://zweiter.invalid/y"))


def kandidat(**k):
    return {"symbol": "HPQ", "name": "HP", "themen_etf": "XLK", "treiber": "T-0001", "rolle": "verlierer", "ordnung": 2, "herkunft": "etf:XLK",
            "wirkung": "Speicher macht rund ein Drittel der Kosten eines PCs aus", "fakten": ["F1"], **k}


LAGE = {"treiber": [{"id": "T-0001"}], "letzte_ausgaben": [
    {"id": "A-2", "kennzahlen": {"kandidaten": [{"symbol": "HPQ", "name": "HP", "urteil": "nein", "grund": "Verliert Anteile [F-A-2026-12-21-2-52]."}]}},
    {"id": "A-1", "kennzahlen": {"kandidaten": [{"symbol": "HPQ", "name": "HP", "urteil": "nein", "grund": "Zu teuer."}]}}]}


def test_verworfener_kandidat_nur_mit_neuem_grund():
    b = redaktion.kandidaten_bisher(LAGE)["HPQ"]
    assert b == {"name": "HP", "urteil": "nein", "ausgabe": "A-2", "anzahl": 2, "grund": "Verliert Anteile."}
    f = lambda k: [x for x in redaktion.kandidaten_pruefen({"kandidaten": [k]}, [{"lokal": "F1"}], {}, LAGE) if "neu_seit" in x]
    assert "2-mal geprüft" in f(kandidat())[0]
    assert not f(kandidat(neu_seit="Am 22.12. meldete IDC wieder steigende Stückzahlen bei HP [F1]"))
    assert not f(kandidat(symbol="DELL", name="Dell"))


def test_tiefe_verlangt_einmal_nachsuchen():
    fakten = [{"lokal": f"F{i}", "stufe": "C", "quelle_url": "https://blog.beispiel.invalid/x"} for i in range(1, 9)]
    k = {"kandidaten": [kandidat(symbol="DELL", fakten=[f["lokal"] for f in fakten])]}
    m = lambda: [x for x in redaktion.kandidaten_pruefen(k, fakten, {}, LAGE, ["DELL"]) if "unbekannte Seite" in x]
    assert len(m()) == 8
    for f in fakten:
        f["nachgesucht"] = True
    assert m() == []
    fakten[0]["nur_titel"] = True
    assert any("Überschrift" in x for x in redaktion.kandidaten_pruefen(k, fakten, {}, LAGE, ["DELL"]))


def test_treiber_prognosemarkt():
    lokale = {"F1": {"quelle_url": "https://kalshi.com/markets/kxchipexportlaw"}, "F2": {"quelle_url": "https://www.ft.com/x"}}
    lage = {"treiber": [{"id": "T-0001", "bis": "2027-06-30", "markt": None}, {"id": "T-0002", "bis": "2027-06-30", "markt": {"slug": "alt"}, "markt_stand": "abgelaufen"}]}
    def f(x):
        F = []
        treiber_pruefen({"art": "ausgabe", "treiber": [{"eintrag": "aenderung", "aenderung": "bewegt [F1]", **x}]}, lage, lokale, {}, "2026-12-21", F, [])
        return F
    assert any("nennt einen Prognosemarkt" in x for x in f({"id": "T-0001", "fakten": ["F1"]}))
    assert f({"id": "T-0001", "fakten": ["F2"]}) == [] and f({"id": "T-0001", "fakten": ["F1"], "markt": None}) == []
    assert f({"id": "T-0001", "fakten": ["F1"], "markt": {"url": "https://kalshi.com/markets/kxchipexportlaw", "auspraegung": "Before Jul 1, 2027"}}) == []
    assert any("mehrere Termine" in x for x in f({"id": "T-0001", "fakten": ["F1"], "markt": {"url": "https://kalshi.com/markets/kxchipexportlaw"}}))
    assert any("markt braucht die url" in x for x in f({"id": "T-0001", "fakten": ["F1"], "markt": {"frage": "?"}}))
    assert any("abgelaufen" in x for x in f({"id": "T-0002", "fakten": ["F2"]}))


def test_marktstand_in_der_lage():
    l = {"heute_zuerich": "2026-12-21", "treiber": [{"id": "T-1", "markt": {"slug": "ezb"}}, {"id": "T-2", "markt": {"url": "u"}}, {"id": "T-3", "markt": None}, {"id": "T-4", "markt": {"url": "x"}}],
         "daten": [{"quelle": "kalshi", "schluessel": "KX-1", "datum": "2026-12-20", "wert": {"treiber": "T-2", "ja": 0.41, "ende": "2027-01-01", "frage": "Gesetz?"}},
                   {"quelle": "polymarket", "schluessel": "ezb", "datum": "2026-12-17", "wert": {"ja": 0.99, "ende": "2026-12-17", "frage": "EZB?"}}]}
    redaktion.maerkte_zuordnen(l)
    assert [x["markt_stand"] for x in l["treiber"]] == ["abgelaufen", "laufend", "keiner", "ohne_wert"]
    assert "41 %" in redaktion.markt_satz(l["treiber"][1]) and "abgelaufen" in redaktion.markt_satz(l["treiber"][0])


def test_markt_eines_treibers_holen():
    m = lambda n, p: {"question": f"Will {n} win?", "groupItemTitle": n, "slug": n.lower(), "outcomePrices": f'["{p}","{1 - p}"]'}
    ev = [{"title": "Wahl", "endDate": "2027-05-02T00:00:00Z", "markets": [m("Anna Muster", 0.47), m("Beat Beispiel", 0.29)]}]
    ka = {"markets": [{"ticker": "KXA-27APR-H25", "yes_sub_title": "Hike 25bps", "title": "April?", "last_price_dollars": "0.23", "close_time": "2027-04-28T00:00:00Z", "volume": 10}]}
    hole = lambda u, p: ev if u.endswith("/events") else ka if "kalshi" in u else []
    q, z = quellen.treiber_markt(hole, {"url": "https://polymarket.com/event/wahl-2027", "auspraegung": "anna muster"})
    assert q == "polymarket" and z["ja"] == 0.47 and z["ende"] == "2027-05-02"
    assert quellen.treiber_markt(hole, {"url": "https://polymarket.com/event/wahl-2027"}) is None      # mehrdeutig: lieber kein Wert
    assert quellen.treiber_markt(hole, {"url": "https://polymarket.com/event/wahl-2027", "auspraegung": "Carla"}) is None
    q, z = quellen.treiber_markt(hole, {"url": "https://kalshi.com/markets/kxa"})
    assert q == "kalshi" and z["ja"] == 0.23 and z["slug"] == "KXA-27APR-H25"
    # gleiche Ausprägung, zwei Termine: erst die Frage macht es eindeutig
    ka["markets"].append({**ka["markets"][0], "ticker": "KXA-27JUN-H25", "title": "Juni?", "last_price_dollars": "0.31"})
    k = {"url": "https://kalshi.com/markets/kxa", "auspraegung": "Hike 25bps"}
    assert quellen.treiber_markt(hole, k) is None and quellen.treiber_markt(hole, {**k, "frage": "Juni?"})[1]["ja"] == 0.31
    # ein entschiedener Markt kommt mit «geschlossen» zurück, statt still zu verschwinden
    zu = lambda u, p: [{**m("Anna Muster", 1), "closed": True}] if p.get("closed") else []
    assert quellen.treiber_markt(zu, {"slug": "anna"})[1]["geschlossen"] is True
    assert quellen.treiber_markt(hole, None) is None and quellen.treiber_markt(hole, {"slug": "weg"}) is None
