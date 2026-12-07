import copy

from module.thesen import modell, pruefer

H = '2026-03-27'   # ein Freitag, vor Verfall (16.04.) und vor den Zahlen (23.04.)


def daten(kurse, **mehr):
    d = {'kurse': {'BSP.X': kurse}, 'maerkte': {'beispiel-zoll-auf-antriebe-2026': 0.27}, 'kennzahlen': {'BSP.X': {'rev90': 0.06}}}
    d.update(mehr)
    return d


def status(r, kid):
    return next(k['status'] for k in r['kriterien'] if k['id'] == kid)


def test_intakt(beispiel, kurse):
    r = pruefer.pruefe_these(beispiel, daten(kurse), H)
    assert r['status'] == 'intakt' and r['gruende'] == []
    assert status(r, 'kurs') == 'intakt' and status(r, 'zahlen') == 'intakt'
    assert r['staerke'] == 2.7


def test_kurs_nah_heisst_beobachten(beispiel, kurse):
    kurse[-1][1] = 80.0                                   # 2.6 % über der Schwelle 78
    r = pruefer.pruefe_these(beispiel, daten(kurse), H)
    assert r['status'] == 'beobachten' and status(r, 'kurs') == 'beobachten'


def test_kurs_unter_schwelle_verletzt(beispiel, kurse):
    kurse[-1][1] = 77.5
    r = pruefer.pruefe_these(beispiel, daten(kurse), H)
    assert r['status'] == 'verletzt' and r['staerke'] == -100.0
    assert 'Bruchkriterium getroffen' in r['gruende'][0]


def test_kennzahl_und_markt(beispiel, kurse):
    r = pruefer.pruefe_these(beispiel, daten(kurse, kennzahlen={'BSP.X': {'rev90': -0.05}}), H)
    assert status(r, 'revision') == 'verletzt' and r['status'] == 'verletzt'
    r = pruefer.pruefe_these(beispiel, daten(kurse, maerkte={'beispiel-zoll-auf-antriebe-2026': 0.57}), H)
    assert status(r, 'zoll') == 'beobachten'              # 3 Punkte unter 60 %
    assert any('Prognosemarkt' in g for g in r['gruende'])   # und 32 Punkte seit der Verknüpfung
    assert r['markt_delta'] == -4.8 and r['erwartung_mit_markt'] == -0.7
    r = pruefer.pruefe_these(beispiel, daten(kurse, maerkte={'beispiel-zoll-auf-antriebe-2026': 0.61}), H)
    assert status(r, 'zoll') == 'verletzt'


def test_fehlende_daten_sind_kein_bruch(beispiel):
    r = pruefer.pruefe_these(beispiel, {}, H)
    assert status(r, 'kurs') == 'ohne_daten' and status(r, 'zoll') == 'ohne_daten' and r['status'] == 'intakt'


def test_wochen_in_folge(beispiel, kurse):
    k = beispiel['kriterien'][0]
    k.update(vergleich='<', schwelle=95, wochen=3)
    for z in kurse[-7:]:                                   # letzte anderthalb Wochen unter 95
        z[1] = 94.0
    r = pruefer.pruefe_kriterium(k, 'BSP.X', daten(kurse), H)
    assert r['status'] == 'beobachten' and '2 von 3' in r['grund']
    for z in kurse[-15:]:
        z[1] = 94.0
    assert pruefer.pruefe_kriterium(k, 'BSP.X', daten(kurse), H)['status'] == 'verletzt'


def test_zahlen_check_offen_dann_geprueft(beispiel, kurse):
    heute = '2026-04-24'                                   # einen Tag nach den Zahlen
    r = pruefer.pruefe_these(beispiel, daten(kurse), heute)
    assert r['status'] == 'beobachten' and r['check'] == {'zahlen_datum': '2026-04-23', 'status': 'offen', 'bruch_erfuellt': False}
    arten = {a['art'] for a in pruefer.auftraege(beispiel, r)}
    assert arten == {'thesencheck', 'kriteriumcheck', 'these'}      # die Fassung ist seit dem 16.04. auch verfallen
    check = {'BSP.X': [{'zahlen_datum': '2026-04-23', 'datum': '2026-04-25', 'these': 'gefaehrdet', 'bruch_erfuellt': True}]}
    r = pruefer.pruefe_these(beispiel, daten(kurse, checks=check), '2026-04-25')
    assert r['status'] == 'verletzt' and any('Thesen-Check' in g for g in r['gruende'])
    check['BSP.X'][0].update(these='stuetzt', bruch_erfuellt=False)
    b = copy.deepcopy(beispiel)
    b['verfall'] = '2026-04-30'
    b['kriterien'][2].update(erfuellt=False, geprueft='2026-04-25', beleg='Auftragseingang 1,2-mal Umsatz')
    b['kriterien'][4]['geprueft'] = '2026-04-25'           # manuelles Kriterium frisch geprüft, sonst «beobachten»
    r = pruefer.pruefe_these(b, daten(kurse, checks=check), '2026-04-25')
    assert r['status'] == 'intakt' and r['check']['status'] == 'stuetzt'


def test_verfall(beispiel, kurse):
    b = copy.deepcopy(beispiel)
    b['ereignisse'], b['kriterien'] = [], [k for k in b['kriterien'] if k['id'] != 'zahlen']
    r = pruefer.pruefe_these(b, daten(kurse), '2026-05-02')
    assert r['verfallen'] and r['status'] == 'beobachten'
    assert any(a['art'] == 'these' for a in pruefer.auftraege(b, r))


def test_erfuellt(beispiel, kurse):
    beispiel['kriterien'][4].update(erfuellt=True, geprueft=H, beleg='Werk läuft, Vielfaches 18')
    r = pruefer.pruefe_these(beispiel, daten(kurse), H)
    assert r['status'] == 'erfuellt'


def test_keine_these(kurse):
    t = {'sym': 'OHNE.X', 'name': 'Ohne', 'teil': 'A', 'ergebnis': 'keine_these', 'stand': '2026-03-02', 'verfall': '2026-04-16', 'fassung': 1, 'these': 'x'}
    r = pruefer.pruefe_these(t, {}, H)
    assert r['status'] == 'keine_these' and r['staerke'] == 0.0


def test_lauf_alarm_nur_bei_wechsel_und_ohne_doppel(beispiel, kurse):
    bestand = {'thesen': {'BSP.X': {'aktuell': beispiel, 'fassungen': []}}}
    stand1, m1, _ = pruefer.lauf(bestand, None, daten(kurse), H, None, '2026-03-27T20:00:00+00:00')
    assert m1 == [] and stand1['zaehler']['intakt'] == 1          # erste Prüfung, intakt: keine Meldung
    kurse.append(['2026-03-30', 77.0])
    stand2, m2, auf = pruefer.lauf(bestand, None, daten(kurse), '2026-03-30', stand1, '2026-03-30T20:00:00+00:00')
    assert len(m2) == 1 and m2[0]['stufe'] == 'krit' and m2[0]['id'] == 'thesen:verletzt:BSP.X:2026-03-30'
    assert m2[0]['ziel'] == '#thesen/BSP.X' and any(a['art'] == 'these' for a in auf)
    inbox, neu = pruefer.inbox_fortschreiben(None, m2, '2026-03-30T20:00:00+00:00')
    assert len(neu) == 1
    stand3, m3, _ = pruefer.lauf(bestand, None, daten(kurse), '2026-03-31', stand2, '2026-03-31T20:00:00+00:00')
    assert m3 == [] and stand3['titel']['BSP.X']['seit'] == '2026-03-30'     # gleicher Zustand: «seit» bleibt, keine neue Meldung
    inbox, neu = pruefer.inbox_fortschreiben(inbox, m2, '2026-03-31T20:00:00+00:00')
    assert neu == [] and len(inbox['alarme']) == 1


def test_teil_b_meldet_nicht(beispiel, kurse):
    beispiel['teil'] = 'B'
    kurse[-1][1] = 70.0
    _, m, _ = pruefer.lauf(None, {'thesen': {'BSP.X': {'aktuell': beispiel}}}, daten(kurse), H, {'titel': {'BSP.X': {'status': 'intakt'}}})
    assert m == []


def test_alarm_hat_das_format_der_kern_inbox(beispiel, kurse):
    import re
    kurse[-1][1] = 70.0
    r = pruefer.pruefe_these(beispiel, daten(kurse), H, {'status': 'intakt'})
    a = pruefer.alarm(beispiel, r, {'status': 'intakt'}, '2026-03-27T20:00:00+00:00')
    assert re.match(r'^[a-z0-9-]{2,24}:[A-Za-z0-9_.:^=\-]{1,120}$', a['id']) and a['stufe'] in ('krit', 'warn', 'info')
    assert set(a) == {'id', 'zeit', 'modul', 'regel', 'stufe', 'titel', 'text', 'sym', 'ziel'} and a['modul'] == 'thesen'
