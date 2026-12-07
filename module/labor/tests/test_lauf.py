# -*- coding: utf-8 -*-
import json

import pytest

from module.labor import demo, lauf, speicher


@pytest.fixture(scope='module')
def ein():
    return demo.alles(saat=11, n=900)


def test_rechnen_alle_schritte(ein):
    labor, doks = lauf.rechnen(ein, laeufe=30)
    assert [s['ok'] for s in labor['betrieb']] == [True] * 8
    assert {'backtest', 'wertung', 'coach', 'regeln', 'journal', 'alarme', 'betrieb', 'stand', 'version'} <= set(labor)
    assert labor['backtest']['kern']['urteil'] and labor['backtest']['breit']['name'].startswith('Breites')
    assert doks and all(d['sammlung'] == 'ich' and d['id'].startswith('j-') and list(d['daten']) == ['abgleich'] for d in doks)
    assert {a['regel'] for a in labor['alarme']} >= {'journal'} and all(a['modul'] == 'labor' and a['id'].startswith('labor:') for a in labor['alarme'])
    roh = json.dumps(labor, ensure_ascii=False)
    assert 'NaN' not in roh and 'ß' not in roh and len(roh) < 1_500_000
    json.loads(roh)


def test_ein_kaputter_schritt_stoppt_die_anderen_nicht(ein):
    kaputt = {**ein, 'signale': [{'datum': None}]}
    labor, _ = lauf.rechnen(kaputt, laeufe=10)
    nach = {s['name']: s for s in labor['betrieb']}
    assert nach['Signal-Wertung']['ok'] is False and nach['Signal-Wertung']['text'] == 'KeyError'
    assert labor['wertung'] is None and nach['Coach']['ok'] and labor['regeln']['ampel']


class FalscheAntwort:
    def __init__(self, code, daten):
        self.status_code, self._d = code, daten

    def json(self):
        if self._d is None:
            raise ValueError
        return self._d


class FalscheSitzung:
    def __init__(self, antworten):
        self.antworten, self.rufe = antworten, []

    def request(self, methode, url, headers=None, timeout=None, data=None):
        self.rufe.append((methode, url, headers, json.loads(data.decode('utf-8')) if data else None))
        pfad = url.split('/trendwerk', 1)[1]
        for anfang, antwort in self.antworten.items():
            if pfad.startswith(anfang):
                return antwort
        return FalscheAntwort(404, {'fehler': 'nicht vorhanden'})


def gedaechtnis():
    return FalscheSitzung({
        '/datei?name=data.json': FalscheAntwort(200, {'inhalt': {'depot': {'positionen': [{'sym': 'A01', 'name': 'Firma A01', 'cfd': False, 'seit': '2026-01-05',
                                                                                      'treiber': 'Korb A', 'wert_chf': 2500}]}, 'kern': {'sym': 'KERN.DE'}}}),
        '/datei?name=depot.json': FalscheAntwort(200, {'inhalt': {'positionen': [{'saxo': 'A01x:xetr', 'sym': 'A01'}], 'kern': [{'saxo': 'KERN:xetr', 'sym': 'KERN.DE'}]}}),
        '/datei?name=signal_verlauf.csv': FalscheAntwort(200, {'inhalt': 'datum;quelle;sym;name;signal;erw;kurs;cur;p_gut;k_gut;p_mittel;k_mittel;p_schlecht;k_schlecht\n'
                                                                      '2026-11-30;schwarm;B02;Firma B02;Halten;3;10;USD;30;13;45;10;25;7\n'}),
        '/datei?name=trades.csv': FalscheAntwort(200, {'inhalt': 'datum;saxo;richtung;menge;kurs;betrag_chf;name\n2026-01-05;A01x:xetr;K;5;100;-500;Firma A01\n'
                                                              '2026-02-05;ZZZ:xnas;K;5;100;-500;Welt UCITS ETF\n2026-03-05;C03:xpar;K;1;9;-9;Firma C03\n'}),
        '/doks?sammlung=ich': FalscheAntwort(200, {'doks': [{'id': 'einstellungen', 'daten': {'werte': {'min_position_chf': 1000}}},
                                                            {'id': 'j-1', 'daten': {'typ': 'journal', 'id': 'j-1', 'sym': 'D04', 'datum': '2026-06-01'}}]}),
        '/datei?name=labor.json': FalscheAntwort(200, {'inhalt': {'alarme': [{'id': 'labor:journal:j-0', 'zeit': '2026-12-01', 'stufe': 'info', 'modul': 'labor', 'titel': 't'}]}}),
        '/datei?name=vorlage.json': FalscheAntwort(200, {'inhalt': {'stand': '2026-12-02T11:00:00+00:00', 'vorschlaege': [
            {'art': 'schliessen', 'sym': 'A01', 'name': 'Firma A01', 'kosten_chf': 3}, {'art': 'kaufen', 'sym': 'E05', 'name': 'Firma E05', 'betrag_chf': 900}]}}),
        '/datei?name=entscheide.json': FalscheAntwort(200, {'inhalt': {'raete': [
            {'id': '2026-09-01:F06:schliessen', 'datum': '2026-09-01', 'zuletzt': '2026-09-03', 'offen': False, 'sym': 'F06', 'name': 'Firma F06',
             'art': 'schliessen', 'richtung': -1, 'cfd': False, 'vergleich': 'welt', 'cur': 'EUR', 'wert_chf': 1000, 'fin_chf_jahr': 0, 'kosten_chf': 3, 'befolgt_am': None}]}}),
        '/schreiben': FalscheAntwort(200, {'ok': True}),
    })


def test_eingaben_lesen_und_symbole():
    s = gedaechtnis()
    ein = lauf.eingaben_lesen(speicher.Speicher('k' * 30, sitzung=s))
    assert len(ein['signale']) == 1 and len(ein['trades']) == 3 and ein['positionen'][0]['sym'] == 'A01'
    assert ein['kern'] == ['KERN.DE', 'KERN.DE'] and ein['werte'] == {'min_position_chf': 1000}
    assert ein['saxo_zu_yahoo'] == {'A01x:xetr': 'A01', 'KERN:xetr': 'KERN.DE'} and ein['alarme_alt'][0]['id'] == 'labor:journal:j-0'
    uni = {'welt': 'WELT', 'kern': {'K': ['A01', 'X1']}, 'breit': {'S': ['Y1']}}
    assert lauf.symbole(ein, uni) == ['A01', 'B02', 'C03.PA', 'D04', 'E05', 'EURCHF=X', 'F06', 'USDCHF=X', 'WELT', 'X1', 'Y1']  # ETF nicht dabei, Saxo übersetzt, Devisen dazu
    assert [r['id'] for r in ein['raete_alt']] == ['2026-09-01:F06:schliessen'] and len(ein['vorlage']['vorschlaege']) == 2
    assert all(r[2]['x-cockpit-key'] == 'k' * 30 and r[0] == 'GET' for r in s.rufe)


def test_speicher_schreiben_und_fehler():
    s = gedaechtnis()
    sp = speicher.Speicher('k' * 30, sitzung=s)
    assert sp.datei('gibt_es_nicht.json') is None
    s.rufe.clear()
    sp.datei_schreiben('labor.json', {'a': 'ä'}, 'labor', '2026-12-07T00:00:00+00:00')
    sp.doks_schreiben([{'sammlung': 'ich', 'id': f'm-{i}', 'daten': {}} for i in range(250)])
    posts = [r for r in s.rufe if r[0] == 'POST']
    assert posts[0][3] == {'dateien': [{'name': 'labor.json', 'inhalt': {'a': 'ä'}, 'groesse': 11, 'lauf': 'labor', 'stand': '2026-12-07T00:00:00+00:00'}]}
    assert [len(p[3]['doks']) for p in posts[1:]] == [200, 50]
    s.antworten['/schreiben'] = FalscheAntwort(403, {'fehler': 'nur lesen'})
    with pytest.raises(RuntimeError, match='HTTP 403 bei /schreiben: nur lesen'):
        sp.datei_schreiben('labor.json', {}, 'labor', 'x')


def test_main_demo_und_ohne_schluessel(tmp_path, monkeypatch, capsys):
    ziel = tmp_path / 'labor.demo.json'
    assert lauf.main(['--demo', '--aus', str(ziel), '--laeufe', '20']) == 0
    d = json.loads(ziel.read_text(encoding='utf-8'))
    assert d['demo'] is True and d['regeln']['pruefungen']
    monkeypatch.delenv('TRENDWERK_KEY', raising=False)
    monkeypatch.delenv('TW_KEY', raising=False)
    assert lauf.main([]) == 3
    assert 'kein Schlüssel' in capsys.readouterr().out


def test_main_echt_mit_falschem_netz(tmp_path, monkeypatch, capsys):
    """Ganzer Lauf mit erfundenem Gedächtnis und erfundenen Kursen: geschrieben werden genau labor.json, entscheide.json und die Dokumente, die Konsole nennt keine Titel."""
    alles = demo.alles(saat=11, n=900)
    s = gedaechtnis()
    (tmp_path / 'universum.json').write_text(json.dumps(alles['universum']), encoding='utf-8')
    monkeypatch.setenv('TRENDWERK_KEY', 'k' * 30)
    monkeypatch.setattr(speicher.Speicher, '__init__', lambda self, schluessel, **k: self.__dict__.update(s=s, url=speicher.URL, zeit=5, kopf={'x-cockpit-key': schluessel}))
    monkeypatch.setattr(lauf.kurse, 'laden', lambda liste: {x: alles['reihen'][x] for x in liste if x in alles['reihen']})
    monkeypatch.setattr(lauf, 'ORDNER', tmp_path)
    assert lauf.main(['--laeufe', '10', '--trocken']) == 0
    assert not [r for r in s.rufe if r[0] == 'POST']
    assert lauf.main(['--laeufe', '10']) == 0
    aus = capsys.readouterr().out
    posts = [r[3] for r in s.rufe if r[0] == 'POST']
    assert [list(p) for p in posts] == [['dateien'], ['dateien'], ['doks']]
    datei = posts[0]['dateien'][0]
    ent = posts[1]['dateien'][0]
    assert ent['name'] == 'entscheide.json' and [r['id'] for r in ent['inhalt']['raete']] == ['2026-09-01:F06:schliessen', '2026-12-02:A01:schliessen', '2026-12-02:E05:kaufen']
    assert len(datei['inhalt']['bilanz']['raete']) == 3 and '_raete' not in datei['inhalt']
    assert datei['name'] == 'labor.json' and datei['lauf'] == 'labor' and datei['inhalt']['regeln']['ampel'] in ('ok', 'warn', 'verstoss')
    assert datei['inhalt']['journal']['eintraege'][0]['id'] == 'j-1'
    assert [d['id'] for d in posts[2]['doks']] == ['j-1']
    assert [a['id'] for a in datei['inhalt']['alarme']][:1] == ['labor:journal:j-1']                           # der fällige Journal-Eintrag bekommt seinen Abgleich
    assert 'Firma' not in aus and 'A01' not in aus and 'CHF' not in aus and 'labor.json geschrieben' in aus and '3 Ratschläge in entscheide.json' in aus


def test_main_zu_wenige_kurse_schreibt_nichts(monkeypatch, capsys):
    s = gedaechtnis()
    monkeypatch.setenv('TRENDWERK_KEY', 'k' * 30)
    monkeypatch.setattr(speicher.Speicher, '__init__', lambda self, schluessel, **k: self.__dict__.update(s=s, url=speicher.URL, zeit=5, kopf={}))
    monkeypatch.setattr(lauf.kurse, 'laden', lambda liste: {})
    assert lauf.main([]) == 3
    assert 'zu wenige Kurse' in capsys.readouterr().out and not [r for r in s.rufe if r[0] == 'POST']
