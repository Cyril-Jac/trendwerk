# -*- coding: utf-8 -*-
"""Tests der Entscheid-Bilanz mit erfundenen Reihen (Symbole und Zahlen sind ausgedacht)."""
import json

import pytest

from module.labor import bilanz as B
from module.labor import kurse as K
from module.labor.demo import handelstage

TAGE = handelstage(200, ende='2027-06-30')


def reihe(start, schritt, cur):
    c = [start]
    for _ in TAGE[1:]:
        c.append(c[-1] * (1 + schritt))
    return {'d': TAGE, 'c': c, 'cur': cur}


@pytest.fixture
def reihen():
    return {'WELT': reihe(100, 0.0002, 'USD'), 'AKTIE': reihe(50, -0.001, 'USD'), 'HEBEL': reihe(80, 0.0005, 'EUR'),
            'NEU': reihe(20, 0.002, 'CHF'), 'USDCHF=X': reihe(0.85, 0.0, 'CHF'), 'EURCHF=X': reihe(0.93, 0.0, 'CHF')}


TAG0 = TAGE[20]
POS = [{'sym': 'AKTIE', 'cur': 'USD', 'cfd': False, 'stueck': 20, 'kurs': 50, 'fx': 0.85, 'wert_chf': 850},
       {'sym': 'HEBEL', 'cur': 'EUR', 'cfd': True, 'stueck': 10, 'kurs': 80, 'fx': 0.93, 'wert_chf': 744, 'fin_chf_jahr': 60},
       {'sym': 'HALT', 'cur': 'CHF', 'cfd': False, 'stueck': 1, 'kurs': 500, 'fx': 1, 'wert_chf': 500}]


def vorlage(tag, *arten):
    v = {'AKTIE': {'art': 'schliessen', 'sym': 'AKTIE', 'name': 'Aktie Eins', 'cfd': False, 'kosten_chf': 3, 'erw': 1.0, 'betrag_chf': 850},
         'HEBEL': {'art': 'schliessen', 'sym': 'HEBEL', 'name': 'Hebel Zwei', 'cfd': True, 'kosten_chf': 10, 'erw': 2.0, 'betrag_chf': 120},
         'NEU': {'art': 'kaufen', 'sym': 'NEU', 'name': 'Neu Drei', 'kosten_chf': 4, 'betrag_chf': 1000},
         'HALT': {'art': 'pruefen', 'sym': 'HALT', 'name': 'Halt Vier'}}
    return {'stand': tag + 'T11:00:00+00:00', 'vorschlaege': [v[a] for a in arten]}


def test_festhalten_nimmt_auf_und_rechnet_den_cfd_mit_vollem_volumen():
    r = B.festhalten([], vorlage(TAG0, 'AKTIE', 'HEBEL', 'NEU', 'HALT'), POS, TAG0)
    nach = {x['sym']: x for x in r}
    assert set(nach) == {'AKTIE', 'HEBEL', 'NEU', 'HALT'}
    assert nach['HEBEL']['wert_chf'] == pytest.approx(744) and nach['HEBEL']['vergleich'] == 'cash' and nach['HEBEL']['fin_chf_jahr'] == 60
    assert nach['AKTIE']['wert_chf'] == pytest.approx(850) and nach['AKTIE']['vergleich'] == 'welt' and nach['AKTIE']['fin_chf_jahr'] == 0
    assert nach['NEU']['wert_chf'] == 1000 and nach['NEU']['richtung'] == 1 and nach['HALT']['richtung'] == 0
    assert all(x['offen'] and x['datum'] == TAG0 and x['befolgt_am'] is None for x in r)


def test_wiederholter_rat_bleibt_einer_zurueckgezogener_kommt_neu():
    r = B.festhalten([], vorlage(TAG0, 'AKTIE', 'HEBEL'), POS, TAG0)
    r = B.festhalten(r, vorlage(TAG0, 'AKTIE', 'HEBEL'), POS, TAG0)        # derselbe Lauf zweimal
    r = B.festhalten(r, vorlage(TAGE[21], 'AKTIE', 'HEBEL'), POS, TAGE[21])
    assert len(r) == 2 and all(x['zuletzt'] == TAGE[21] for x in r)
    r = B.festhalten(r, vorlage(TAGE[22], 'HEBEL'), POS, TAGE[22])
    aktie = [x for x in r if x['sym'] == 'AKTIE']
    assert len(aktie) == 1 and not aktie[0]['offen'] and aktie[0]['zurueckgezogen'] == TAGE[22]
    r = B.festhalten(r, vorlage(TAGE[30], 'AKTIE', 'HEBEL'), POS, TAGE[30])
    assert [x['datum'] for x in r if x['sym'] == 'AKTIE'] == [TAG0, TAGE[30]]


def test_alte_vorlage_aendert_nichts():
    r = B.festhalten([], vorlage(TAGE[25], 'AKTIE'), POS, TAGE[25])
    r2 = B.festhalten(r, vorlage(TAGE[24]), POS, TAGE[26])
    assert r2 == r and r2[0]['offen']


def test_befolgt_erkennt_das_depot_ohne_depotdaten_nicht():
    r = B.festhalten([], vorlage(TAG0, 'AKTIE', 'NEU'), POS, TAG0)
    ohne = B.festhalten(r, None, [], TAGE[23])
    assert all(x['befolgt_am'] is None for x in ohne)
    neu_pos = [p for p in POS if p['sym'] != 'AKTIE'] + [{'sym': 'NEU', 'cur': 'CHF', 'wert_chf': 1000}]
    r = B.festhalten(r, None, neu_pos, TAGE[23])
    assert {x['sym']: x['befolgt_am'] for x in r} == {'AKTIE': TAGE[23], 'NEU': TAGE[23]}


def test_wert_cfd_gegen_bargeld_mit_finanzierung(reihen):
    r = B.festhalten([], vorlage(TAG0, 'HEBEL'), POS, TAG0)[0]
    bis = TAGE[60]
    e = B.wert_bis(r, reihen, 'WELT', bis)
    rt = K.rendite(reihen['HEBEL'], TAG0, bis)
    tage = K.tage_zwischen(TAG0, bis)
    assert e['vergleich_pct'] == 0.0
    assert e['wert_chf'] == pytest.approx(744 * (0 - rt) + 60 * tage / 365 - 10, abs=0.01)
    assert e['richtig'] is (e['wert_chf'] > 0)


def test_wert_aktie_gegen_weltindex_in_franken(reihen):
    r = B.festhalten([], vorlage(TAG0, 'AKTIE'), POS, TAG0)[0]
    bis = TAGE[80]
    e = B.wert_bis(r, reihen, 'WELT', bis)
    rt, rw = K.rendite(reihen['AKTIE'], TAG0, bis), K.rendite(reihen['WELT'], TAG0, bis)
    assert e['wert_chf'] == pytest.approx(850 * (rw - rt) - 3, abs=0.01) and e['wert_chf'] > 0 and e['richtig']
    # Der Dollar fällt: Titel und Weltindex verlieren in Franken gleich, der Abstand bleibt fast gleich
    schwach = {**reihen, 'USDCHF=X': reihe(0.85, -0.001, 'CHF')}
    e2 = B.wert_bis(r, schwach, 'WELT', bis)
    assert e2['titel_pct'] < e['titel_pct'] and e2['vergleich_pct'] < e['vergleich_pct']
    assert e2['wert_chf'] == pytest.approx(e['wert_chf'], rel=0.15)


def test_ohne_devisenreihe_wird_es_markiert(reihen):
    r = B.festhalten([], vorlage(TAG0, 'HEBEL'), POS, TAG0)[0]
    ohne = {k: v for k, v in reihen.items() if k != 'EURCHF=X'}
    assert B.wert_bis(r, ohne, 'WELT', TAGE[40]).get('fx_fehlt') is True


def test_kauf_rat_und_rat_ohne_richtung(reihen):
    r = B.festhalten([], vorlage(TAG0, 'NEU', 'HALT'), POS, TAG0)
    halt, neu = sorted(r, key=lambda x: x['sym'])
    e = B.wert_bis(neu, reihen, 'WELT', TAGE[60])
    assert e['wert_chf'] > 0 and e['richtig']
    assert B.wert_bis(halt, reihen, 'WELT', TAGE[60])['wert_chf'] is None


def test_auswerten_horizonte_text_und_meldungen(reihen):
    r = B.festhalten([], vorlage(TAG0, 'AKTIE', 'HEBEL', 'NEU', 'HALT'), POS, TAG0)
    r = B.festhalten(r, None, [p for p in POS if p['sym'] != 'HEBEL'], TAGE[22])
    heute = K.plus_tage(TAG0, 33)
    b = B.auswerten(r, reihen, 'WELT', heute)
    assert b['seit'] == TAG0 and len(b['raete']) == 4
    eins = {x['sym']: x for x in b['raete']}
    assert not eins['AKTIE']['h']['1M'].get('offen') and eins['AKTIE']['h']['3M']['offen']
    s = b['summe']
    assert s['laufend']['n'] == 3 and s['befolgt']['n'] == 1 and s['nicht_befolgt']['n'] == 2 and s['fest']['1M']['n'] == 3
    assert s['laufend']['wert_chf'] == pytest.approx(s['befolgt']['wert_chf'] + s['nicht_befolgt']['wert_chf'], abs=0.02)
    assert b['naechste_faelligkeit'] == K.plus_tage(TAG0, 91)
    assert 'Ratschläge mit Richtung' in b['text'] and 'Zwischenstand' in b['text'] and 'ß' not in b['text']
    m = B.meldungen(b, heute)
    assert len(m) == 3 and all(x['id'].startswith('labor:rat:') and x['ziel'] == 'm-labor-bilanz' for x in m)
    assert B.meldungen(b, K.plus_tage(TAG0, 60)) == []   # nach einer Woche keine neue Meldung mehr
    roh = json.dumps(b, ensure_ascii=False)
    assert 'NaN' not in roh and 'Infinity' not in roh


def test_leere_bilanz():
    b = B.auswerten([], {}, 'WELT', TAG0)
    assert b['raete'] == [] and b['summe']['laufend']['n'] == 0 and 'Noch kein Rat' in b['text']
    assert B.festhalten(None, None, None, TAG0) == []


def test_am_tag_des_rats_noch_kein_wert(reihen):
    r = B.festhalten([], vorlage(TAG0, 'AKTIE', 'HEBEL'), POS, TAG0)
    e = B.wert_bis(r[0], reihen, 'WELT', TAG0)
    assert e['wert_chf'] is None and e['start'] is True
    b = B.auswerten(r, reihen, 'WELT', TAG0)
    assert b['summe']['laufend']['n'] == 0 and 'beginnt mit dem nächsten Handelstag' in b['text']
