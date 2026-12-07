from radar_pro.basis import schluessel
from radar_pro.trends import katalog_laden, landkarte, reife, staerke


def t(mom, r6m, hoch, vol=0.3, r1m=0.02, sym="A"):
    return {"sym": sym, "mom": mom, "r6m": r6m, "vom_hoch": hoch, "vol": vol, "r1m": r1m}


def test_umlaute_und_ersatzschreibung_sind_dasselbe_thema():
    assert schluessel("Oel und Gas") == schluessel("Öl und Gas")
    assert schluessel("Ruestung Europa") == schluessel("Rüstung  Europa")


def test_staerke_steigt_mit_vorsprung_und_breite():
    stark, _ = staerke([t(0.8, 0.3, -0.02), t(0.6, 0.2, -0.05, sym="B")], 0.10)
    schwach, teile = staerke([t(0.05, -0.1, -0.30), t(0.0, -0.2, -0.25, sym="B")], 0.10)
    assert stark > 75 > 40 > schwach
    assert teile["breite"] == -1
    assert staerke([], 0.1) == (None, {})


def test_reife_stufen():
    assert reife([t(0.4, -0.1, -0.26)], 0.1)["stufe"] == "abkühlend"
    assert reife([t(1.6, 0.9, -0.03)], 0.1)["stufe"] == "überhitzt"
    assert reife([t(0.5, 0.2, -0.03)], 0.1, hype="hoch")["stufe"] == "überhitzt"
    assert reife([t(0.9, 0.1, -0.05)], 0.1)["stufe"] == "reif"
    assert reife([t(0.3, 0.25, -0.02)], 0.1)["stufe"] == "früh"
    assert reife([t(0.6, 0.3, -0.04)], 0.1)["stufe"] == "Aufbau"
    assert reife([], 0.1)["stufe"] is None


def test_landkarte_fuehrt_quellen_zusammen(eingabe):
    trends, pool = landkarte(eingabe["data"], eingabe["scout"], katalog_laden(), eingabe["recherche"], eingabe["trichter"], eingabe["steckbriefe"])
    je = {x["id"]: x for x in trends}
    netz = je["strom-und-netze"]
    assert {"Katalog", "Radar", "Scout", "Recherche"} <= set(netz["quellen"])          # ein Trend, vier Quellen, kein Doppel
    assert sum(x["name"].startswith("Strom") for x in trends) == 1
    assert next(x for x in netz["titel"] if x["sym"] == "NETZA.X")["rolle"].startswith("Erfundener Marktführer")
    assert netz["kette"] and netz["kette"][0]["verdient"]
    assert netz["im_depot"] == ["NETZB.X"]
    assert je["ruestung-europa"]["name"] == "Rüstung Europa"                              # «Ruestung Europa» aus dem Radar trifft den Katalog
    assert any(x["sym"] == "TRIA.X" and x["zuordnung"] == "Sektor" for x in je["ki-halbleiter"]["titel"])
    assert "TRIB.X" in pool and not any(x["sym"] == "TRIB.X" for tr in trends for x in tr["titel"])   # ohne Thema keine Zuordnung
    assert trends[0]["staerke"] >= trends[1]["staerke"]


def test_belege_nur_mit_quelle_und_datum(eingabe):
    trends, _ = landkarte(eingabe["data"], None, katalog_laden(), eingabe["recherche"])
    belege = next(x for x in trends if x["id"] == "strom-und-netze")["belege"]
    assert all(b["quelle"] and b["datum"] for b in belege)
    assert not any("ohne Datum" in b["text"] for b in belege)
    assert belege[0]["datum"] == "2026-12-03"                                             # neuester zuerst


def test_katalog_ist_sauber():
    k = katalog_laden()
    assert len(k["trends"]) >= 5 and len({x["id"] for x in k["trends"]}) == len(k["trends"])
    for tr in k["trends"]:
        assert tr["kette"] and all(s["stufe"] and s["verdient"] for s in tr["kette"])
        assert all(b.get("quelle") and b.get("url") and b.get("datum") for b in tr["belege"])


def test_steckbrief_risiken_gelten_fuer_den_trend(eingabe):
    trends, _ = landkarte(eingabe["data"], None, {"trends": []}, None, None, eingabe["steckbriefe"])
    ki = next(x for x in trends if x["name"] == "KI-Halbleiter")
    assert [r["pm"]["slug"] for r in ki["aussenrisiken"]] == ["erfundener-markt-rezession"]   # nur Risiken mit Markt wandern zum Trend


def test_zusatz_in_klammern_und_laengerer_name_sind_dasselbe_thema():
    data = {"themen": [{"name": "Auftragsfertiger für Medikamente ausserhalb Chinas", "titel": [{"sym": "A", "mom": 0.3, "r6m": 0.1, "vom_hoch": -0.05}]}]}
    scout = [{"thema": "Auftragsfertiger für Medikamente ausserhalb Chinas (Gesetz XY): Untertitel", "titel": [{"sym": "A", "name": "Firma A", "rolle": "Rolle A"}]},
             {"thema": "Strom", "titel": []}, {"thema": "Stromspeicher", "titel": []}]
    trends, _ = landkarte(data, scout, {"trends": []})
    assert len([x for x in trends if x["name"].startswith("Auftragsfertiger")]) == 1
    assert trends[0]["titel"][0]["rolle"] == "Rolle A" and set(trends[0]["quellen"]) == {"Radar", "Scout"}
    assert {"Strom", "Stromspeicher"} <= {x["name"] for x in trends}          # kurze Namen werden nicht zusammengelegt
