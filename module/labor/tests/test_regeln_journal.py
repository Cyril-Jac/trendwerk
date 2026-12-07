# -*- coding: utf-8 -*-
import pytest

from module.labor import coach as C, demo, journal as J, regeln as R

HEUTE = '2026-12-20'
WERTE = {'min_position_chf': 1000}


def pos(sym, treiber='Trend A', wert=2000, cfd=False, seit='2026-06-01', name=None):
    return {'sym': sym, 'name': name or 'Firma ' + sym, 'cfd': cfd, 'seit': seit, 'treiber': treiber, 'wert_chf': wert}


def status(e):
    return {p['id']: p['status'] for p in e['pruefungen']}


def test_alles_in_ordnung():
    e = R.pruefen([pos('A'), pos('B'), pos('C', 'Trend B')], [], HEUTE, WERTE)
    assert e['ampel'] == 'ok' and e['meldungen'] == [] and set(status(e).values()) == {'ok'}
    assert [p['id'] for p in e['pruefungen']] == ['haltedauer', 'trend', 'cfd', 'hebel', 'groesse']


def test_haltedauer():
    vk = [{'name': 'Firma X', 'von': '2026-09-01', 'datum': '2026-12-10', 'tage': 100},      # neu, nach dem Stichtag: Verstoss
          {'name': 'Firma Y', 'von': '2025-01-01', 'datum': '2025-03-01', 'tage': 59},       # vor dem Stichtag: nur Bestand
          {'name': 'Firma Z', 'von': '2025-01-01', 'datum': '2026-12-05', 'tage': 703}]      # lange gehalten: in Ordnung
    e = R.pruefen([], vk, HEUTE, WERTE)
    h = e['pruefungen'][0]
    assert h['status'] == 'verstoss' and len(h['faelle']) == 1 and len(h['bestand']) == 1
    m = e['meldungen'][0]
    assert m['id'] == 'labor:haltedauer:Firma_X:2026-12-10' and m['stufe'] == 'krit' and m['modul'] == 'labor' and m['zeit'] == HEUTE
    spaeter = R.pruefen([], vk, '2027-03-01', WERTE)['pruefungen'][0]
    assert spaeter['status'] == 'warn'                                                       # nicht mehr frisch: keine neue Meldung


def test_trend_cfd_hebel_groesse():
    p = [pos('A'), pos('B'), pos('C'),                                   # drei im selben Trend
         pos('D', 'Trend B', cfd=True, seit='2025-09-17'),               # alter CFD: Bestand
         pos('E', 'Trend C', cfd=True, seit='2026-12-10'),               # neuer CFD
         pos('F', 'Trend D', name='Amundi Leveraged Tech Daily 2x'),     # Hebel im Aktientopf
         pos('G', 'Trend E', wert=400, seit='2026-12-12'),               # neu und zu klein
         pos('H', '', wert=None),
         pos('KERN', 'Kern', name='Leveraged Kern ETF')]
    e = R.pruefen(p, [], HEUTE, WERTE, kern=['KERN'])
    s = status(e)
    assert s == {'haltedauer': 'ok', 'trend': 'verstoss', 'cfd': 'verstoss', 'hebel': 'verstoss', 'groesse': 'verstoss'}
    nach = {x['id']: x for x in e['pruefungen']}
    assert len(nach['cfd']['faelle']) == 1 and len(nach['cfd']['bestand']) == 1
    assert [f['name'] for f in nach['hebel']['faelle']] == ['Amundi Leveraged Tech Daily 2x']        # der Kern zählt nicht
    assert {f['stufe'] for f in nach['trend']['faelle']} == {'verstoss', 'warn'}                       # zu viele Trends und «ohne Trend» nur gelb
    assert e['ampel'] == 'verstoss' and len(e['meldungen']) == 4
    import re
    assert all(re.match(r'^[a-z0-9-]{2,24}:[A-Za-z0-9_.:^=\-]{1,120}$', m['id']) for m in e['meldungen'])      # Format der Inbox des Kerns


def test_einstellungen_ueberschreiben():
    e = R.pruefen([pos('A', wert=1500)], [], HEUTE, werte={'min_position_chf': '2000', 'regeln_seit': '2026-01-01', 'unbekannt': 5, 'max_trends': None})
    assert status(e)['groesse'] == 'verstoss' and e['regeln_seit'] == '2026-01-01'
    assert R.einstellungen({'min_halte_tage': 'x'})['min_halte_tage'] == 182


def test_bestand_zu_klein_ist_gelb():
    assert status(R.pruefen([pos('A', wert=500, seit='2025-01-01')], [], HEUTE, WERTE))['groesse'] == 'warn'
    ohne = R.pruefen([pos('A', wert=500)], [], HEUTE)
    assert status(ohne)['groesse'] == 'warn' and 'nicht gesetzt' in ohne['pruefungen'][4]['faelle'][0]['text']


def test_verkaeufe_aus_coach():
    tage = demo.handelstage(300, ende='2026-12-04')
    t = lambda i, r, m, k, n='Firma A': {'datum': tage[i], 'saxo': 'A', 'richtung': r, 'menge': m, 'kurs': k, 'betrag_chf': 1, 'name': n}
    v = R.verkaeufe_aus(C.positionen([t(0, 'K', 10, 100), t(50, 'V', 4, 110), t(250, 'V', 6, 120)], HEUTE))
    assert [x['tage'] for x in v] == [C.K.tage_zwischen(tage[0], tage[50]), C.K.tage_zwischen(tage[0], tage[250])]


def test_alarme_mischen():
    neu = [{'id': 'labor:cfd:E', 'zeit': HEUTE, 'stufe': 'krit'}, {'id': 'labor:trend:A', 'zeit': HEUTE, 'stufe': 'krit'}]
    alt = [{'id': 'labor:cfd:E', 'zeit': '2026-12-11', 'stufe': 'krit'}, {'id': 'labor:hebel:Z', 'zeit': '2026-12-01', 'stufe': 'krit'},
           {'id': 'labor:journal:j-1', 'zeit': '2026-12-15', 'stufe': 'info'}, {'id': 'labor:journal:j-0', 'zeit': '2026-09-01', 'stufe': 'info'}, 'kaputt']
    m = R.alarme_mischen(neu, alt, HEUTE)
    assert [(a['id'], a['zeit']) for a in m] == [('labor:trend:A', HEUTE), ('labor:journal:j-1', '2026-12-15'), ('labor:cfd:E', '2026-12-11')]
    assert R.alarme_mischen([], None, HEUTE) == []


# ---------------------------------------------------------------- Journal
TAGE = demo.handelstage(400, ende='2026-12-18')
REIHEN = {'WELT': {'d': TAGE, 'c': [100 * 1.0004 ** i for i in range(400)]}, 'AUF': {'d': TAGE, 'c': [50 * 1.001 ** i for i in range(400)]}}


def eintrag(id_, datum, **k):
    return {'typ': 'journal', 'id': id_, 'datum': datum, 'sym': 'AUF', 'name': 'Firma Auf', 'aktion': 'gekauft', 'text': 'Begründung', **k}


def test_journal_faellig_wird_abgeglichen_und_geschrieben():
    liste, doks = J.abgleichen([eintrag('j-1', TAGE[10], erwartung_pct=12, horizont_tage=120)], REIHEN, 'WELT', HEUTE)
    z = liste['eintraege'][0]
    assert z['status'] == 'abgeglichen' and z['abgleich']['urteil'] == 'eingetroffen'
    assert z['abgleich']['rendite_pct'] == pytest.approx((1.001 ** 82 - 1) * 100, abs=0.6)
    assert doks == [{'sammlung': 'ich', 'id': 'j-1', 'daten': {'abgleich': z['abgleich']}}]
    assert liste['bilanz']['abgeglichen'] == 1 and liste['bilanz']['eingetroffen'] == 1


def test_journal_offen_zeigt_zwischenstand_und_schreibt_nichts():
    liste, doks = J.abgleichen([eintrag('j-2', TAGE[380], erwartung_pct=10)], REIHEN, 'WELT', HEUTE)
    z = liste['eintraege'][0]
    assert doks == [] and z['status'] == 'offen' and z['zwischenstand']['rendite_pct'] > 0
    assert liste['bilanz']['naechster_abgleich'] == z['faellig']


def test_journal_schon_abgeglichen_bleibt_und_fremdes_faellt_weg():
    alt = {'urteil': 'nicht eingetroffen', 'rendite_pct': -4.0, 'erwartung_pct': 10.0}
    liste, doks = J.abgleichen([eintrag('j-3', TAGE[5], abgleich=alt), {'typ': 'sitzung', 'id': 'd-1', 'datum': TAGE[5]},
                                eintrag('j-4', TAGE[5], sym='FEHLT'), eintrag('j-5', TAGE[5], erw=6.0)], REIHEN, 'WELT', HEUTE)
    nach = {z['id']: z for z in liste['eintraege']}
    assert set(nach) == {'j-3', 'j-4', 'j-5'} and nach['j-3']['abgleich'] == alt and nach['j-4']['status'] == 'ohne Kurs'
    assert nach['j-5']['erwartung_quelle'] == 'signal' and [d['id'] for d in doks] == ['j-5']


@pytest.mark.parametrize('erw,kam,art', [(10, 12, 'eingetroffen'), (10, 40, 'Richtung stimmte'), (10, -3, 'nicht eingetroffen'),
                                         (-8, -6, 'eingetroffen'), (None, 5, 'ohne Erwartung'), (2, 6.5, 'eingetroffen')])
def test_urteil(erw, kam, art):
    assert J.urteil(erw, kam, 1.0)[0] == art


def test_journal_bilanz_text():
    ein = [eintrag(f'j-{i}', TAGE[10 + i], erwartung_pct=40, horizont_tage=100) for i in range(5)]
    b = J.abgleichen(ein, REIHEN, 'WELT', HEUTE)[0]['bilanz']
    assert b['abgeglichen'] == 5 and b['abweichung_mittel'] < 0 and 'zu hoch' in b['text']
