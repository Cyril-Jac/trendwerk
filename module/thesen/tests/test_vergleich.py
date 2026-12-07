import copy

from module.thesen import modell, vergleich


def kandidat(beispiel, p_gut=45, p_mittel=40, p_schlecht=15, sym='KAN.X'):
    k = copy.deepcopy(beispiel)
    k.update(sym=sym, name='Kandidat AG', teil='B')
    k['szenarien']['gut']['p'], k['szenarien']['mittel']['p'], k['szenarien']['schlecht']['p'] = p_gut, p_mittel, p_schlecht
    k['erwartung_pct'] = modell.erwartung_pct(k)
    return k


def test_klar_staerker_und_haltedauer(beispiel):
    k = kandidat(beispiel)                                   # Erwartung 10.0 %, Stärke 6.5
    schwach = copy.deepcopy(beispiel)
    schwach['szenarien']['gut']['p'], schwach['szenarien']['schlecht']['p'] = 20, 35
    schwach['erwartung_pct'] = modell.erwartung_pct(schwach)   # −0.7 %
    v = vergleich.vergleiche(k, 'intakt', schwach, 'intakt', '2026-03-27', frei_ab='2026-06-01')
    assert v['urteil'] == 'klar_staerker' and v['vorsprung'] == 7.0
    assert v['haltedauer_offen'] and any('Mindesthaltedauer' in g for g in v['gruende'])
    m = vergleich.meldung(v, '2026-03-27T20:00:00+00:00')
    assert m['stufe'] == 'info' and m['regel'] == 'vergleich' and 'Haltedauer' in m['text']
    v = vergleich.vergleiche(k, 'intakt', schwach, 'intakt', '2026-07-01', frei_ab='2026-06-01')
    assert not v['haltedauer_offen']


def test_kandidat_ohne_these_oder_zu_riskant_ist_nie_staerker(beispiel):
    ohne = {'sym': 'OHNE.X', 'name': 'Ohne', 'teil': 'B', 'ergebnis': 'keine_these', 'these': 'fair bewertet'}
    assert vergleich.vergleiche(ohne, 'keine_these', beispiel, 'verletzt', '2026-03-27')['urteil'] == 'schwaecher'
    k = kandidat(beispiel)
    k['szenarien']['schlecht']['wert'] = 60                   # −40 %
    v = vergleich.vergleiche(k, 'intakt', beispiel, 'beobachten', '2026-03-27')
    assert v['urteil'] == 'schwaecher' and any('Schlechtes Szenario' in g for g in v['gruende'])
    v = vergleich.vergleiche(kandidat(beispiel), 'beobachten', beispiel, 'intakt', '2026-03-27')
    assert v['urteil'] == 'schwaecher'


def test_schwaechste_depot_these_und_reihenfolge(beispiel):
    stark = copy.deepcopy(beispiel)
    stark.update(sym='STK.X', name='Stark AG')
    ohne = {'sym': 'OHNE.X', 'name': 'Ohne', 'teil': 'A', 'ergebnis': 'keine_these', 'these': 'fair bewertet'}
    a = {'thesen': {'STK.X': {'aktuell': stark}, 'BSP.X': {'aktuell': beispiel}, 'OHNE.X': {'aktuell': ohne}}}
    b = {'thesen': {'KAN.X': {'aktuell': kandidat(beispiel)}, 'KA2.X': {'aktuell': kandidat(beispiel, 30, 45, 25, 'KA2.X')}}}
    stand = {'titel': {'STK.X': {'status': 'intakt'}, 'BSP.X': {'status': 'beobachten'}, 'OHNE.X': {'status': 'keine_these'}, 'KAN.X': {'status': 'intakt'}}}
    out = vergleich.alle_vergleiche(a, b, stand, '2026-03-27', {'OHNE.X': '2026-09-01'})
    assert [r['sym'] for r in out['rangliste_depot']] == ['OHNE.X', 'BSP.X', 'STK.X']     # 0.0, 0.7, 2.7
    assert out['schwaechste']['sym'] == 'OHNE.X'
    assert [v['kandidat']['sym'] for v in out['vergleiche']] == ['KAN.X', 'KA2.X']
    assert out['vergleiche'][0]['urteil'] == 'klar_staerker' and out['vergleiche'][0]['haltedauer_offen']
    stand['titel']['STK.X']['status'] = 'verletzt'
    assert vergleich.alle_vergleiche(a, b, stand, '2026-03-27')['schwaechste']['sym'] == 'STK.X'


def test_leeres_depot():
    assert vergleich.alle_vergleiche(None, None, None, '2026-03-27') == {'stand': '2026-03-27', 'schwaechste': None, 'rangliste_depot': [], 'vergleiche': []}
