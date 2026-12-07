import datetime as dt
from radar_pro.basis import parameter


def kand(erg, sym):
    return next((k for k in erg["kandidaten"] if k["sym"] == sym), None)


def zeile(erg, sym):
    return next(z for z in erg["rangliste"] if z["sym"] == sym)


def test_plaetze_aus_kapital_und_mindestgroesse(bau):
    d = bau()["depot_plaetze"]
    assert d["kapital_chf"] == 6000 and d["plaetze"] == 4 and d["belegt"] == 3 and d["frei"] == 1    # CFD zählt weder zum Kapital noch als Platz
    assert d["positionsgroesse_chf"] == 1500 and d["min_position_quelle"] == "Einstellung"
    assert [c["sym"] for c in d["cfd"]] == ["HEBEL.X"]
    assert next(b for b in d["belegung"] if b["sym"] == "ALTB.X")["gesperrt"] is True
    assert next(b for b in d["belegung"] if b["sym"] == "ALTA.X")["gesperrt"] is False


def test_mindestgroesse_wird_ohne_einstellung_aus_den_kosten_hergeleitet(bau):
    d = bau(einstellungen=None)["depot_plaetze"]
    assert d["min_position_quelle"].startswith("aus den Saxo-Kosten") and 900 < d["min_position_chf"] < 920     # 2 × CHF 3 / (0.5 % + 2 × 0.08 %)
    assert d["plaetze"] == 6 and d["positionsgroesse_chf"] == 1000


def test_rangliste_je_trend_waehlbare_zuerst(bau):
    erg = bau()
    ki = [z for z in erg["rangliste"] if z["trend_id"] == "ki-halbleiter"]
    assert [z["rang_im_trend"] for z in ki] == list(range(1, len(ki) + 1))
    assert [z["sym"] for z in ki][:2] == ["CHIPA.X", "TRIA.X"] and all(z["waehlbar"] for z in ki[:2])
    assert not any(z["waehlbar"] for z in ki[2:])
    assert zeile(erg, "CHIPA.X")["netto_pct"] == round(6.4 - 3.5 - 0.96, 2)


def test_ausschlussgruende(bau):
    erg = bau()
    assert any("Lotterie" in g for g in zeile(erg, "CHIPZ.X")["ausschluss"])
    assert any("unter dem Jahreshoch" in g for g in zeile(erg, "WEHRA.X")["ausschluss"])
    assert any("Mindestgrösse in SEK" in g for g in zeile(erg, "NETZC.X")["ausschluss"])
    assert zeile(erg, "NETZA.X")["gebuehr_ok"] is False and zeile(erg, "NETZB.X")["im_depot"] is True
    assert not zeile(erg, "NETZB.X")["waehlbar"]                           # Depot-Titel stehen in der Rangliste, sind aber keine Kandidaten


def test_schwacher_trend_liefert_keinen_kandidaten(bau):
    erg = bau()
    wehr = next(t for t in erg["trends"] if t["id"] == "ruestung-europa")
    assert "kühlt ab" in wehr["kein_kandidat"] and wehr["kandidaten"] == []


def test_kandidat_als_ersatz_im_selben_trend(bau):
    # KI-Halbleiter hat schon einen Depot-Titel; der Kandidat ist als zweiter Titel zu schwach und kommt nur als Ersatz in Frage
    erg = bau()
    k = kand(erg, "CHIPA.X")
    assert k["platz"]["art"] == "tausch" and k["platz"]["verdraengt"] == "ALTA.X"
    assert k["platz"]["vorsprung_pct"] == 5.2 and k["platz"]["vorsprung_pct"] >= k["platz"]["noetig_pct"]
    assert "Haltedauer erfüllt" in k["platz"]["text"]
    assert erg["depot_plaetze"]["tausch"][0]["neu"] == "CHIPA.X"
    assert len([x for x in erg["kandidaten"] if x["trend_id"] == "ki-halbleiter"]) <= 2
    assert k["ueberschneidung"]["im_trend"] == ["ALTA.X"] and k["ueberschneidung"]["stufe"] == "mittel"


def test_freier_platz_fuer_neues_thema(bau, eingabe):
    eingabe["steckbriefe"] = []                                            # ohne Steckbrief gehört ALTA.X zu keinem Trend
    erg = bau()
    k = kand(erg, "CHIPA.X")
    assert k["platz"]["art"] == "frei" and k["rang"] == 1 and k["ueberschneidung"]["stufe"] == "keine"
    zweiter = kand(erg, "TRIA.X")                                           # zweiter Titel im Trend: 1.78 < 2.0 Punkte
    assert zweiter is None and any(a["sym"] == "TRIA.X" for a in erg["abgelehnt"])
    assert {"art": "titel", "sym": "CHIPA.X"}.items() <= next(o for o in erg["recherche_offen"] if o.get("sym") == "CHIPA.X").items()


def test_kein_platz_verdraengt_den_schwaechsten_freien_titel(bau, eingabe):
    eingabe["steckbriefe"] = []
    eingabe["einstellungen"]["werte"]["radar_pro"]["max_plaetze"] = 3
    k = kand(bau(), "CHIPA.X")
    assert k["platz"]["art"] == "tausch" and k["platz"]["verdraengt"] == "ALTA.X"   # ALTB.X ist bis April gesperrt und bleibt


def test_mindesthaltedauer_sperrt_die_verdraengung(bau, eingabe):
    eingabe["steckbriefe"] = []
    eingabe["einstellungen"]["werte"]["radar_pro"]["max_plaetze"] = 3
    for p in eingabe["data"]["depot"]["positionen"]:
        p["seit"], p["frei_ab"] = "2026-09-15", "2027-03-15"
    k = kand(bau(), "CHIPA.X")
    assert k["platz"]["art"] == "warteliste" and k["platz"]["frei_ab"] == "2027-03-17" and "Mindesthaltedauer" in k["platz"]["text"] and "17.03.2027" in k["platz"]["text"]


def test_zu_kleiner_vorsprung_bleibt_auf_der_warteliste(bau, eingabe):
    eingabe["steckbriefe"] = []
    eingabe["einstellungen"]["werte"]["radar_pro"]["max_plaetze"] = 3
    eingabe["data"]["zustand"]["ALTA.X"]["erw"] = 4.5                      # Vorsprung 1.9 < Tauschkosten plus 2 Punkte Puffer
    eingabe["data"]["basis"]["ALTB.X"]["e"] = 5.0
    eingabe["data"]["basis"]["NETZB.X"] = {"e": 5.5, "note": 0.5, "teile": {}}
    k = kand(bau(), "CHIPA.X")
    assert k["platz"]["art"] == "warteliste" and k["platz"]["vorsprung_pct"] < k["platz"]["noetig_pct"]


def test_titel_auf_verkaufen_wird_zuerst_ersetzt(bau, eingabe):
    eingabe["steckbriefe"] = []
    eingabe["einstellungen"]["werte"]["radar_pro"]["max_plaetze"] = 3
    eingabe["data"]["zustand"]["NETZB.X"] = {"signal": "Verkaufen", "erw": 6.0}
    k = kand(bau(), "CHIPA.X")
    assert k["platz"]["verdraengt"] == "NETZB.X" and "Verkaufen" in k["platz"]["text"]


def test_karte_hat_begruendung_szenarien_und_risiken(bau):
    k = kand(bau(), "CHIPA.X")
    assert len(k["begruendung"]) >= 5 and k["begruendung"][0].startswith("KI-Halbleiter: Stärke")
    assert all("Kursziel" not in s for s in k["begruendung"])
    sz = k["erwartung"]["szenarien"]
    assert sz["schlecht"]["kurs"] < k["kurs"] < sz["gut"]["kurs"] and sum(sz[n]["p"] for n in sz) == 100
    r = k["aussenrisiken"][0]                                              # vom Trend übernommen, mit Marktwahrscheinlichkeit
    assert r["ereignis"] == "Rezession beginnt" and r["quelle"] == "Prognosemarkt (skaliert)" and r["p_pct"] > r["p_basis_pct"]
    assert "vom Trend übernommen" in r["herkunft"] and k["erwartung"]["risiko_schub_pct"] < 0


def test_persoenliche_regeln_lassen_sich_nicht_aufweichen():
    p = parameter({"werte": {"radar_pro": {"max_je_trend": 5, "haltedauer_tage": 30, "unbekannt": 1, "max_plaetze": "x"}}})
    assert p["max_je_trend"] == 2 and p["haltedauer_tage"] == 183 and "unbekannt" not in p and p["max_plaetze"] == 6


def test_leeres_depot_und_fehlende_dateien(bau, eingabe):
    eingabe["data"]["depot"] = {"kasse_chf": 5000, "positionen": []}
    erg = bau(trichter=None, scout=None, steckbriefe=[], recherche=None, maerkte=None)
    assert erg["depot_plaetze"]["frei"] == erg["depot_plaetze"]["plaetze"] == 4 and kand(erg, "CHIPA.X")["platz"]["art"] == "frei"
    eingabe["data"]["depot"] = {}
    assert bau()["depot_plaetze"]["plaetze"] == 0
