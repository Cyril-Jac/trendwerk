# -*- coding: utf-8 -*-
"""Tests für werkzeug/datei_hochladen.py (ohne Netz)."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import datei_hochladen as D  # noqa: E402


def test_nutzlast_fuer_erlaubte_datei():
    n = D.nutzlast('radar_pro_recherche.json', {'stand': '2026-12-07', 'trends': []}, 'wochenlauf')
    z = n['dateien'][0]
    assert z['name'] == 'radar_pro_recherche.json' and z['stand'] == '2026-12-07' and z['lauf'] == 'wochenlauf' and z['groesse'] > 0


def test_andere_namen_sind_gesperrt():
    for name in ('data.json', 'steckbriefe.json', '../x.json', 'Radar.json'):
        with pytest.raises(ValueError):
            D.nutzlast(name, {}, 'x')


def test_ohne_schluessel_wird_nichts_geschrieben(tmp_path, monkeypatch, capsys):
    monkeypatch.delenv('TRENDWERK_KEY', raising=False); monkeypatch.delenv('TW_KEY', raising=False)
    f = tmp_path / 'radar_pro_recherche.json'; f.write_text('{}', encoding='utf-8')
    assert D.main([str(f)]) == 3
    assert 'kein Schlüssel' in capsys.readouterr().out
