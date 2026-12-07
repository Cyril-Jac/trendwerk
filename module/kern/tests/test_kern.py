# -*- coding: utf-8 -*-
"""Tests des Kerns mit erfundenen Daten (kein Netz, kein Schlüssel).  Aufruf im Stamm des Repos:  python -m unittest discover -s module -t . -v"""
import datetime as dt
import json
import unittest
from pathlib import Path

from module.kern import inbox, kennzahlen, lauf, regeln, titel
from module.kern.gedaechtnis import Gedaechtnis, GedaechtnisFehler, datei_zeile, pakete
from module.kern.quellen import edgar, fred, polymarket, rss, yahoo
from module.kern.tests import attrappen as A

STD = titel.standard()


def cfg(**eigene):
    return titel.einstellungen_mischen(STD, eigene or None)


class Universum(unittest.TestCase):
    def test_rollen_und_reihenfolge(self):
        u = titel.universum(A.DATA, A.KRITERIEN, cfg())
        k = {e['sym']: e for e in u}
        self.assertEqual(k['AAA']['rollen'], ['position'])            # Position, obwohl auch im Thema genannt
        self.assertEqual(k['BBB.DE']['rollen'], ['position'])
        self.assertEqual(k['CCC']['rollen'], ['watchlist'])
        self.assertEqual(k['EEE']['rollen'], ['watchlist'])           # Steckbrief ausserhalb des Depots
        self.assertEqual(k['DDD.SW']['rollen'], ['watchlist'])        # aus data.json → kurse
        self.assertIn('benchmark', k['^GSPC']['rollen'])
        self.assertIn('waehrung', k['USDCHF=X']['rollen'])
        self.assertEqual([e['sym'] for e in u[:2]], ['AAA', 'BBB.DE'])
        self.assertFalse(any(' ' in e['sym'] or ';' in e['sym'] for e in u))   # ungültige Symbole aus der Datenbank fallen weg

    def test_ohne_supabase_nur_oeffentliche_titel(self):
        u = titel.universum({}, [], cfg())
        self.assertTrue(u)
        self.assertTrue(all(e['rollen'][0] in ('benchmark', 'waehrung') for e in u))

    def test_kappen_behaelt_positionen(self):
        u = titel.universum(A.DATA, A.KRITERIEN, cfg(max_titel=3))
        syms = [e['sym'] for e in u]
        self.assertIn('AAA', syms)
        self.assertIn('^GSPC', syms)
        self.assertNotIn('EEE', syms)

    def test_einstellungen_mischen(self):
        c = cfg(regeln={'tagesbewegung_position_pct': 3, 'gibt_es_nicht': 1, 'vix_ab': 'viel'}, watchlist_extra=['ZZZ'], unbekannt=1)
        self.assertEqual(c['regeln']['tagesbewegung_position_pct'], 3.0)
        self.assertNotIn('gibt_es_nicht', c['regeln'])
        self.assertEqual(c['regeln']['vix_ab'], STD['regeln']['vix_ab'])
        self.assertNotIn('unbekannt', c)
        self.assertEqual(STD['regeln']['tagesbewegung_position_pct'], 5.0)   # Standard bleibt unberührt

    def test_firmen_und_us(self):
        u = titel.universum(A.DATA, A.KRITERIEN, cfg())
        self.assertEqual({e['sym'] for e in titel.firmen(u)}, {'AAA', 'BBB.DE', 'CCC', 'DDD.SW', 'EEE'})
        self.assertEqual({e['sym'] for e in titel.us_titel(u)}, {'AAA', 'CCC', 'EEE'})

    def test_standard_enthaelt_nichts_persoenliches(self):
        text = (Path(titel.__file__).parent / 'standard.json').read_text(encoding='utf-8')
        self.assertNotIn('watchlist_extra', text)
        self.assertNotIn('CHF 1', text)


class Kennzahlen(unittest.TestCase):
    def test_renditen(self):
        c = A.reihe(100, [0.01] * 300)
        t = [d.isoformat() for d in A.tage(len(c))]
        k = kennzahlen.kennzahlen(t, c)
        self.assertAlmostEqual(k['r1t'], 0.01, places=4)
        self.assertAlmostEqual(k['r5t'], 1.01 ** 5 - 1, places=4)
        self.assertAlmostEqual(k['r1j'], 1.01 ** 252 - 1, places=3)
        self.assertTrue(k['neues_hoch'])
        self.assertFalse(k['neues_tief'])
        self.assertEqual(k['vom_hoch'], 0)
        self.assertEqual(k['tag'], '2026-03-11')
        self.assertAlmostEqual(k['vol'], 0, places=3)

    def test_kurze_reihe(self):
        k = kennzahlen.kennzahlen(['2026-03-10', '2026-03-11'], [10, 9])
        self.assertAlmostEqual(k['r1t'], -0.1)
        self.assertIsNone(k['r5t'])
        self.assertIsNone(k['vol'])
        self.assertFalse(k['neues_tief'])     # zu wenig Verlauf für ein 52-Wochen-Tief
        self.assertIsNone(kennzahlen.kennzahlen([], []))

    def test_rueckgang(self):
        self.assertAlmostEqual(kennzahlen.max_rueckgang([100, 120, 90, 130, 117]), -0.25)


class Yahoo(unittest.TestCase):
    def test_chart_lesen(self):
        j = A.yahoo_chart([10, None, 12, 13])
        r = yahoo.chart_lesen(j)
        self.assertEqual(r['c'], [10, 12, 13])
        self.assertEqual(r['cur'], 'USD')
        self.assertEqual(r['t'][-1], '2026-03-11')
        self.assertIsNone(yahoo.chart_lesen({'chart': {'result': None, 'error': {'code': 'Not Found'}}}))
        self.assertIsNone(yahoo.chart_lesen('kein json'))

    def test_letzter_kurs_aus_meta(self):
        j = A.yahoo_chart([10, 11, None])
        j['chart']['result'][0]['meta']['regularMarketPrice'] = 11.5
        self.assertEqual(yahoo.chart_lesen(j)['c'][-1], 11.5)

    def test_rueckfall_stooq(self):
        netz = A.AttrappenNetz({'finance.yahoo.com': RuntimeError('429'), 'stooq.com': 'Date,Open,High,Low,Close,Volume\n2026-03-10,1,1,1,50,9\n2026-03-11,1,1,1,51.5,9\n'})
        r = yahoo.reihe(netz, 'AAA')
        self.assertEqual((r['quelle'], r['c']), ('stooq', [50.0, 51.5]))
        self.assertEqual(yahoo.stooq_symbol('EURCHF=X'), 'eurchf')
        self.assertIsNone(yahoo.stooq_symbol('BBB.DE'))
        self.assertIsNone(yahoo.reihe(A.AttrappenNetz({'finance.yahoo.com': RuntimeError('429')}), 'BBB.DE'))

    def test_kennzahlen_lesen(self):
        k = yahoo.kennzahlen_lesen(A.QUOTE)
        self.assertEqual(k['zahlen_naechste'], '2026-03-13')
        self.assertAlmostEqual(k['rev_lfd']['r30'], 0.1)
        self.assertAlmostEqual(k['rev_lfd']['r90'], 0.25)
        self.assertEqual(k['ueberraschung'], [-0.02, 0.051])
        self.assertEqual(k['letztes_quartal'], '2025-12-31')
        self.assertEqual((k['kgv'], k['kgv_erwartet'], k['sektor']), (30.1, 22.5, 'Technology'))
        self.assertIsNone(k['gewinn_wachstum'])
        self.assertIsNone(yahoo.kennzahlen_lesen({'quoteSummary': {'result': None}}))

    def test_crumb_abgelehnt(self):
        netz = A.AttrappenNetz({'fc.yahoo.com': None, 'getcrumb': '<html>Too Many Requests</html>'})
        self.assertIsNone(yahoo.Kennzahlen(netz).holen('AAA'))


class Polymarket(unittest.TestCase):
    def test_suche_und_slugs(self):
        z = polymarket.suche_lesen(A.PM_SUCHE, 'Zinsen', 'x', min_liq=5000)
        self.assertEqual([m['slug'] for m in z], ['senkt-erfundene-notenbank'])
        self.assertEqual((z[0]['ja'], z[0]['ende']), (0.3, '2026-03-18'))
        s = polymarket.verknuepfte_slugs([{'sym': 'AAA', 'aussenrisiken': [{'pm': {'slug': 'wird-alpha-erfunden-2026'}}], 'bruch': [{'slug': '../../etc'}]}], A.KRITERIEN)
        self.assertEqual(s, {'wird-alpha-erfunden-2026': ['AAA']})

    def test_ja_preis(self):
        self.assertEqual(polymarket.ja_preis({'outcomes': '["No","Yes"]', 'outcomePrices': '["0.8","0.2"]'}), 0.2)
        self.assertIsNone(polymarket.ja_preis({'outcomePrices': 'kaputt'}))
        self.assertIsNone(polymarket.ja_preis({'outcomePrices': '["7"]'}))

    def test_verlauf_und_aenderung(self):
        alt = {'s-eins': [['2026-03-01', 0.40], ['2026-03-04', 0.45], ['2026-03-11', 0.50]], 'alt-weg': [['2025-01-01', 0.5]]}
        m = [{'slug': 's-eins', 'ja': 0.62}, {'slug': 'neu-da', 'ja': 0.1}]
        v = polymarket.verlauf_fortschreiben(alt, m, '2026-03-11')
        self.assertEqual(v['s-eins'][-1], ['2026-03-11', 0.62])           # heutiger Wert ersetzt, nicht verdoppelt
        self.assertEqual(len(v['s-eins']), 3)
        self.assertNotIn('alt-weg', v)
        polymarket.aenderungen(m, v, '2026-03-11')
        self.assertEqual(m[0]['d7'], 17.0)
        self.assertIsNone(m[0]['d30'])
        self.assertIsNone(m[1]['d7'])


class Fred(unittest.TestCase):
    def test_csv(self):
        p = fred.csv_lesen(A.FRED_CSV)
        self.assertEqual(p, [('2026-03-05', 0.12), ('2026-03-06', 0.05), ('2026-03-10', -0.03)])
        z = fred.reihe_zeile({'id': 'T10Y2Y'}, p)
        self.assertEqual((z['wert'], z['vorher'], z['datum']), (-0.03, 0.05, '2026-03-10'))
        self.assertAlmostEqual(z['d1'], -0.08)
        self.assertIsNone(z['d20'])
        self.assertEqual(fred.csv_lesen('<html>Fehler</html>'), [])

    def test_kalender_nur_mit_schluessel(self):
        self.assertIsNone(fred.kalender(A.AttrappenNetz({}), STD, ''))
        netz = A.AttrappenNetz({'release/dates': {'release_dates': [{'release_id': 10, 'date': '2026-03-12'}, {'date': 'kaputt'}]}})
        t = fred.kalender(netz, {'fred_kalender': [{'release': 10, 'text': 'CPI'}]}, 'x' * 32, A.JETZT.date())
        self.assertEqual(t, [{'datum': '2026-03-12', 'art': 'Makro', 'text': 'CPI', 'quelle': 'FRED'}])


class Edgar(unittest.TestCase):
    def test_form4(self):
        g = edgar.form4_lesen(A.FORM4)
        self.assertEqual([x['code'] for x in g], ['P', 'S', 'F'])
        self.assertEqual((g[0]['wert_usd'], g[0]['person'], g[0]['rolle']), (50500, 'Muster Petra', 'Chief Financial Officer'))
        z = edgar.zusammenfassung(g)
        self.assertEqual((z['kaeufe'], z['verkaeufe'], z['kaeufer'], z['netto_usd']), (1, 1, 1, 50500 - 10400))
        self.assertEqual(edgar.form4_lesen('<kaputt'), [])
        self.assertEqual(edgar.form4_lesen('<!DOCTYPE x [<!ENTITY a "b">]><ownershipDocument/>'), [])

    def test_liste_und_holen(self):
        sub = {'filings': {'recent': {'form': ['4', '10-K', '4', '4'], 'filingDate': ['2026-03-04', '2026-03-01', '2025-01-01', '2026-03-05'],
                                      'accessionNumber': ['0001-26-000001', '0001-26-000002', '0001-25-000003', '../boese'],
                                      'primaryDocument': ['xslF345X05/form4.xml', 'k.htm', 'alt.xml', 'x.xml']}}}
        l = edgar.form4_liste(sub, '2026-02-09')
        self.assertEqual(l, [{'datum': '2026-03-04', 'acc': '0001-26-000001', 'doc': 'form4.xml'}])
        netz = A.AttrappenNetz({'company_tickers.json': {'0': {'cik_str': 1234, 'ticker': 'AAA', 'title': 'Alpha Erfunden'}},
                                'submissions/CIK0000001234.json': sub, 'Archives/edgar/data/1234/000126000001/form4.xml': A.FORM4})
        daten, fehler = edgar.holen(netz, [{'sym': 'AAA'}, {'sym': 'CCC'}], A.JETZT.date(), 30)
        self.assertEqual(fehler, 0)
        self.assertEqual(list(daten), ['AAA'])                       # CCC steht nicht in der Tickerliste
        self.assertEqual((daten['AAA']['kaeufe'], daten['AAA']['meldungen'], len(daten['AAA']['geschaefte'])), (1, 1, 2))


class Rss(unittest.TestCase):
    def test_lesen_und_auswahl(self):
        z = rss.lesen(A.RSS, 'Feed', 'AAA') + rss.lesen(A.ATOM, 'Erfundene Notenbank')
        self.assertEqual(len(z), 4)                                   # ohne gültigen Link und ohne Datum fallen weg
        self.assertEqual(z[0]['titel'], 'Alpha Erfunden hebt die Prognose & kauft zu')
        self.assertEqual(z[0]['quelle'], 'Erfundene Zeitung')
        self.assertTrue(all('<' not in x['titel'] for x in z))
        a = rss.auswahl(z, A.JETZT)
        self.assertEqual([x['url'] for x in a], ['https://beispiel.invalid/zins', 'https://beispiel.invalid/a1-kopie'])   # Dublette und alte Meldung weg
        self.assertEqual(rss.lesen('<rss><channel><item>', 'x'), [])
        self.assertEqual(rss.lesen('<!DOCTYPE r [<!ENTITY a "aaaa">]><rss/>', 'x'), [])

    def test_feeds_fuer_titel(self):
        f = rss.titel_feeds({'sym': 'BBB.DE', 'name': 'Beta Erfunden AG'})
        self.assertIn('s=BBB.DE', f[0][1])
        self.assertIn('%22Beta%20Erfunden%22', f[1][1])
        self.assertEqual(len(rss.titel_feeds({'sym': 'X', 'name': None})), 1)


class Inbox(unittest.TestCase):
    def test_mischen(self):
        z = A.JETZT.isoformat()
        alt = [inbox.alarm('kern', 'bewegung', 'AAA:2026-03-10', 'warn', 'alt', 'x', '2026-03-10T18:00:00+00:00'),
               inbox.alarm('kern', 'bewegung', 'AAA:2026-01-02', 'warn', 'uralt', 'x', '2026-01-02T18:00:00+00:00'), {'kaputt': 1}]
        neu = [inbox.alarm('kern', 'bewegung', 'AAA:2026-03-10', 'warn', 'gleicher Anlass', 'x', z),
               inbox.alarm('risiko', 'klumpen', 'tech', 'krit', 'neu', 'x', z, ziel='m-risiko')]
        liste, dazu = inbox.mischen(alt, neu, A.JETZT)
        self.assertEqual(dazu, 1)
        self.assertEqual([a['titel'] for a in liste], ['neu', 'alt'])     # bekannter Alarm behält Zeit und Text, uralter fällt weg
        self.assertRaises(ValueError, inbox.alarm, 'kern', 'r', 's', 'laut', 't', 'x', z)
        self.assertFalse(inbox.gueltig({'id': 'ohne doppelpunkt', 'stufe': 'warn', 'zeit': z, 'titel': 't', 'modul': 'm'}))


class Regeln(unittest.TestCase):
    R = STD['regeln']

    def kurse(self):
        return {'titel': {
            'AAA': {'name': 'Alpha Erfunden', 'rollen': ['position'], 'tag': '2026-03-11', 'kurs': 47.0, 'cur': 'USD', 'r1t': -0.062, 'r5t': -0.11, 'neues_tief': True, 'neues_hoch': False},
            'BBB.DE': {'name': 'Beta Erfunden AG', 'rollen': ['position'], 'tag': '2026-03-11', 'kurs': 20, 'r1t': 0.049, 'r5t': 0.02},
            'CCC': {'name': 'Gamma Erfunden', 'rollen': ['watchlist'], 'tag': '2026-03-11', 'kurs': 5, 'r1t': 0.07, 'r5t': 0.3, 'neues_hoch': True},
            'EEE': {'name': 'Epsilon Erfunden', 'rollen': ['watchlist'], 'tag': '2026-03-11', 'kurs': 5, 'r1t': 0.09, 'r5t': 0.1},
            'ALT': {'name': 'Alt', 'rollen': ['position'], 'tag': '2026-03-02', 'kurs': 5, 'r1t': 0.5, 'veraltet': True},
            '^VIX': {'name': 'VIX', 'rollen': ['benchmark'], 'tag': '2026-03-11', 'kurs': 31.2, 'r1t': 0.2}}}

    def test_bewegung(self):
        a = regeln.bewegung(self.kurse(), self.R, 'Z')
        ids = {x['id']: x for x in a}
        self.assertEqual(set(ids), {'kern:bewegung:AAA:2026-03-11', 'kern:woche:AAA:2026-W11', 'kern:tief52:AAA:2026-W11', 'kern:bewegung:EEE:2026-03-11'})
        self.assertEqual(ids['kern:bewegung:AAA:2026-03-11']['stufe'], 'warn')
        self.assertEqual(ids['kern:bewegung:EEE:2026-03-11']['stufe'], 'info')
        self.assertIn('−6.2 %', ids['kern:bewegung:AAA:2026-03-11']['titel'])

    def test_termine(self):
        kal = {'termine': [{'datum': '2026-03-13', 'art': 'Zahlen', 'sym': 'AAA', 'text': 'x'}, {'datum': '2026-03-13', 'art': 'Zahlen', 'sym': 'CCC', 'text': 'x'},
                           {'datum': '2026-03-20', 'art': 'Zahlen', 'sym': 'BBB.DE', 'text': 'x'}, {'datum': '2026-03-12', 'art': 'Makro', 'text': 'Fed-Zinsentscheid'},
                           {'datum': '2026-03-09', 'art': 'Makro', 'text': 'vorbei'}, {'datum': 'kaputt', 'art': 'Makro', 'text': 'x'}]}
        a = regeln.termine(kal, self.kurse(), self.R, A.JETZT.date(), 'Z')
        self.assertEqual([x['id'] for x in a], ['kern:zahlen:AAA:2026-03-13', 'kern:makro:2026-03-12:fedzinsentscheid'])
        self.assertIn('in 2 Tagen', a[0]['titel'])
        self.assertIn('morgen', a[1]['titel'])

    def test_maerkte_insider_makro_betrieb(self):
        pm = {'maerkte': [{'slug': 'a-b-c', 'frage': 'Frage?', 'ja': 0.62, 'd7': 17.0, 'verknuepft': True, 'betrifft': ['AAA']},
                          {'slug': 'd-e-f', 'frage': 'Ruhig?', 'ja': 0.5, 'd7': 3.0}, {'slug': 'g-h-i', 'frage': 'Neu?', 'ja': 0.5, 'd7': None}]}
        a = regeln.prognosemaerkte(pm, self.R, A.JETZT.isoformat())
        self.assertEqual([(x['id'], x['stufe']) for x in a], [('kern:pm:a-b-c:2026-W11', 'warn')])
        ins = {'titel': {'AAA': {'kaeufer': 3, 'kaeufe': 4, 'kauf_usd': 1250000, 'seit': '2026-02-09'}, 'CCC': {'kaeufer': 1, 'kaeufe': 9, 'kauf_usd': 5}}}
        a = regeln.insider(ins, self.kurse(), self.R, A.JETZT.isoformat())
        self.assertEqual([x['id'] for x in a], ['kern:insider:AAA:2026-03'])
        self.assertIn("1'250'000", a[0]['text'])
        fr = {'reihen': [fred.reihe_zeile({'id': 'T10Y2Y'}, fred.csv_lesen(A.FRED_CSV))]}
        a = regeln.makro(fr, self.kurse(), self.R, 'Z')
        self.assertEqual({x['regel'] for x in a}, {'zinskurve', 'vix'})
        st = {'quellen': {'kurse': {'ok': False, 'fehler_in_folge': 3, 'letzter_erfolg': '2026-03-09T18:00:00+00:00', 'text': '0 von 9'}, 'news': {'ok': False, 'fehler_in_folge': 2}}}
        a = regeln.betrieb(st, self.R, A.JETZT.isoformat())
        self.assertEqual([x['id'] for x in a], ['kern:quelle:kurse:2026-03-11'])

    def test_alle_ohne_dateien(self):
        self.assertEqual(regeln.alle({}, self.R, A.JETZT), [])


class Speicher(unittest.TestCase):
    def test_namen_und_groesse(self):
        self.assertEqual(datei_zeile('kern_kurse.json', {'stand': 'S', 'a': 'ä'}, 'l')['stand'], 'S')
        for name in ('data.json/../x', 'Kern.json', 'kern.csv', '../kern.json'):
            self.assertRaises(GedaechtnisFehler, datei_zeile, name, {}, 'l')
        self.assertRaises(GedaechtnisFehler, datei_zeile, 'kern_gross.json', {'x': 'y' * 1_500_000}, 'l')

    def test_pakete(self):
        z = [{'name': str(i), 'groesse': 1000} for i in range(5)]
        self.assertEqual([len(p) for p in pakete(z, grenze=2500)], [2, 2, 1])

    def test_ohne_schluessel(self):
        g = Gedaechtnis(schluessel='', trocken=True)
        self.assertFalse(g.bereit)
        self.assertEqual(g.datei('data.json', {}), {})
        self.assertEqual(g.kriterien(), [])
        self.assertEqual(g.schreibe_dateien({'kern_x.json': {'a': 1}}, 'l'), ['kern_x.json'])   # trocken: nur gemerkt
        self.assertRaises(GedaechtnisFehler, Gedaechtnis(schluessel='').schreibe_dateien, {'kern_x.json': {}}, 'l')


class GanzerLauf(unittest.TestCase):
    """Ein Lauf über alle Teile mit Attrappen: prüft das Zusammenspiel und was im Gedächtnis landet."""

    def netz(self, aaa_letzter=-0.07):
        ruhig = A.reihe(100, [0.001] * 300)
        aaa = A.reihe(50, [0.001] * 299 + [aaa_letzter])
        sub = {'filings': {'recent': {'form': ['4'], 'filingDate': ['2026-03-04'], 'accessionNumber': ['0001-26-000001'], 'primaryDocument': ['xslF345X05/form4.xml']}}}
        return A.AttrappenNetz({
            'chart/AAA': A.yahoo_chart(aaa, name='Alpha Erfunden'), 'chart/BBB.DE': A.yahoo_chart(ruhig, 'EUR'),
            'chart/DDD.SW': RuntimeError('Zeitüberschreitung'), 'stooq.com': None,
            'finance/chart/': A.yahoo_chart(ruhig),
            'fc.yahoo.com': None, 'getcrumb': 'abc123', 'quoteSummary/': A.QUOTE,
            'public-search': A.PM_SUCHE, 'gamma-api.polymarket.com/markets': [A.PM_MARKT],
            'fredgraph.csv': A.FRED_CSV,
            'company_tickers.json': {'0': {'cik_str': 1234, 'ticker': 'AAA', 'title': 'Alpha Erfunden'}},
            'submissions/CIK': sub, 'Archives/edgar': A.FORM4,
            'feeds.finance.yahoo.com': A.RSS, 'news.google.com': RuntimeError('503'), 'federalreserve.gov': A.ATOM, 'ecb.europa.eu': None, 'snb.ch': RuntimeError('x'),
        })

    def kontext(self, g, netz):
        return lauf.Kontext(g, netz, jetzt=A.JETZT, pause=lambda s: None, umgebung={})

    def test_alle_teile(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA, 'makro_termine.json': {'termine': [{'datum': '2026-03-12', 'text': 'Erfundener Zinsentscheid', 'art': 'Makro'}]},
                                    'steckbriefe.json': [{'sym': 'AAA', 'bruch': [{'slug': 'wird-alpha-erfunden-2026'}]}]}, A.KRITERIEN,
                                   {('ich', 'kern-einstellungen'): {'regeln': {'tagesbewegung_position_pct': 6}}})
        erg, dazu = lauf.lauf(list(lauf.TEILE), self.kontext(g, self.netz()))
        self.assertEqual({t: e[0] for t, e in erg.items()}, {t: True for t in lauf.TEILE}, erg)
        w = g.geschrieben
        self.assertEqual(set(w), {'kern_kurse.json', 'kern_reihen.json', 'kern_fundamental.json', 'kern_kalender.json', 'kern_polymarket.json',
                                  'kern_fred.json', 'kern_insider.json', 'kern_news.json', 'kern_status.json', 'kern_inbox.json'})
        k = w['kern_kurse.json']
        self.assertEqual(k['titel']['AAA']['rollen'], ['position'])
        self.assertAlmostEqual(k['titel']['AAA']['r1t'], -0.07, places=3)
        self.assertEqual(k['fehlt'], ['DDD.SW'])
        self.assertNotIn('DDD.SW', w['kern_reihen.json']['reihen'])
        self.assertEqual(len(w['kern_reihen.json']['reihen']['AAA']['c']), 301)
        self.assertEqual(w['kern_fundamental.json']['titel']['EEE']['zahlen_naechste'], '2026-03-13')
        arten = {(t['art'], t.get('sym')) for t in w['kern_kalender.json']['termine']}
        self.assertIn(('Zahlen', 'AAA'), arten)
        self.assertIn(('Makro', None), arten)
        self.assertEqual({m['slug'] for m in w['kern_polymarket.json']['maerkte']}, {'senkt-erfundene-notenbank', 'wird-alpha-erfunden-2026'})
        self.assertEqual(w['kern_insider.json']['titel']['AAA']['kaeufe'], 1)
        self.assertTrue(w['kern_news.json']['schlagzeilen'])
        self.assertTrue(all(q['ok'] and q['fehler_in_folge'] == 0 for q in w['kern_status.json']['quellen'].values()))
        ids = {a['id'] for a in w['kern_inbox.json']['alarme']}
        self.assertIn('kern:bewegung:AAA:2026-03-11', ids)            # −7 % über der eigenen Schwelle von 6 %
        self.assertIn('kern:zahlen:AAA:2026-03-13', ids)
        self.assertIn('kern:zinskurve:2026-03-10', ids)
        self.assertEqual(dazu, len(ids))
        self.assertNotIn('DDD.SW', erg['kurse'][1])                   # öffentlicher Text ohne Symbole
        self.assertIn('DDD.SW', w['kern_status.json']['quellen']['kurse']['text'])
        # zweiter Lauf am selben Tag: keine Alarme doppelt, Verlauf der Märkte nicht verdoppelt
        erg2, dazu2 = lauf.lauf(['kurse', 'polymarket'], self.kontext(g, self.netz()))
        self.assertEqual(dazu2, 0)
        self.assertEqual(len(g.geschrieben['kern_polymarket.json']['verlauf']['wird-alpha-erfunden-2026']), 1)
        self.assertTrue(g.geschrieben['kern_status.json']['quellen']['news']['ok'])   # Status der anderen Quellen bleibt erhalten

    def test_eigene_schwelle_wirkt(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA}, A.KRITERIEN, {('ich', 'kern-einstellungen'): {'regeln': {'tagesbewegung_position_pct': 9}}})
        lauf.lauf(['kurse'], self.kontext(g, self.netz()))
        self.assertNotIn('kern:bewegung:AAA:2026-03-11', {a['id'] for a in g.geschrieben['kern_inbox.json']['alarme']})

    def test_ausfall_zaehlt_und_alarmiert(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA}, A.KRITERIEN)
        tot = A.AttrappenNetz({'yahoo': RuntimeError('aus'), 'stooq': RuntimeError('aus')})
        for i in range(3):
            erg, _ = lauf.lauf(['kurse'], self.kontext(g, tot))
            self.assertFalse(erg['kurse'][0])
        self.assertEqual(g.dateien['kern_status.json']['quellen']['kurse']['fehler_in_folge'], 3)
        self.assertNotIn('kern_kurse.json', g.dateien)                # nichts Leeres geschrieben
        self.assertIn('kern:quelle:kurse:2026-03-11', {a['id'] for a in g.dateien['kern_inbox.json']['alarme']})
        lauf.lauf(['kurse'], self.kontext(g, self.netz()))
        self.assertEqual(g.dateien['kern_status.json']['quellen']['kurse']['fehler_in_folge'], 0)

    def test_letzter_stand_bleibt_bei_teilausfall(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA}, A.KRITERIEN)
        lauf.lauf(['kurse'], self.kontext(g, self.netz()))
        netz = self.netz()
        netz.antworten['chart/AAA'] = RuntimeError('aus')
        lauf.lauf(['kurse'], self.kontext(g, netz))
        aaa = g.dateien['kern_kurse.json']['titel']['AAA']
        self.assertTrue(aaa['veraltet'])
        self.assertEqual(aaa['tag'], '2026-03-11')

    def test_zeitbudget_laesst_teile_fuer_den_naechsten_lauf_liegen(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA}, A.KRITERIEN)
        zeit = iter([0.0, 0.0, 500.0, 500.0, 500.0, 500.0])        # Start, Teil 1, dann ist das Budget weg
        erg, _ = lauf.lauf(['kurse', 'polymarket', 'news'], self.kontext(g, self.netz()), budget_s=100, uhr=lambda: next(zeit))
        self.assertEqual(list(erg), ['kurse'])                       # die anderen Teile laufen nicht und bleiben fällig
        quellen = g.dateien['kern_status.json']['quellen']
        self.assertIn('kurse', quellen)
        self.assertNotIn('news', quellen)
        self.assertIn('kern_kurse.json', g.dateien)

    def test_zwischenstand_ist_nach_jedem_teil_gesichert(self):
        g = A.AttrappenGedaechtnis({'data.json': A.DATA}, A.KRITERIEN)
        k = self.kontext(g, self.netz())
        alt = lauf.FUNKTION['polymarket']
        def bricht(kk):
            self.assertIn('kern_kurse.json', g.dateien)                 # Kurse sind schon im Gedächtnis, bevor der nächste Teil läuft
            self.assertIn('kurse', g.dateien['kern_status.json']['quellen'])
            return alt(kk)
        lauf.FUNKTION['polymarket'] = bricht
        try:
            erg, _ = lauf.lauf(['kurse', 'polymarket'], k)
        finally:
            lauf.FUNKTION['polymarket'] = alt
        self.assertTrue(erg['kurse'][0] and erg['polymarket'][0])
        self.assertEqual(g.dateien['kern_status.json']['quellen']['kurse']['fehler_in_folge'], 0)

    def test_budget_aus_der_umgebung(self):
        self.assertEqual(lauf.budget_von({'KERN_BUDGET_MIN': '22'}), 1320.0)
        self.assertEqual(lauf.budget_von({}), 1200.0)
        self.assertEqual(lauf.budget_von({'KERN_BUDGET_MIN': 'x'}), 1200.0)

    def test_faellig(self):
        self.assertEqual(lauf.faellig({}, A.JETZT), list(lauf.TEILE))      # erster Lauf: alles
        vor = lambda minuten: (A.JETZT - dt.timedelta(minutes=minuten)).isoformat()
        st = {'quellen': {t: {'letzter_erfolg': vor(10)} for t in lauf.TEILE}}
        self.assertEqual(lauf.faellig(st, A.JETZT), [])
        st['quellen']['kurse']['letzter_erfolg'] = vor(31)
        st['quellen']['news']['letzter_erfolg'] = vor(50)
        st['quellen']['fundamental']['letzter_erfolg'] = vor(21 * 60)
        st['quellen']['insider']['letzter_erfolg'] = None                 # noch nie geklappt
        st['quellen']['fred']['letzter_erfolg'] = 'kaputt'
        self.assertEqual(lauf.faellig(st, A.JETZT), ['kurse', 'fundamental', 'kalender', 'fred', 'insider'])

    def test_aufruf(self):
        self.assertEqual(lauf.main(['gibt-es-nicht']), 2)
        import os
        alt = os.environ.pop('TRENDWERK_KEY', None)
        try:
            self.assertEqual(lauf.main(['kurse']), 3)                 # ohne Schlüssel und ohne --trocken: nichts tun
        finally:
            if alt is not None:
                os.environ['TRENDWERK_KEY'] = alt


if __name__ == '__main__':
    unittest.main()


class NetzFrist(unittest.TestCase):
    def test_nach_der_frist_startet_keine_anfrage(self):
        import time as _t
        from module.kern.netz import Netz, NetzFehler
        n = Netz.__new__(Netz)
        n.versuche, n.pause, n.zeit, n.frist = 3, 0, 30, _t.monotonic() - 1
        class Boese:
            def get(self, *a, **k):
                raise AssertionError('keine Anfrage nach der Frist')
        n.s = Boese()
        with self.assertRaises(NetzFehler):
            n.get_text('https://example.invalid/x')
