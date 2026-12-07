import copy

from module.thesen import modell


def test_beispiel_ist_gueltig(beispiel):
    assert modell.fehler(beispiel) == []
    assert beispiel['fassung'] == 1 and beispiel['horizont_monate'] == 6


def test_erwartung_aus_szenarien(beispiel):
    # 0.30*26 % + 0.45*4 % + 0.25*(-22 %) = 4.1 %
    assert modell.erwartung_pct(beispiel) == 4.1
    assert beispiel['erwartung_pct'] == 4.1


def test_verfall_vor_zahlen_und_spaetestens_45_tage():
    assert modell.verfall_datum('2026-03-02') == '2026-04-16'
    assert modell.verfall_datum('2026-03-02', '2026-03-20') == '2026-03-27'
    assert modell.verfall_datum('2026-03-02', '2026-06-30') == '2026-04-16'
    assert modell.verfall_datum('2026-03-02', '2026-02-01') == '2026-04-16'   # vergangene Zahlen zählen nicht


def test_gegenthese_ist_pflicht(beispiel):
    beispiel['gegenthese'] = {'text': ''}
    assert any('gegenthese' in f for f in modell.fehler(beispiel))


def test_szenarien_summe_und_herleitung(beispiel):
    b = copy.deepcopy(beispiel)
    b['szenarien']['gut']['p'] = 40
    assert any('ergeben 110' in f for f in modell.fehler(b))
    b = copy.deepcopy(beispiel)
    b['szenarien']['gut']['wert'] = 150           # passt nicht zu 7.0 × 18
    assert any('passt nicht zur Herleitung' in f for f in modell.fehler(b))
    b = copy.deepcopy(beispiel)
    del b['szenarien']['mittel']['herleitung']
    assert any('herleitung fehlt' in f for f in modell.fehler(b))


def test_keine_marken_und_kein_kaufgrund(beispiel):
    for feld in ('kaufgrund', 'einstand', 'kursziel', 'stopp', 'kaufzone'):
        b = copy.deepcopy(beispiel)
        b[feld] = 1
        assert any('gehört nicht in eine These' in f for f in modell.fehler(b)), feld
    b = copy.deepcopy(beispiel)
    b['szenarien']['gut']['zielkurs'] = 130
    assert any('zielkurs' in f for f in modell.fehler(b))


def test_bruchkriterien_muessen_maschinell_pruefbar_sein(beispiel):
    b = copy.deepcopy(beispiel)
    b['kriterien'] = [k for k in b['kriterien'] if k['typ'] in ('frist', 'manuell')]
    b['kriterien'][1]['rolle'] = 'bruch'
    assert any('ohne Recherche prüfen' in f for f in modell.fehler(b))
    b = copy.deepcopy(beispiel)
    del b['kriterien'][0]['schwelle']
    b['kriterien'][1]['quelle'] = ''
    f = modell.fehler(b)
    assert any('schwelle fehlt' in x for x in f) and any('quelle fehlt' in x for x in f)


def test_keine_these_ist_gueltig():
    t = {'sym': 'OHNE.X', 'name': 'Ohne These AG', 'teil': 'B', 'ergebnis': 'keine_these', 'stand': '2026-03-02',
         'these': 'Fair bewertet beim 20-fachen Gewinn, kein Auslöser in den nächsten sechs Monaten.',
         'belege': [{'id': 'b1', 'aussage': 'KGV 20, Fünfjahresmittel 19', 'quelle': {'titel': 'Portal', 'url': 'https://example.com/x'}, 'datum': '2026-03-01'}],
         'gegenthese': {'text': 'Ein Übernahmeangebot würde das Bild ändern; dafür gibt es keinen Hinweis.'}}
    _, t = modell.einbauen(None, t, '2026-03-02')
    assert modell.fehler(t) == []
    assert modell.staerke(t) == 0.0
    t['szenarien'] = {'gut': {}}
    assert any('ohne These keine Szenarien' in f for f in modell.fehler(t))


def test_fassungen_und_aenderungen(beispiel):
    bestand, _ = modell.einbauen(None, {k: v for k, v in beispiel.items() if k not in ('fassung', 'verfall', 'aenderung')}, '2026-03-02')
    neu = copy.deepcopy(bestand['thesen']['BSP.X']['aktuell'])
    for feld in ('fassung', 'verfall', 'stand'):
        neu.pop(feld)
    neu['szenarien']['gut']['p'], neu['szenarien']['mittel']['p'] = 40, 35
    neu['kriterien'][0]['schwelle'] = 80
    neu['kriterien'] = [k for k in neu['kriterien'] if k['id'] != 'zoll']
    neu['aenderung'] = {'was': ['Werk gestartet'], 'warum': 'Betriebsstart bestätigt, gutes Szenario wahrscheinlicher'}
    bestand, t2 = modell.einbauen(bestand, neu, '2026-04-25', status_alt='intakt')
    assert t2['fassung'] == 2 and t2['aenderung']['gegen_fassung'] == 1
    was = ' | '.join(t2['aenderung']['was'])
    assert 'Werk gestartet' in was and 'Szenario gut: Wahrscheinlichkeit 30 % → 40 %' in was
    assert 'Kriterium angepasst: kurs' in was and 'Kriterium gestrichen: zoll' in was and 'Erwartung +4.1 % → +6.3 %' in was
    alt = bestand['thesen']['BSP.X']['fassungen']
    assert len(alt) == 1 and alt[0]['fassung'] == 1 and alt[0]['abgeloest'] == '2026-04-25' and alt[0]['status_am_ende'] == 'intakt'
    assert modell.fehler(t2) == []
    t2['aenderung']['warum'] = ''
    assert any('aenderung fehlt' in f for f in modell.fehler(t2))


def test_staerke(beispiel):
    assert modell.staerke(beispiel) == 2.7            # 4.1 × 0.65
    assert modell.staerke(beispiel, 'beobachten') == 0.7
    assert modell.staerke(beispiel, 'verletzt') == -100.0


def test_leerer_bestand_aus_leerer_datei():
    assert modell.bestand_lesen('', 'B')['thesen'] == {}
    assert modell.bestand_lesen(None)['teil'] == 'A'
