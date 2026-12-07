import copy
import datetime as dt
import json
import sys
from pathlib import Path

import pytest

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER.parent))
DATEN = HIER / "erfunden"   # erfundene Daten; Dateien mit Vorsilbe «erfunden_», damit kein Name wie eine echte Laufdatei aussieht
HEUTE = dt.date(2026, 12, 7)


def lies(name):
    return json.loads((DATEN / ("erfunden_" + name)).read_text(encoding="utf-8"))


@pytest.fixture
def eingabe():
    """Erfundene Eingaben als frische Kopie: data, trichter, scout, steckbriefe, recherche, maerkte, einstellungen."""
    return copy.deepcopy({"data": lies("data.json"), "trichter": lies("trichter.json"), "scout": lies("scout.json"),
                          "steckbriefe": lies("steckbriefe.json"), "recherche": lies("radar_pro_recherche.json"),
                          "maerkte": lies("maerkte.json"), "einstellungen": lies("einstellungen.json")})


@pytest.fixture
def bau(eingabe):
    from radar_pro.bericht import bauen
    from radar_pro.trends import katalog_laden

    def _bau(**anders):
        e = {**eingabe, **anders}
        return bauen(e["data"], e["trichter"], e["scout"], e["steckbriefe"], e["recherche"], katalog_laden(), e["maerkte"], e["einstellungen"], HEUTE)
    return _bau
