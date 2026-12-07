# -*- coding: utf-8 -*-
"""Zugang zum Gedächtnis von Trendwerk (Supabase, Edge Function «trendwerk»): Laufdateien und Dokumente lesen, Ergebnisse schreiben.
Der Schlüssel kommt aus der Umgebung (TRENDWERK_KEY) und steht nie in einer Datei oder Ausgabe."""
import json

URL = 'https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk'


class Speicher:
    def __init__(self, schluessel, url=URL, sitzung=None, zeit=90):
        if sitzung is None:
            import requests
            sitzung = requests.Session()
        self.s, self.url, self.zeit = sitzung, url.rstrip('/'), zeit
        self.kopf = {'x-cockpit-key': schluessel, 'Authorization': 'Bearer ' + schluessel, 'Content-Type': 'application/json'}

    def _anfrage(self, methode, pfad, daten=None, fehlt_ok=False):
        r = self.s.request(methode, self.url + pfad, headers=self.kopf, timeout=self.zeit,
                           data=json.dumps(daten, ensure_ascii=False).encode('utf-8') if daten is not None else None)
        if r.status_code == 404 and fehlt_ok:
            return None
        try:
            j = r.json()
        except Exception:
            j = {}
        if r.status_code >= 300:
            raise RuntimeError(f"HTTP {r.status_code} bei {pfad.split('?')[0]}: {str(j.get('fehler') or '')[:120]}")
        return j

    def datei(self, name):
        """Inhalt einer Laufdatei (JSON-Wert oder Text) oder None, wenn es sie nicht gibt."""
        j = self._anfrage('GET', '/datei?name=' + name, fehlt_ok=True)
        return None if j is None else j.get('inhalt')

    def doks(self, sammlung):
        """{id: daten} einer Sammlung."""
        j = self._anfrage('GET', '/doks?sammlung=' + sammlung)
        return {d['id']: (d.get('daten') or {}) for d in j.get('doks', [])}

    def datei_schreiben(self, name, inhalt, lauf, stand):
        roh = json.dumps(inhalt, ensure_ascii=False)
        return self._anfrage('POST', '/schreiben', {'dateien': [{'name': name, 'inhalt': inhalt, 'groesse': len(roh.encode('utf-8')), 'lauf': lauf, 'stand': stand}]})

    def doks_schreiben(self, doks):
        out = None
        for i in range(0, len(doks), 200):
            out = self._anfrage('POST', '/schreiben', {'doks': doks[i:i + 200]})
        return out
