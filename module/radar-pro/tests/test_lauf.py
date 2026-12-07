import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from radar_pro import prognosemarkt as pm
from radar_pro.speicher import Speicher

HIER = Path(__file__).resolve().parent
LAUF = HIER.parent / "lauf.py"


def kopie(ziel):
    """Erfundene Testdaten in einen Laufordner kopieren, ohne die Vorsilbe «erfunden_» (so heissen die Dateien im Lauf)."""
    ziel.mkdir(parents=True, exist_ok=True)
    for f in (HIER / "erfunden").glob("erfunden_*.json"):
        shutil.copy(f, ziel / f.name[len("erfunden_"):])
    return ziel


def test_probelauf_schreibt_ergebnis(tmp_path):
    kopie(tmp_path / "d")
    r = subprocess.run([sys.executable, str(LAUF), "--ordner", str(tmp_path / "d"), "--heute", "2026-12-07"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    erg = json.loads((tmp_path / "d" / "radar_pro.json").read_text(encoding="utf-8"))
    assert erg["schema"] == 1 and erg["tag"] == "2026-12-07" and erg["kandidaten"] and erg["trends"] and erg["methodik"]
    assert erg["quellen"]["trichter_fehlt"] is False and erg["quellen"]["prognosemaerkte"] == "Datei"
    assert {"trends", "rangliste", "kandidaten", "depot_plaetze", "recherche_offen", "parameter", "kurz"} <= set(erg)
    # das Protokoll des Workflows ist öffentlich: nur Anzahlen, keine Titel, keine Beträge
    assert "CHIPA" not in r.stdout and "CHF" not in r.stdout and "6000" not in r.stdout


def test_ohne_data_json_bricht_der_lauf_sauber_ab(tmp_path):
    r = subprocess.run([sys.executable, str(LAUF), "--ordner", str(tmp_path)], capture_output=True, text=True)
    assert r.returncode == 2 and "data.json fehlt" in r.stdout


def test_ohne_schluessel_kein_netz(monkeypatch):
    monkeypatch.delenv("TRENDWERK_KEY", raising=False)
    r = subprocess.run([sys.executable, str(LAUF), "--trocken"], capture_output=True, text=True, env={"PATH": "/usr/bin:/bin"})
    assert r.returncode == 3 and "nicht erreichbar" in r.stdout


class Antwort:
    def __init__(self, status, daten):
        self.status_code, self._d, self.text = status, daten, json.dumps(daten)

    def json(self):
        return self._d


class Sitzung:
    def __init__(self, antworten):
        self.antworten, self.rufe = antworten, []

    def request(self, methode, url, headers=None, timeout=None, data=None):
        self.rufe.append((methode, url, headers, json.loads(data) if data else None))
        return self.antworten[url.split("/trendwerk")[1].split("?")[0]]


def test_speicher_liest_und_schreibt_ueber_die_edge_function():
    s = Sitzung({"/datei": Antwort(200, {"name": "data.json", "inhalt": {"a": 1}}), "/schreiben": Antwort(200, {"ok": True}),
                 "/doks": Antwort(200, {"doks": [{"id": "chat", "daten": {}}, {"id": "einstellungen", "daten": {"werte": {"min_position_chf": 1}}}]})})
    sp = Speicher("k" * 30, "https://x.invalid/functions/v1/trendwerk", s)
    assert sp.datei("data.json") == {"a": 1} and sp.einstellungen() == {"werte": {"min_position_chf": 1}}
    sp.schreiben("radar_pro.json", {"ä": 1}, "radar-pro", "2026-12-07T00:00:00+00:00", {"id": "x", "lauf": "radar-pro"})
    methode, url, kopf, daten = s.rufe[-1]
    assert methode == "POST" and url.endswith("/schreiben") and kopf["x-cockpit-key"] == "k" * 30
    assert daten["dateien"][0]["name"] == "radar_pro.json" and daten["dateien"][0]["lauf"] == "radar-pro" and daten["lauf"]["id"] == "x"
    assert set(daten) == {"dateien", "lauf"}                                # schreibt nur die eigene Datei, nie Depot, Steckbriefe oder Kriterien


def test_speicher_fehlende_datei_und_fehler():
    s = Sitzung({"/datei": Antwort(404, {"fehler": "nicht vorhanden"}), "/schreiben": Antwort(403, {"fehler": "nur lesen"})})
    sp = Speicher("k" * 30, "https://x.invalid/functions/v1/trendwerk", s)
    assert sp.datei("trichter.json") is None
    with pytest.raises(RuntimeError, match="403"):
        sp.schreiben("radar_pro.json", {}, "radar-pro", "x")
    with pytest.raises(RuntimeError, match="TRENDWERK_KEY"):
        Speicher("", "https://x.invalid/functions/v1/trendwerk", s).datei("data.json")


def markt(slug, ja, liq=50000, zu=False):
    return {"slug": slug, "question": "Frage " + slug, "outcomes": '["Yes","No"]', "outcomePrices": json.dumps([str(ja), str(1 - ja)]),
            "endDate": "2027-06-30T00:00:00Z", "closed": zu, "liquidityNum": liq, "volumeNum": 1000}


def test_prognosemaerkte_je_slug_und_fehlende():
    def hole(pfad, params):
        return [markt("a", 0.3)] if params.get("slug") == "a" else []
    maerkte, fehlt = pm.holen(["a", "b"], "2026-12-07", hole, pause=0)
    assert maerkte["a"]["ja"] == 0.3 and maerkte["a"]["ende"] == "2027-06-30" and fehlt == ["b"]


def test_slugs_aus_trends_und_steckbriefen_und_notloesung(eingabe):
    trends = [{"aussenrisiken": [{"slug": "x"}, {"pm": {"slug": "y"}}, {"ereignis": "ohne Markt"}]}]
    assert pm.slugs_aus(trends, eingabe["steckbriefe"]) == ["erfundener-markt-rezession", "x", "y"]
    assert pm.aus_gedaechtnis(eingabe["data"])["erfundener-markt-rezession"]["ja"] == 0.30


def test_vorschlaege_filtern_liquiditaet_und_geschlossene():
    def hole(pfad, params):
        return {"events": [{"closed": False, "markets": [markt("gut", 0.4), markt("duenn", 0.4, liq=500), markt("zu", 0.4, zu=True)]}]}
    v = pm.vorschlaege(["Suche"], "2026-12-07", hole)
    assert [x["slug"] for x in v] == ["gut"]
