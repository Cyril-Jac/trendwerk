# -*- coding: utf-8 -*-
"""Netzzugriff der Pipeline: nur lesen, mit Wiederholung und Pause. In Tests durch ein Attrappen-Netz ersetzt."""
import os
import time

# Gleiche Kennung wie Labor und Risiko-Labor, die von GitHub Actions aus Kurse bekommen; mit der Linux-Kennung lehnte Yahoo ab (07.12.2026).
AGENT = os.environ.get('TW_AGENT') or 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'
MAX_BYTES = 8_000_000


class NetzFehler(Exception):
    pass


class Netz:
    """Kleine Hülle um requests. get_text/get_json liefern None bei 404 und werfen NetzFehler nach den Versuchen."""

    def __init__(self, versuche=3, pause=1.5, zeit=30):
        import requests
        self.s = requests.Session()
        self.s.headers.update({'User-Agent': AGENT, 'Accept': '*/*'})
        self.versuche, self.pause, self.zeit = versuche, pause, zeit
        self.frist = None   # time.monotonic()-Zeitpunkt, ab dem keine Anfrage mehr startet (Zeitbudget des Teils, setzt lauf.lauf)

    def rest(self):
        return None if self.frist is None else self.frist - time.monotonic()

    def get_text(self, url, params=None, headers=None):
        letzter = ''
        for i in range(self.versuche):
            rest = self.rest()
            if rest is not None and rest <= 0:
                raise NetzFehler('Zeitbudget des Teils aufgebraucht')
            try:
                r = self.s.get(url, params=params, headers=headers, timeout=self.zeit if rest is None else max(3.0, min(self.zeit, rest)), stream=True)
                if r.status_code == 404:
                    return None
                if r.status_code == 200:
                    roh = r.raw.read(MAX_BYTES + 1, decode_content=True)
                    if len(roh) > MAX_BYTES:
                        raise NetzFehler('Antwort zu gross')
                    return roh.decode(r.encoding or 'utf-8', errors='replace')
                letzter = f'HTTP {r.status_code}'
                if r.status_code in (400, 401, 403) and i >= 1:
                    break
            except NetzFehler:
                raise
            except Exception as e:   # Zeitüberschreitung, Verbindung
                letzter = type(e).__name__
            time.sleep(self.pause * (i + 1))
        raise NetzFehler(f'{letzter} bei {url.split("?")[0][:120]}')

    def get_json(self, url, params=None, headers=None):
        import json
        t = self.get_text(url, params=params, headers=headers)
        if t is None:
            return None
        try:
            return json.loads(t)
        except Exception:
            raise NetzFehler(f'kein JSON von {url.split("?")[0][:120]}')
