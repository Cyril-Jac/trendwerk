# -*- coding: utf-8 -*-
"""Erzeugt app_beispiel.json: erfundene Daten für die Tests und die Vorschau der Oberfläche (zwei Fassungen, Depot und Radar, ein Prüflauf).
Aufruf aus dem Stamm des Repos: python3 module/thesen/beispiele/erzeugen.py"""
import copy, json, sys
from pathlib import Path

ORT = Path(__file__).resolve().parent
sys.path.insert(0, str(ORT.parents[2]))
sys.path.insert(0, str(ORT.parent / 'tests'))
from module.thesen import lauf                                    # noqa: E402
from test_qualitaet_lauf import FalschesGedaechtnis, netz, roh   # noqa: E402


def netz2(url, kopf=None, daten=None, zeit=60):
    if 'finance.yahoo.com' in url:
        k = 80.5 if 'BSP.X' in url else 104.0
        return 200, json.dumps({'chart': {'result': [{'timestamp': [1774396800, 1774483200], 'indicators': {'quote': [{'close': [100.0, k]}]}}]}})
    if 'polymarket' in url:
        return 200, json.dumps([{'outcomes': '["Yes", "No"]', 'outcomePrices': '["0.41", "0.59"]'}])
    return 404, ''


def main():
    b = json.loads((ORT / 'these_beispiel.json').read_text(encoding='utf-8'))
    b.pop('_hinweis')
    g = FalschesGedaechtnis({'steckbriefe.json': [], 'zahlen_termine.json': {'BSP.X': {'naechste': '2026-04-23'}},
                             'data.json': {'kennzahlen': {'BSP.X': {'rev90': 0.06}, 'KAN.X': {'rev90': 0.09}, 'MUS.X': {'rev90': -0.01}},
                                           'depot': {'positionen': [{'sym': 'OHNE.X', 'frei_ab': '2026-08-01'}]}}})
    kan = copy.deepcopy(b)
    kan.update(sym='KAN.X', name='Kandidat Sensorik AG', teil='B', maerkte=[])
    kan['szenarien']['gut']['p'], kan['szenarien']['mittel']['p'], kan['szenarien']['schlecht']['p'] = 55, 35, 10
    kan['kriterien'] = [k for k in kan['kriterien'] if k['id'] != 'zoll']
    mus = copy.deepcopy(b)
    mus.update(sym='MUS.X', name='Muster Logistik AG', maerkte=[])
    mus['kriterien'] = [k for k in mus['kriterien'] if k['id'] != 'zoll']
    mus['kriterien'][1]['schwelle'] = -0.011                      # Revisionen −1,0 %: nah an der Schwelle
    for t in (kan, mus):
        for k in t['kriterien']:
            k['quelle'] = k['quelle'].replace('BSP.X', t['sym'])
    ohne = {'sym': 'OHNE.X', 'name': 'Ohne These Holding', 'teil': 'A', 'ergebnis': 'keine_these', 'stand': '2026-03-02',
            'these': 'Fair bewertet beim 20-fachen Gewinn, kein Auslöser in den nächsten sechs Monaten.',
            'belege': [{'id': 'b1', 'aussage': 'KGV 20, Fünfjahresmittel 19', 'quelle': {'titel': 'Beispiel-Finanzportal', 'url': 'https://example.com/portal/ohne'}, 'datum': '2026-03-01'},
                       {'id': 'b2', 'aussage': 'Ausblick für 2026 unverändert bestätigt', 'quelle': {'titel': 'Ohne These Holding: Medienmitteilung', 'url': 'https://example.com/ohne/ausblick'}, 'datum': '2026-02-20'}],
            'gegenthese': {'text': 'Ein Verkauf der Sparte Messtechnik würde stille Reserven heben; dafür gibt es bisher keinen Hinweis in den Quellen.'}}
    r = lauf.einbauen(g, [b, kan, mus, ohne], '2026-03-02')
    assert all(x[1] for x in r), r
    lauf.pruefen(g, '2026-03-20', '2026-03-20T20:37:00+00:00', hole=netz(99.0))
    neu = roh(g.dateien['thesen.json']['thesen']['BSP.X']['aktuell'], stand='2026-03-24')
    neu['szenarien']['gut']['p'], neu['szenarien']['mittel']['p'] = 35, 40
    neu['aenderung'] = {'was': ['Betriebsstart des Werks auf Mai vorgezogen'],
                        'warum': 'Medienmitteilung vom 23.03.2026: Werk startet einen Monat früher, das gute Szenario wird wahrscheinlicher'}
    r = lauf.einbauen(g, [neu], '2026-03-24')
    assert r[0][1], r
    lauf.pruefen(g, '2026-03-27', '2026-03-27T20:37:00+00:00', hole=netz2)
    out = {'_hinweis': 'Erfundene Daten für Tests und Vorschau der Oberfläche, erzeugt mit erzeugen.py. Firmen, Zahlen und Quellen gibt es nicht.'}
    out.update({n: g.dateien[n] for n in ('thesen.json', 'thesen_b.json', 'thesen_stand.json', 'thesen_inbox.json')})
    (ORT / 'app_beispiel.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    st = out['thesen_stand.json']
    print({s: t['status'] for s, t in st['titel'].items()}, [a['id'] for a in out['thesen_inbox.json']['alarme']], [v['urteil'] for v in st['vergleich']['vergleiche']])


if __name__ == '__main__':
    main()
