import copy, json, sys
from pathlib import Path

import pytest

ORT = Path(__file__).resolve().parent
sys.path.insert(0, str(ORT.parents[2]))   # Stamm des Repos → Paket «module.thesen»


@pytest.fixture
def beispiel():
    """Erfundene These (Formatvorlage), bereits wie nach dem Einbauen ergänzt."""
    from module.thesen import modell
    t = json.loads((ORT.parent / 'beispiele' / 'these_beispiel.json').read_text(encoding='utf-8'))
    t.pop('_hinweis')
    _, t = modell.einbauen(None, t, '2026-03-02', naechste_zahlen='2026-04-23')
    return copy.deepcopy(t)


@pytest.fixture
def kurse():
    """Tageskurse BSP.X: 60 Handelstage um 100."""
    import datetime as dt
    d, out = dt.date(2026, 1, 5), []
    while len(out) < 60:
        if d.weekday() < 5:
            out.append([d.isoformat(), 100.0])
        d += dt.timedelta(days=1)
    return out
