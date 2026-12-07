# -*- coding: utf-8 -*-
import numpy as np
import pytest

from module.labor import backtest as bt, demo


def gerade(n, start=100.0, tagesrendite=0.0):
    return [start * (1 + tagesrendite) ** i for i in range(n)]


def test_raster_fuellt_luecken_und_laesst_anfang_leer():
    tage = demo.handelstage(6)
    reihen = {'W': {'d': tage, 'c': [1, 2, 3, 4, 5, 6]}, 'X': {'d': [tage[2], tage[4]], 'c': [10.0, 20.0]}}
    t, P = bt.raster(reihen, 'W')
    assert t == tage
    assert np.isnan(P['X'][0]) and np.isnan(P['X'][1])
    assert list(P['X'][2:]) == [10.0, 10.0, 20.0, 20.0]


def test_raster_ohne_weltindex():
    with pytest.raises(ValueError):
        bt.raster({'X': {'d': ['2026-01-02'], 'c': [1.0]}}, 'W')


def test_kennzahlen_ohne_blick_in_die_zukunft():
    n = 300
    tage = demo.handelstage(n)
    c = gerade(n, 100, 0.001)
    c2 = c[:280] + [x * 5 for x in c[280:]]            # Sprung nach dem Stichtag
    a = bt.kennzahlen(bt.raster({'W': {'d': tage, 'c': c}}, 'W')[1], 270)
    b = bt.kennzahlen(bt.raster({'W': {'d': tage, 'c': c2}}, 'W')[1], 270)
    assert a == b
    assert a['W']['mom'] == pytest.approx(1.001 ** 231 - 1, rel=1e-9)
    assert a['W']['vom_hoch'] == pytest.approx(0.0)


def test_kennzahlen_braucht_ein_jahr_geschichte():
    tage = demo.handelstage(300)
    P = bt.raster({'W': {'d': tage, 'c': gerade(300)}, 'X': {'d': tage[100:], 'c': gerade(200)}}, 'W')[1]
    assert set(bt.kennzahlen(P, 280)) == {'W'}
    assert bt.kennzahlen(P, 100) == {}


def kz(mom, vom_hoch=0.0, vol=0.2, max1t=0.02):
    return {'mom': mom, 'vom_hoch': vom_hoch, 'vol': vol, 'max1t': max1t}


def test_kandidaten_regel():
    k = {'W': kz(0.10), 'A1': kz(0.50), 'A2': kz(0.40), 'A3': kz(0.30), 'A4': kz(0.20), 'A5': kz(0.15), 'A6': kz(0.12),
         'B1': kz(0.05), 'B2': kz(0.04), 'B3': kz(0.90)}
    wahl, alle = bt.kandidaten(k, {'A': ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], 'B': ['B1', 'B2', 'B3'], 'C': ['C1', 'A1']}, 'W')
    assert wahl == {'A': ['A1', 'A2']}                 # bestes Drittel von sechs = zwei Titel; Korb B ohne Rückenwind
    assert set(alle) == {'A', 'B'}                     # Korb C hat zu wenig Titel mit Daten


def test_kandidaten_filter_hoch_und_lotterie():
    k = {'W': kz(0.0), 'A1': kz(0.5, vom_hoch=-0.25), 'A2': kz(0.4), 'A3': kz(0.3), 'A4': kz(0.2), 'A5': kz(0.1), 'A6': kz(0.05)}
    assert bt.kandidaten(k, {'A': ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']}, 'W')[0] == {'A': ['A2']}
    k['A2'] = kz(0.4, vol=0.9, max1t=0.4)              # Lotterie-Aktie
    assert bt.kandidaten(k, {'A': ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']}, 'W')[0] == {}


def test_kandidaten_hoechstens_zwei_pro_korb():
    k = {'W': kz(0.0), **{f'A{i}': kz(1 - i / 20) for i in range(12)}}
    wahl, _ = bt.kandidaten(k, {'A': [f'A{i}' for i in range(12)]}, 'W')
    assert wahl == {'A': ['A0', 'A1']}
    assert len(bt.kandidaten(k, {'A': [f'A{i}' for i in range(12)]}, 'W', max_pro_korb=1)[0]['A']) == 1


def test_max_rueckgang():
    assert bt.max_rueckgang([100, 120, 90, 130, 117]) == pytest.approx(-0.25)
    assert bt.max_rueckgang([1, 2, 3]) == 0.0


def test_tranchen_kurve_kosten_und_cash():
    n = 400
    P = {'X': np.array(gerade(n, 50.0, 0.0))}
    stichtage = list(range(252, n - 1, 21))
    kurve, umschlag, cash = bt.tranchen_kurve(P, n, stichtage, [['X']] * len(stichtage), kosten=0.01)
    assert kurve[0] == pytest.approx((5 + 0.99) / 6)   # erste Tranche gekauft, fünf noch im Cash
    assert kurve[-1] == pytest.approx(0.99)            # jede Tranche zahlt genau einmal den Kauf, danach kein Umschlag
    leer, _, cash_leer = bt.tranchen_kurve(P, n, stichtage, [[]] * len(stichtage), kosten=0.01)
    assert leer[-1] == pytest.approx(1.0) and cash_leer == pytest.approx(1.0)
    assert 0 < cash < 0.5


def test_tranchen_kurve_rendite_ohne_kosten():
    n = 400
    P = {'X': np.array(gerade(n, 50.0, 0.001)), 'Y': np.array(gerade(n, 10.0, 0.0))}
    stichtage = list(range(252, n - 1, 21))
    kurve, _, _ = bt.tranchen_kurve(P, n, stichtage, [['X']] * len(stichtage), kosten=0.0)
    erwartet = np.mean([1.001 ** (n - 1 - stichtage[k]) for k in range(6)])
    assert kurve[-1] == pytest.approx(erwartet)


def test_rueckrechnung_ohne_auswahlwissen_ist_ehrlich():
    """Titel ohne dauerhafte Stärke, aber ein Korb mit starkem Rückenwind: Der Vorsprung darf nicht der Auswahl zugeschrieben werden."""
    reihen, koerbe = demo.kurse(n=1100, koerbe=4, titel=8, saat=3, drift_korb=[0.25, 0.0, 0.0, 0.0], auswahl_bonus=0.0)
    e = bt.rueckrechnung(reihen, koerbe, welt=demo.WELT, laeufe=120, saat=1)
    assert 'fehler' not in e
    assert e['urteil_art'] != 'auswahl'
    assert 0.0 <= e['anteil_zufall_geschlagen'] <= 1.0
    z = e['zerlegung']
    assert z['koerbe'] + z['zeitpunkt'] + z['auswahl'] == pytest.approx(z['gesamt'], abs=2e-4)
    assert len(e['kurven']['tage']) == len(e['kurven']['strategie']) == len(e['kurven']['zufall']['p50'])
    assert e['strategie']['max_rueckgang'] <= 0
    k = e['kurven']['zufall']
    assert all(a <= b <= c for a, b, c in zip(k['p5'], k['p50'], k['p95']))


def test_rueckrechnung_erkennt_echte_auswahl():
    """Titel mit dauerhafter Stärke: Die Regel (Momentum) findet sie und schlägt fast alle Zufallsdepots."""
    reihen, koerbe = demo.kurse(n=1300, koerbe=4, titel=9, saat=5, drift_korb=[0.10], auswahl_bonus=0.45)
    e = bt.rueckrechnung(reihen, koerbe, welt=demo.WELT, laeufe=150, saat=2)
    assert e['anteil_zufall_geschlagen'] >= 0.9
    assert e['urteil_art'] in ('auswahl', 'kein_vorsprung')
    assert e['zerlegung']['auswahl'] > 0


def test_rueckrechnung_gleiche_saat_gleiches_ergebnis():
    reihen, koerbe = demo.kurse(n=700, koerbe=3, titel=6, saat=9)
    a = bt.rueckrechnung(reihen, koerbe, welt=demo.WELT, laeufe=40, saat=4)
    b = bt.rueckrechnung(reihen, koerbe, welt=demo.WELT, laeufe=40, saat=4)
    assert a == b


def test_rueckrechnung_zu_wenig_daten():
    reihen, koerbe = demo.kurse(n=200, koerbe=2, titel=4)
    assert 'fehler' in bt.rueckrechnung(reihen, koerbe, welt=demo.WELT, laeufe=5)
    assert 'fehler' in bt.rueckrechnung(reihen, {'A': ['A01']}, welt=demo.WELT, laeufe=5)


@pytest.mark.parametrize('s,w,k,a,n,art', [
    (1.5, 1.2, 1.4, 0.95, 40, 'auswahl'), (1.5, 1.2, 1.4, 0.40, 40, 'koerbe'), (1.5, 1.2, 1.4, 0.75, 40, 'unklar'),
    (1.1, 1.2, 1.0, 0.95, 40, 'kein_vorsprung'), (1.21, 1.2, 1.0, 0.99, 40, 'kein_vorsprung'), (1.5, 1.2, 1.4, 0.95, 8, 'offen')])
def test_urteil(s, w, k, a, n, art):
    got, satz = bt.urteil(s, w, k, 1.3, a, n)
    assert got == art
    assert satz.count('.') >= 1 and 'ß' not in satz
