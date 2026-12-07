# -*- coding: utf-8 -*-
import pytest

from module.labor import demo, wertung as W


def reihe(tage, start, tagesrendite):
    return {'d': tage, 'c': [start * (1 + tagesrendite) ** i for i in range(len(tage))]}


TAGE = demo.handelstage(400, ende='2026-12-04')
REIHEN = {'WELT': reihe(TAGE, 100, 0.0005), 'AUF': reihe(TAGE, 50, 0.002), 'AB': reihe(TAGE, 80, -0.001)}
START = TAGE[100]


def sig(sym, signal, datum=START, quelle='schwarm', **k):
    return {'datum': datum, 'quelle': quelle, 'sym': sym, 'name': sym, 'signal': signal, **k}


def test_aus_csv():
    text = 'datum;quelle;sym;name;signal;erw;kurs;cur;p_gut;k_gut;p_mittel;k_mittel;p_schlecht;k_schlecht\n' \
           '2026-01-05;schwarm;AUF;Firma Auf;Halten;3.4;50;USD;30;70;45;55;25;40\n2026-01-05;radar;AB;;Kandidat;;;;;;;;;\n;;;;;;;;;;;;;\n'
    z = W.aus_csv(text)
    assert len(z) == 2
    assert z[0]['p_gut'] == 30 and z[0]['k_schlecht'] == 40 and z[1]['kurs'] is None and z[1]['name'] == 'AB'


def test_erste_je_serie():
    s = [sig('AUF', 'Halten', '2026-01-05'), sig('AUF', 'Halten', '2026-01-12'), sig('AUF', 'Verkaufen', '2026-01-19'),
         sig('AUF', 'Halten', '2026-01-26'), sig('AUF', 'Halten', '2026-01-12', quelle='radar')]
    assert [(x['datum'], x['quelle']) for x in W.erste_je_serie(s)] == [
        ('2026-01-05', 'schwarm'), ('2026-01-12', 'radar'), ('2026-01-19', 'schwarm'), ('2026-01-26', 'schwarm')]


def test_werten_treffer_und_offen():
    heute = W.K.plus_tage(START, 100)
    e = W.werten([sig('AUF', 'Halten'), sig('AB', 'Halten'), sig('AB', 'Kein Einstieg', quelle='radar'), sig('AUF', 'Beobachten', quelle='radar'),
                  sig('FEHLT', 'Halten', quelle='x')], REIHEN, 'WELT', heute)
    nach = {(x['quelle'], x['sym']): x for x in e}
    assert nach[('schwarm', 'AUF')]['h']['1M']['treffer'] is True
    assert nach[('schwarm', 'AB')]['h']['3M']['treffer'] is False
    assert nach[('radar', 'AB')]['h']['3M']['treffer'] is True          # negatives Signal, Titel lag unter dem Markt
    assert nach[('radar', 'AUF')]['h']['1M']['treffer'] is None         # Beobachten hat keine Richtung
    assert nach[('schwarm', 'AUF')]['h']['6M'] == {'faellig': W.K.plus_tage(START, 182), 'offen': True}
    assert nach[('x', 'FEHLT')]['h']['1M'].get('fehlt') is True
    h = nach[('schwarm', 'AUF')]['h']['1M']
    assert h['abstand'] == pytest.approx(h['rendite'] - h['welt'], abs=1e-4)


def test_summen():
    heute = W.K.plus_tage(START, 100)
    e = W.werten([sig('AUF', 'Halten'), sig('AB', 'Halten'), sig('AB', 'Kein Einstieg', quelle='radar')], REIHEN, 'WELT', heute)
    s = {(g['quelle'], g['signal']): g for g in W.summen(e)}
    assert s[('schwarm', 'Halten')]['h']['1M']['trefferquote'] == 0.5
    assert s[('schwarm', 'Halten')]['h']['6M'] == {'n': 0, 'treffer': 0, 'gerichtet': 0, 'abstand': None, 'offen': 2, 'trefferquote': None, 'unsicher': None}
    assert s[('radar', '*')]['h']['3M']['trefferquote'] == 1.0
    assert s[('radar', '*')]['h']['3M']['abstand'] > 0                   # in Signalrichtung gerechnet


def test_eingetroffen():
    assert W.eingetroffen(100, 130, 100, 70) == 'mittel'
    assert W.eingetroffen(200, 130, 100, 70) == 'gut'
    assert W.eingetroffen(60, 130, 100, 70) == 'schlecht'
    assert W.eingetroffen(None, 130, 100, 70) is None and W.eingetroffen(100, 0, 100, 70) is None


def test_kalibrierung_noch_nichts_faellig():
    k = W.kalibrierung([sig('AUF', 'Halten', kurs=50, p_gut=30, k_gut=70, p_mittel=45, k_mittel=55, p_schlecht=25, k_schlecht=40)],
                       REIHEN, W.K.plus_tage(START, 30))
    assert k['n'] == 0 and k['brier'] is None and k['naechste_faelligkeit'] == W.K.plus_tage(START, 182)
    assert 'Noch kein Signal' in k['text']


def test_kalibrierung_rechnet_brier_und_stufen():
    heute = W.K.plus_tage(START, 200)
    sz = dict(p_gut=60, p_mittel=30, p_schlecht=10)
    kurs_auf = W.K.kurs_am(REIHEN['AUF'], START)
    kurs_ab = W.K.kurs_am(REIHEN['AB'], START)
    s = [sig('AUF', 'Halten', kurs=kurs_auf, k_gut=kurs_auf * 1.3, k_mittel=kurs_auf, k_schlecht=kurs_auf * 0.7, erw=10, **sz),   # gut trifft ein
         sig('AB', 'Halten', kurs=kurs_ab, k_gut=kurs_ab * 1.3, k_mittel=kurs_ab, k_schlecht=kurs_ab * 0.85, erw=10, **sz),       # schlecht trifft ein
         sig('AB', 'Halten', kurs=kurs_ab, quelle='kaputt', p_gut=50, p_mittel=30, p_schlecht=10, k_gut=1, k_mittel=1, k_schlecht=1)]  # Summe 90: fällt weg
    k = W.kalibrierung(s, REIHEN, heute)
    assert k['n'] == 2
    assert [f['kam'] for f in sorted(k['faelle'], key=lambda f: f['sym'])] == ['schlecht', 'gut']
    erwartet = ((0.6 - 1) ** 2 + 0.3 ** 2 + 0.1 ** 2 + 0.6 ** 2 + 0.3 ** 2 + (0.1 - 1) ** 2) / 2
    assert k['brier'] == pytest.approx(erwartet, abs=1e-3)
    assert k['szenarien']['gut'] == {'gesagt': 0.6, 'eingetroffen': 0.5}
    stufe = {(x['von'], x['bis']): x for x in k['stufen']}
    assert stufe[(50, 70)]['n'] == 2 and stufe[(50, 70)]['eingetroffen'] == 0.5 and stufe[(0, 20)]['eingetroffen'] == 0.5
    assert sum(x['n'] for x in k['stufen']) == 6


def test_auswerten_ganz():
    a = W.auswerten([sig('AUF', 'Halten'), sig('AB', 'Kein Einstieg', quelle='radar')], REIHEN, 'WELT', W.K.plus_tage(START, 40))
    assert a['signale'] == 2 and a['naechste_faelligkeit'] == W.K.plus_tage(START, 91) and a['kalibrierung']['n'] == 0
