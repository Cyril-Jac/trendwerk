# -*- coding: utf-8 -*-
"""Gedächtnis in Supabase über die Edge Function «trendwerk» (Tabellen tw_*).
Schlüssel: Umgebungsvariable TRENDWERK_KEY (Actions-Secret). Er steht nie im Code, in einer Datei oder in einer Ausgabe.
Lesen: GET /datei, /kriterien, /doks. Schreiben: POST /schreiben {dateien: [...]}; andere Tabellen fasst der Kern nicht an."""
import json
import os
import re

URL = os.environ.get('TW_URL') or 'https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk'
NAME = re.compile(r'^[a-z][a-z0-9_-]{1,40}\.json$')
MAX_DATEI = 1_400_000
MAX_PAKET = 2_800_000


class GedaechtnisFehler(Exception):
    pass


def groesse(inhalt):
    return len(json.dumps(inhalt, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


def pakete(zeilen, grenze=MAX_PAKET):
    """Dateien in Anfragen unter der Paketgrenze aufteilen."""
    paket, summe = [], 0
    for z in zeilen:
        if paket and summe + z['groesse'] > grenze:
            yield paket
            paket, summe = [], 0
        paket.append(z)
        summe += z['groesse']
    if paket:
        yield paket


def datei_zeile(name, inhalt, lauf):
    if not NAME.match(name):
        raise GedaechtnisFehler(f'Dateiname nicht erlaubt: {name[:40]}')
    g = groesse(inhalt)
    if g > MAX_DATEI:
        raise GedaechtnisFehler(f'{name} ist zu gross ({g} Bytes)')
    stand = inhalt.get('stand') if isinstance(inhalt, dict) else None
    return {'name': name, 'inhalt': inhalt, 'groesse': g, 'lauf': lauf, 'stand': stand}


class Gedaechtnis:
    def __init__(self, schluessel=None, url=URL, trocken=False, sitzung=None):
        self.k = (schluessel if schluessel is not None else os.environ.get('TRENDWERK_KEY', '')).strip()
        self.url, self.trocken = url.rstrip('/'), trocken
        self.geschrieben = {}      # Name → Inhalt (für Tests und den Trockenlauf)
        self._s = sitzung

    @property
    def bereit(self):
        return len(self.k) >= 24

    def _anfrage(self, methode, pfad, daten=None, zeit=90):
        if not self.bereit:
            raise GedaechtnisFehler('kein Schlüssel (TRENDWERK_KEY fehlt)')
        if self._s is None:
            import requests
            self._s = requests.Session()
        h = {'x-cockpit-key': self.k, 'Authorization': 'Bearer ' + self.k, 'Content-Type': 'application/json'}
        koerper = json.dumps(daten, ensure_ascii=False).encode('utf-8') if daten is not None else None
        try:
            r = self._s.request(methode, self.url + pfad, headers=h, data=koerper, timeout=zeit)
        except Exception as e:
            raise GedaechtnisFehler(f'Gedächtnis nicht erreichbar ({type(e).__name__})')
        if r.status_code == 404:
            return None
        try:
            j = r.json()
        except Exception:
            j = {}
        if r.status_code >= 300:
            raise GedaechtnisFehler(f"HTTP {r.status_code}: {str(j.get('fehler') or '')[:160]}")
        return j

    # ---- lesen
    def datei(self, name, standard=None):
        """Letzte Fassung einer Laufdatei (Inhalt) oder der Standardwert."""
        if not self.bereit:
            return standard
        j = self._anfrage('GET', '/datei?name=' + name)
        if not j or j.get('inhalt') is None:
            return standard
        return j['inhalt']

    def kriterien(self):
        if not self.bereit:
            return []
        j = self._anfrage('GET', '/kriterien') or {}
        return j.get('kriterien') or []

    def dok(self, sammlung, dok_id):
        if not self.bereit:
            return None
        j = self._anfrage('GET', '/doks?sammlung=' + sammlung) or {}
        for d in j.get('doks') or []:
            if d.get('id') == dok_id:
                return d.get('daten')
        return None

    # ---- schreiben
    def schreibe_dateien(self, dateien, lauf):
        """dateien: {name: inhalt}. Rückgabe: Liste der Namen. Im Trockenlauf wird nichts gesendet."""
        zeilen = [datei_zeile(n, i, lauf) for n, i in dateien.items()]
        self.geschrieben.update({z['name']: z['inhalt'] for z in zeilen})
        if self.trocken or not zeilen:
            return [z['name'] for z in zeilen]
        for p in pakete(zeilen):
            self._anfrage('POST', '/schreiben', {'dateien': p})
        return [z['name'] for z in zeilen]
