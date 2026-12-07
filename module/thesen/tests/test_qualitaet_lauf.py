import copy, json

from thesen import lauf, modell, qualitaet, quellen


def test_beispiel_besteht_die_qualitaetspruefung(beispiel):
    q = qualitaet.pruefe(beispiel, '2026-03-02', sigma6=0.3)
    assert q['ok'], q['fehler']


def test_zahl_ohne_beleg(beispiel):
    beispiel['treiber'][0]['text'] = 'Auftragsbestand deckt 2,4 Jahresumsätze'
    q = qualitaet.pruefe(beispiel, '2026-03-02')
    assert not q['ok'] and any('Zahl 2.4 in treiber[0]' in f for f in q['fehler'])


def test_zahlen_lesen():
    assert qualitaet.zahlen_im_text("Umsatz 1'250 Mio., Marge 12,5 %, −3 % im Jahr 2026, KGV 16.5") == [1250.0, 12.5, 3.0, 2026.0, 16.5]


def test_gegenthese_braucht_beleg_und_substanz(beispiel):
    b = copy.deepcopy(beispiel)
    b['gegenthese'] = {'text': 'Könnte auch schiefgehen.', 'staerke_pct': 30}
    f = qualitaet.pruefe(b, '2026-03-02')['fehler']
    assert any('zu dünn' in x for x in f) and any('eigenen Beleg' in x for x in f)


def test_quellen_frische_spanne_konsens_und_anlegerwoerter(beispiel):
    b = copy.deepcopy(beispiel)
    for x in b['belege']:
        x['quelle']['url'] = 'https://example.com/eine'
    assert any('Zu wenige Quellen' in x for x in qualitaet.pruefe(b, '2026-03-02')['fehler'])
    b = copy.deepcopy(beispiel)
    for x in b['belege'][:4]:
        x['datum'] = '2025-06-01'
    assert any('Zu wenig Aktuelles' in x for x in qualitaet.pruefe(b, '2026-03-02')['fehler'])
    assert any('Spanne' in x for x in qualitaet.pruefe(beispiel, '2026-03-02', sigma6=0.45)['fehler'])
    assert any('Kursziele werden nie übernommen' in x for x in qualitaet.pruefe(beispiel, '2026-03-02', konsens_ziel=104.5)['fehler'])
    b = copy.deepcopy(beispiel)
    b['szenarien']['gut']['text'] = 'Über dem Einstand, Stop-Loss nachziehen'
    assert any('Einstand' in x for x in qualitaet.pruefe(b, '2026-03-02')['fehler'])
    b['belege'][0]['datum'] = '2026-03-09'
    assert any('Zukunft' in x for x in qualitaet.pruefe(b, '2026-03-02')['fehler'])


def test_keine_these_besteht():
    t = {'sym': 'OHNE.X', 'name': 'Ohne These AG', 'teil': 'B', 'ergebnis': 'keine_these', 'stand': '2026-03-02',
         'these': 'Fair bewertet beim 20-fachen Gewinn, kein Auslöser in den nächsten sechs Monaten.',
         'belege': [{'id': 'b1', 'aussage': 'KGV 20, Fünfjahresmittel 19', 'quelle': {'titel': 'Portal', 'url': 'https://example.com/x'}, 'datum': '2026-03-01'},
                    {'id': 'b2', 'aussage': 'Ausblick bestätigt', 'quelle': {'titel': 'Firma', 'url': 'https://example.com/y'}, 'datum': '2026-02-20'}],
         'gegenthese': {'text': 'Ein Übernahmeangebot würde das Bild ändern; dafür gibt es bisher keinen Hinweis in den Quellen.'}}
    _, t = modell.einbauen(None, t, '2026-03-02')
    assert qualitaet.pruefe(t, '2026-03-02')['ok']


class FalschesGedaechtnis:
    """Gedächtnis im Speicher statt Supabase."""
    def __init__(self, dateien=None):
        self.dateien, self.geschrieben = dict(dateien or {}), []

    def datei(self, name):
        v = self.dateien.get(name)
        return None if v in ('', None) else copy.deepcopy(v)

    def schreiben(self, dateien, lauf='thesen-pruefer'):
        self.dateien.update(copy.deepcopy(dateien))
        self.geschrieben.append((lauf, sorted(dateien)))


def netz(kurs):
    def hole(url, kopf=None, daten=None, zeit=60):
        if 'finance.yahoo.com' in url:
            return 200, json.dumps({'chart': {'result': [{'timestamp': [1774396800, 1774483200], 'indicators': {'quote': [{'close': [100.0, kurs]}]}}]}})
        if 'polymarket' in url:
            return 200, json.dumps([{'outcomes': '["Yes", "No"]', 'outcomePrices': '["0.27", "0.73"]'}])
        return 404, ''
    return hole


def roh(beispiel, **mehr):
    t = {k: copy.deepcopy(v) for k, v in beispiel.items() if k not in ('fassung', 'verfall', 'schema', 'erwartung_pct', 'horizont_monate')}
    t.update(mehr)
    return t


def test_ganzer_ablauf_einbauen_pruefen_alarm(beispiel):
    g = FalschesGedaechtnis({'thesen_b.json': '',     # leere Datei wie im Bestand
                             'steckbriefe.json': [{'sym': 'BSP.X', 'name': 'Beispiel Antriebe AG', 'im_depot': True}, {'sym': 'KAN.X', 'name': 'Kandidat AG', 'im_depot': False}],
                             'zahlen_termine.json': {'BSP.X': {'naechste': '2026-04-23'}},
                             'data.json': {'kennzahlen': {'BSP.X': {'rev90': 0.06}}, 'depot': {'positionen': [{'sym': 'BSP.X', 'frei_ab': '2026-08-01'}]}}})
    assert [(x['sym'], x['teil'], x['art']) for x in lauf.offen(g, '2026-03-02')] == [('BSP.X', 'A', 'these'), ('KAN.X', 'B', 'these')]
    kandidat = roh(beispiel, sym='KAN.X', name='Kandidat AG', teil='B')
    kandidat['szenarien']['gut']['p'], kandidat['szenarien']['mittel']['p'], kandidat['szenarien']['schlecht']['p'] = 55, 35, 10
    for k in kandidat['kriterien']:
        k['quelle'] = k['quelle'].replace('BSP.X', 'KAN.X')
    schlecht = roh(beispiel, sym='FEHL.X', gegenthese={'text': ''})
    bericht = lauf.einbauen(g, [roh(beispiel), kandidat, schlecht], '2026-03-02')
    assert [(s, ok) for s, ok, _, _ in bericht] == [('BSP.X', True), ('KAN.X', True), ('FEHL.X', False)]
    assert 'FEHL.X' not in g.dateien['thesen.json']['thesen'] and g.dateien['thesen_b.json']['thesen']['KAN.X']['aktuell']['fassung'] == 1
    assert g.dateien['thesen.json']['thesen']['BSP.X']['aktuell']['verfall'] == '2026-04-16'
    assert lauf.offen(g, '2026-03-02') == []

    stand, inbox, neu = lauf.pruefen(g, '2026-03-26', '2026-03-26T20:00:00+00:00', hole=netz(99.0))
    assert stand['titel']['BSP.X']['status'] == 'intakt' and stand['zahlen'] == {'BSP.X': '2026-04-23'}
    v = stand['vergleich']['vergleiche'][0]
    assert v['kandidat']['sym'] == 'KAN.X' and v['urteil'] == 'klar_staerker' and v['haltedauer_offen'] and v['frei_ab'] == '2026-08-01'
    assert [m['status'] for m in neu] == ['vergleich'] and g.geschrieben[-1] == ('thesen-pruefer', ['thesen_inbox.json', 'thesen_stand.json'])

    stand, inbox, neu = lauf.pruefen(g, '2026-03-27', '2026-03-27T20:00:00+00:00', hole=netz(77.0))
    assert stand['titel']['BSP.X']['status'] == 'verletzt' and [m['id'] for m in neu] == ['thesen:BSP.X:verletzt:2026-03-27']
    assert len(inbox['meldungen']) == 2 and inbox['meldungen'][0]['stufe'] == 'wichtig'
    assert any(x['art'] == 'these' and x['sym'] == 'BSP.X' for x in lauf.offen(g, '2026-03-27'))
    _, _, neu = lauf.pruefen(g, '2026-03-28', '2026-03-28T20:00:00+00:00', hole=netz(77.0))
    assert neu == []                                    # nichts doppelt

    # nach den Zahlen: der gemerkte Termin ist vorbei → Check fällig; Check ablegen → geprüft
    g.dateien['zahlen_termine.json'] = {'BSP.X': {'naechste': '2026-07-23'}}
    stand, _, _ = lauf.pruefen(g, '2026-04-24', '2026-04-24T20:00:00+00:00', hole=netz(99.0))
    assert stand['titel']['BSP.X']['check']['status'] == 'offen' and stand['zahlen']['BSP.X'] == '2026-07-23'
    assert lauf.offen(g, '2026-04-24')[0]['art'] == 'thesencheck'
    assert lauf.check_ablegen(g, [{'sym': 'BSP.X', 'zahlen_datum': '2026-04-23', 'datum': '2026-04-25', 'these': 'stuetzt', 'bruch_erfuellt': False}]) == ['A']
    stand, _, _ = lauf.pruefen(g, '2026-04-25', '2026-04-25T20:00:00+00:00', hole=netz(99.0))
    assert stand['titel']['BSP.X']['check']['status'] == 'stuetzt'

    # neue Fassung ohne Begründung wird abgelehnt, mit Begründung eingebaut; die alte bleibt im Zeitstrahl
    neu_f = roh(g.dateien['thesen.json']['thesen']['BSP.X']['aktuell'], stand='2026-04-26', aenderung={})
    for b in neu_f['belege']:
        b['datum'] = '2026-04-24'
    neu_f['kriterien'][2].update(datum='2026-07-23')
    neu_f['kriterien'][4].update(geprueft='2026-04-26')
    neu_f['ereignisse'][0]['datum'] = '2026-07-23'
    assert lauf.einbauen(g, [copy.deepcopy(neu_f)], '2026-04-26')[0][1] is False
    neu_f['aenderung'] = {'was': ['Zahlen zum ersten Quartal eingearbeitet'], 'warum': 'Auftragseingang über Umsatz, These bestätigt'}
    assert lauf.einbauen(g, [neu_f], '2026-04-26')[0][1] is True
    e = g.dateien['thesen.json']['thesen']['BSP.X']
    assert e['aktuell']['fassung'] == 2 and e['fassungen'][0]['fassung'] == 1 and e['fassungen'][0]['status_am_ende'] == 'beobachten'   # war seit dem 16.04. verfallen
    assert g.dateien['thesen.json']['checks']['BSP.X'][0]['these'] == 'stuetzt'


def test_gedaechtnis_und_quellen():
    ruf = []
    def hole(url, kopf=None, daten=None, zeit=60):
        ruf.append((url, kopf, daten))
        if 'name=fehlt.json' in url:
            return 404, ''
        if url.endswith('/schreiben'):
            return 200, '{"ok": true}'
        return 200, json.dumps({'name': 'x', 'inhalt': '' if 'leer' in url else {'a': 1}})
    g = quellen.Gedaechtnis('k' * 30, 'https://beispiel.invalid/trendwerk', hole)
    assert g.datei('fehlt.json') is None and g.datei('leer.json') is None and g.datei('da.json') == {'a': 1}
    g.schreiben({'thesen_stand.json': {'stand': '2026-03-27'}})
    koerper = json.loads(ruf[-1][2])
    assert koerper['dateien'][0]['name'] == 'thesen_stand.json' and koerper['dateien'][0]['lauf'] == 'thesen-pruefer' and koerper['dateien'][0]['stand'] == '2026-03-27'
    assert ruf[-1][1]['x-cockpit-key'] == 'k' * 30 and 'k' * 30 not in ruf[-1][2].decode()
    assert quellen.maerkte_aus_verlauf('datum,slug,ja\n2026-03-01,a,0.2\n2026-03-05,a,0.3\n2026-03-02,b,0.5\n') == {'a': 0.3, 'b': 0.5}
    assert quellen.polymarket_ja('x', hole=netz(1)) == 0.27
    assert quellen.yahoo_kurse('BSP.X', hole=netz(98.5))[-1][1] == 98.5


def test_befehl_ohne_schluessel(monkeypatch, capsys, tmp_path, beispiel):
    monkeypatch.delenv('TRENDWERK_KEY', raising=False), monkeypatch.delenv('TW_KEY', raising=False)
    assert lauf.main(['pruefen']) == 3 and 'kein Schlüssel' in capsys.readouterr().out
    p = tmp_path / 't.json'
    p.write_text(json.dumps(beispiel, ensure_ascii=False), encoding='utf-8')
    assert lauf.main(['qualitaet', str(p), '0.3']) == 0
    beispiel['gegenthese']['text'] = ''
    p.write_text(json.dumps([beispiel], ensure_ascii=False), encoding='utf-8')
    assert lauf.main(['qualitaet', str(p)]) == 1
