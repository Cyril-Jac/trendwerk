# -*- coding: utf-8 -*-
import pytest

from module.labor import kurse as K


def test_aus_yahoo_laesst_luecken_weg():
    res = {'timestamp': [1764547200, 1764633600, 1764720000], 'indicators': {'quote': [{'close': [10.0, None, 12.0]}]}, 'meta': {'currency': 'USD', 'symbol': 'X'}}
    r = K.aus_yahoo(res)
    assert r['d'] == ['2025-12-01', '2025-12-03'] and r['c'] == [10.0, 12.0] and r['cur'] == 'USD' and r['name'] == 'X'


@pytest.mark.parametrize('saxo,yahoo', [('ASML:xams', 'ASML.AS'), ('NVDA:xnas', 'NVDA'), ('RHM:xetr', 'RHM.DE'), ('700:xhkg', '0700.HK'),
                                         ('ABC:xeur', None), ('EURUSD', None), ('A/B:xnas', None), ('', None)])
def test_yahoo_symbol(saxo, yahoo):
    assert K.yahoo_symbol(saxo) == yahoo


def test_yahoo_symbol_ausnahme_geht_vor():
    assert K.yahoo_symbol('RHMG:xetr', {'RHMG:xetr': 'RHM.DE'}) == 'RHM.DE'


def test_kurs_am_und_rendite():
    r = {'d': ['2026-01-02', '2026-01-05', '2026-01-06'], 'c': [10.0, 11.0, 12.1]}
    assert K.kurs_am(r, '2026-01-04') == 10.0 and K.kurs_am(r, '2026-01-01') is None and K.kurs_am(r, '2026-02-01') == 12.1
    assert K.rendite(r, '2026-01-02', '2026-01-06') == pytest.approx(0.21) and K.rendite(r, '2025-12-01', '2026-01-06') is None
    assert K.plus_tage('2026-01-31', 30) == '2026-03-02' and K.tage_zwischen('2026-01-01', '2026-03-01') == 59


def test_laden_filtert_leere():
    holen = lambda s, spanne: {'d': ['2026-01-02'], 'c': [1.0]} if s == 'A' else None
    assert set(K.laden(['A', 'B', 'A', None], holen=holen)) == {'A'}
