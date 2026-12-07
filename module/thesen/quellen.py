# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen»: Daten holen (nur lesen) und Ergebnisse ins Gedächtnis schreiben.

  Gedächtnis   Edge Function «trendwerk» (GET /datei, POST /schreiben), Schlüssel aus der Umgebung (TRENDWERK_KEY oder TW_KEY)
  Kurse        Yahoo Finance, Tagesschlusskurse
  Märkte       Polymarket gamma-api, nur lesen; Rückfall: prognosemaerkte_verlauf.csv aus dem Gedächtnis
Der Schlüssel steht nie in einer Datei oder Ausgabe. Für Tests lässt sich der Abruf (`hole`) ersetzen."""
import csv
import datetime as dt
import io
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

URL = os.environ.get('TW_URL') or 'https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk'
KOPF = {'User-Agent': 'Mozilla/5.0 (Trendwerk Thesen-Pruefer; nur lesen)', 'Accept': 'application/json'}


def schluessel():
    return (os.environ.get('TRENDWERK_KEY') or os.environ.get('TW_KEY') or '').strip()


def hole(url, kopf=None, daten=None, zeit=60):
    """HTTP-Abruf. Rückgabe (status, text). Netzfehler → (0, Meldung)."""
    req = urllib.request.Request(url, data=daten, headers={**KOPF, **(kopf or {})}, method='POST' if daten is not None else 'GET')
    try:
        with urllib.request.urlopen(req, timeout=zeit) as r:
            return r.status, r.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode('utf-8', 'replace')[:300]
    except Exception as e:                      # Netz, Zeitüberschreitung
        return 0, type(e).__name__


class Gedaechtnis:
    def __init__(self, key=None, url=URL, hole=hole):
        self.key, self.url, self.hole = key if key is not None else schluessel(), url, hole

    def _kopf(self):
        return {'x-cockpit-key': self.key, 'Authorization': 'Bearer ' + self.key, 'Content-Type': 'application/json'}

    def datei(self, name):
        """Inhalt einer Laufdatei (JSON-Wert oder Text) oder None, wenn es sie nicht gibt oder sie leer ist."""
        status, text = self.hole(f'{self.url}/datei?name={urllib.parse.quote(name)}', self._kopf())
        if status == 404:
            return None
        if status != 200:
            raise RuntimeError(f'Gedächtnis: {name} nicht lesbar (HTTP {status})')
        inhalt = json.loads(text).get('inhalt')
        return None if inhalt in ('', None) else inhalt

    def schreiben(self, dateien, lauf='thesen-pruefer'):
        zeilen = []
        for name, inhalt in dateien.items():
            roh = inhalt if isinstance(inhalt, str) else json.dumps(inhalt, ensure_ascii=False)
            zeilen.append({'name': name, 'inhalt': inhalt, 'groesse': len(roh.encode('utf-8')), 'lauf': lauf,
                           'stand': (inhalt.get('stand') if isinstance(inhalt, dict) else None)})
        status, text = self.hole(self.url + '/schreiben', self._kopf(), json.dumps({'dateien': zeilen}, ensure_ascii=False).encode('utf-8'), 90)
        if status != 200:
            raise RuntimeError(f'Gedächtnis: Schreiben gescheitert (HTTP {status})')
        return json.loads(text)


def yahoo_kurse(sym, spanne='1y', hole=hole, versuche=3):
    """Tagesschlusskurse [[JJJJ-MM-TT, schluss], …] oder []."""
    for i in range(versuche):
        status, text = hole(f'https://query{1 + i % 2}.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range={spanne}&interval=1d')
        if status == 404:
            return []
        if status == 200:
            try:
                res = json.loads(text)['chart']['result'][0]
                c = res['indicators']['quote'][0]['close']
                return [[dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat(), round(float(x), 4)] for t, x in zip(res['timestamp'], c) if x is not None]
            except Exception:
                pass
        time.sleep(1.5 * (i + 1) if hole.__module__ == __name__ else 0)
    return []


def polymarket_ja(slug, hole=hole):
    """Ja-Wahrscheinlichkeit eines Marktes (0 bis 1) oder None. Nur lesen."""
    status, text = hole('https://gamma-api.polymarket.com/markets?slug=' + urllib.parse.quote(slug))
    if status != 200:
        return None
    try:
        m = json.loads(text)[0]
        preise = json.loads(m.get('outcomePrices') or '[]')
        namen = [str(n).lower() for n in json.loads(m.get('outcomes') or '["Yes","No"]')]
        return round(float(preise[namen.index('yes') if 'yes' in namen else 0]), 4)
    except Exception:
        return None


def maerkte_aus_verlauf(text):
    """Letzter Stand je Slug aus prognosemaerkte_verlauf.csv (datum,slug,ja)."""
    out = {}
    for r in csv.DictReader(io.StringIO(text or '')):
        try:
            if r['datum'] >= out.get(r['slug'], ('', 0))[0]:
                out[r['slug']] = (r['datum'], float(r['ja']))
        except Exception:
            continue
    return {k: v[1] for k, v in out.items()}


def bedarf(bestaende):
    """Welche Kurse und Märkte die Thesen brauchen: (symbole, slugs)."""
    syms, slugs = set(), set()
    for b in bestaende:
        for sym, e in ((b or {}).get('thesen') or {}).items():
            t = (e or {}).get('aktuell') or {}
            for k in t.get('kriterien') or []:
                q = str((k or {}).get('quelle') or '')
                if k.get('typ') == 'kurs':
                    syms.add(q.split(':', 1)[-1] or sym)
                if k.get('typ') == 'markt':
                    slugs.add(q.split(':', 1)[-1])
            for m in t.get('maerkte') or []:
                if (m or {}).get('slug'):
                    slugs.add(m['slug'])
    return sorted(s for s in syms if s), sorted(s for s in slugs if s)


def sammle(bestaende, g, heute, stand_alt=None, hole=hole):
    """Baut das `daten`-Objekt für den Prüfer aus Gedächtnis, Yahoo und Polymarket. Rückgabe (daten, frei_ab, hinweise)."""
    hinweise = []
    def datei(name):
        try:
            return g.datei(name)
        except Exception as e:
            hinweise.append(str(e))
            return None
    syms, slugs = bedarf(bestaende)
    kurse = {s: yahoo_kurse(s, hole=hole) for s in syms}
    ohne = [s for s, r in kurse.items() if not r]
    if ohne:
        hinweise.append('Kein Kurs für: ' + ', '.join(ohne))
    verlauf = datei('prognosemaerkte_verlauf.csv')
    alt = maerkte_aus_verlauf(verlauf if isinstance(verlauf, str) else '')
    maerkte = {}
    for s in slugs:
        ja = polymarket_ja(s, hole=hole)
        if ja is None:
            ja = alt.get(s)
        if ja is None:
            hinweise.append(f'Prognosemarkt nicht lesbar: {s}')
        else:
            maerkte[s] = ja
    data = datei('data.json') or {}
    data = data if isinstance(data, dict) else {}
    termine = datei('zahlen_termine.json') or {}
    zahlen = {}
    gemerkt = (stand_alt or {}).get('zahlen') or {}
    for sym in {s for b in bestaende for s in ((b or {}).get('thesen') or {})}:
        z = {'naechste': ((termine.get(sym) or {}).get('naechste') if isinstance(termine, dict) else None)}
        alt_n = gemerkt.get(sym)
        if alt_n and alt_n <= heute:          # der Termin, den der letzte Lauf als «nächsten» kannte, ist vorbei
            z['letzte'] = alt_n
        zahlen[sym] = z
    checks = {}
    zc = datei('zahlencheck.json') or {}
    for c in (zc.get('checks') if isinstance(zc, dict) else None) or []:
        if isinstance(c, dict) and c.get('sym'):
            checks.setdefault(c['sym'], []).append(c)
    for b in bestaende:
        for sym, liste in ((b or {}).get('checks') or {}).items():
            checks.setdefault(sym, []).extend(c for c in liste if isinstance(c, dict))
    frei = {p.get('sym'): p.get('frei_ab') for p in ((data.get('depot') or {}).get('positionen') or []) if isinstance(p, dict) and p.get('frei_ab')}
    daten = {'kurse': kurse, 'maerkte': maerkte, 'kennzahlen': data.get('kennzahlen') or {}, 'zahlen': zahlen, 'checks': checks}
    return daten, frei, hinweise
