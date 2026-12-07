# -*- coding: utf-8 -*-
"""Tests der Sperrliste (erfundene Inhalte)."""
import base64
import importlib.util
import json
import unittest
from pathlib import Path

WURZEL = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location('sperrliste', WURZEL / 'werkzeug' / 'sperrliste.py')
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)


def jwt(rolle):
    teil = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
    return teil({'alg': 'HS256', 'typ': 'JWT'}) + '.' + teil({'iss': 'supabase', 'role': rolle, 'ref': 'erfunden'}) + '.' + 'x' * 43


class Sperrliste(unittest.TestCase):
    def test_schluessel(self):
        self.assertEqual(S.pruefe_text('tw-basis.js', 'key: "' + jwt('anon') + '"'), [])
        self.assertTrue(S.pruefe_text('tw-basis.js', 'key: "' + jwt('service_role') + '"'))
        self.assertTrue(S.pruefe_text('module/x/a.py', "TRENDWERK_KEY = '" + 'a1B2' * 8 + "'"))
        self.assertEqual(S.pruefe_text('module/x/a.py', "k = os.environ.get('TRENDWERK_KEY', '')"), [])
        self.assertEqual(S.pruefe_text('.github/workflows/x.yml', 'TRENDWERK_KEY: ${{ secrets.TRENDWERK_KEY }}'), [])

    def test_persoenliches_in_neuen_bereichen(self):
        self.assertEqual(S.pruefe_text('module/x/a.py', 'Kontakt: jemand@beispiel.ch'), ['Mailadresse'])
        self.assertEqual(S.pruefe_text('app/module/x.js', "const t = 'Position CHF 12’500';"), ['Geldbetrag'])
        self.assertEqual(S.pruefe_text('index.html', "mindestens CHF 1000 pro Position"), [])       # Bestand der App wird hier nicht beurteilt
        self.assertEqual(S.pruefe_text('module/x/a.py', 'schwelle_chf = 5'), [])

    def test_eigene_begriffe_ohne_sie_zu_nennen(self):
        f = S.pruefe_text('README.md', 'Hier steht Geheimwort drin.', ('anderes', 'geheimwort'))
        self.assertEqual(f, ['gesperrter Begriff (Nr. 2 der Sperrliste)'])

    def test_dateinamen(self):
        gesperrt = lambda f: any(S.re.search(n, f) for n in S.NAMEN)
        for f in ('data.json', 'pipeline/depot.json', 'trades.csv', 'testdaten/kern_kurse.json', 'module/risiko/risiko_stand.json', '.env', 'x/steckbriefe.json'):
            self.assertTrue(gesperrt(f), f)
        for f in ('app/module/rahmen.js', 'module/kern/lauf.py', 'manifest.webmanifest', 'app/module/risiko.registry.json'):
            self.assertFalse(gesperrt(f), f)

    def test_dieses_repo_ist_sauber(self):
        self.assertEqual(S.pruefe(WURZEL), [])


if __name__ == '__main__':
    unittest.main()
