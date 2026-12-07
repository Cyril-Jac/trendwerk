# -*- coding: utf-8 -*-
import pytest

from module.labor import coach as C, demo

TAGE = demo.handelstage(700, ende='2026-12-04')
HEUTE = TAGE[-1]


def t(tag, saxo, richtung, menge, kurs, name=None):
    return {'datum': TAGE[tag] if isinstance(tag, int) else tag, 'saxo': saxo, 'richtung': richtung, 'menge': menge, 'kurs': kurs,
            'betrag_chf': -menge * kurs if richtung == 'K' else menge * kurs, 'name': name or 'Firma ' + saxo}


def reihe(punkte):
    """Stückweise gerade Kursreihe aus (Index, Kurs)-Stützpunkten."""
    c = []
    for (i0, k0), (i1, k1) in zip(punkte, punkte[1:]):
        c += [k0 + (k1 - k0) * (i - i0) / (i1 - i0) for i in range(i0, i1)]
    c.append(punkte[-1][1])
    return {'d': TAGE[punkte[0][0]:punkte[-1][0] + 1], 'c': c}


def test_aus_csv():
    text = 'datum;saxo;richtung;menge;kurs;betrag_chf;name\n2025-01-21;AAA:xnas;K;16;106.52;-1613.43;Firma A\n2025-02-01;AAA:xnas;Verkauf;16;120;1900;Firma A\n;;;;;;\n'
    z = C.aus_csv(text)
    assert [x['richtung'] for x in z] == ['K', 'V'] and z[0]['menge'] == 16 and z[1]['kurs'] == 120


def test_positionen_durchschnitt_teilverkauf_und_offen():
    pos = C.positionen([t(10, 'A', 'K', 10, 100), t(20, 'A', 'K', 10, 80), t(30, 'A', 'V', 5, 120), t(40, 'A', 'V', 15, 90),
                        t(50, 'B', 'K', 3, 50), t(5, 'C', 'V', 1, 10)], HEUTE)
    a = next(p for p in pos if p['saxo'] == 'A')
    assert a['offen'] is False and a['von'] == TAGE[10] and a['bis'] == TAGE[40]
    assert a['gekauft'] == 1800 and a['erloes'] == 5 * 120 + 15 * 90
    assert a['kaeufe'][1]['einstand_vorher'] == 100
    assert a['verkaeufe'][0]['rendite'] == pytest.approx(120 / 90 - 1)
    b = next(p for p in pos if p['saxo'] == 'B')
    assert b['offen'] is True and b['bis'] == HEUTE
    assert len(pos) == 2                                             # Verkauf ohne Bestand zählt nicht


def test_positionen_split_ist_kein_handel():
    pos = C.positionen([t(10, 'S', 'K', 10, 300), t(50, 'S', 'V', 10, 400), t(50, 'S', 'K', 100, 40), t(90, 'S', 'V', 100, 45)], HEUTE)
    assert len(pos) == 1
    p = pos[0]
    assert p['von'] == TAGE[10] and p['bis'] == TAGE[90] and len(p['kaeufe']) == 1 and len(p['verkaeufe']) == 1
    assert p['kaeufe'][0]['kurs'] == pytest.approx(30) and p['kaeufe'][0]['menge'] == pytest.approx(100)
    assert p['erloes'] / p['gekauft'] - 1 == pytest.approx(0.5)


def test_etf_und_tagesgeschaeft_fallen_weg():
    trades = [t(10, 'E', 'K', 10, 100, 'iShares Core Welt UCITS ETF'), t(200, 'E', 'V', 10, 120, 'iShares Core Welt UCITS ETF'),
              t(10, 'D', 'K', 10, 100), t(11, 'D', 'V', 10, 101)]
    assert C.anreichern(C.positionen(trades, HEUTE), {}, HEUTE) == []


def test_muster_gewinn_abgegeben_und_verlierer_zu_lange():
    reihen = {'G': reihe([(0, 100), (100, 100), (200, 150), (400, 90), (699, 70)]),      # stieg 50 %, fiel dann unter den Einstand
              'W': reihe([(0, 50), (100, 50), (160, 65), (699, 65)])}
    trades = [t(100, 'G', 'K', 10, 100), t(100, 'W', 'K', 10, 50), t(160, 'W', 'V', 10, 65)]
    a = C.auswerten(trades, reihen, HEUTE)
    m = {k['id']: k for k in a['muster']}
    g = m['gewinn_abgegeben']
    assert g['n'] == 1 and g['basis'] == 2 and g['haeufigkeit'] == 0.5
    assert g['kosten_pct'] == pytest.approx(-80.0, abs=0.2)           # vom Hoch +50 % auf −30 %
    v = m['verlierer_zu_lange']
    assert v['n'] == 1 and v['kosten_pct'] == pytest.approx(-15.0, abs=0.2)
    assert a['kennzahlen']['trefferquote'] == 1.0 and a['kennzahlen']['offene_verlierer'] == 1
    assert a['muster'][0]['n'] > 0 and all(k['regel'] for k in a['muster'])
    assert a['teuerstes'] in ('gewinn_abgegeben', 'verlierer_zu_lange')


def test_muster_einstieg_am_hoch():
    reihen = {'H': reihe([(0, 50), (300, 100), (400, 80), (699, 80)]), 'T': reihe([(0, 100), (300, 60), (400, 75), (699, 75)])}
    trades = [t(300, 'H', 'K', 10, 100), t(300, 'T', 'K', 10, 60)]
    m = {k['id']: k for k in C.auswerten(trades, reihen, HEUTE)['muster']}['einstieg_am_hoch']
    assert m['n'] == 1 and m['basis'] == 2
    assert m['kosten_pct'] < -10
    assert m['beispiele'][0]['name'] == 'Firma H'


def test_muster_nachgekauft_im_minus():
    reihen = {'N': reihe([(0, 100), (100, 100), (200, 80), (400, 60), (699, 60)])}
    trades = [t(100, 'N', 'K', 10, 100), t(200, 'N', 'K', 10, 80)]
    m = {k['id']: k for k in C.auswerten(trades, reihen, HEUTE)['muster']}['nachgekauft_im_minus']
    assert m['n'] == 1 and m['kosten_pct'] == pytest.approx(-25.0, abs=0.2)
    assert 'nicht ausgezahlt' in m['text']


def test_muster_gewinner_zu_frueh():
    reihen = {'F': reihe([(0, 100), (100, 100), (150, 120), (300, 180), (699, 180)])}
    trades = [t(100, 'F', 'K', 10, 100), t(150, 'F', 'V', 10, 120)]
    m = {k['id']: k for k in C.auswerten(trades, reihen, HEUTE)['muster']}['gewinner_zu_frueh']
    assert m['n'] == 1 and m['kosten_pct'] < -15


def test_ohne_trades_und_ohne_kurse():
    a = C.auswerten([], {}, HEUTE)
    assert a['kennzahlen']['positionen'] == 0 and all(k['n'] == 0 for k in a['muster']) and a['teuerstes'] is None
    b = C.auswerten([t(100, 'X', 'K', 1, 10), t(300, 'X', 'V', 1, 12)], {}, HEUTE)
    assert b['kennzahlen']['abgeschlossen'] == 1 and b['ohne_kurse'] == ['Firma X']
    assert 'ß' not in str(a) + str(b)
