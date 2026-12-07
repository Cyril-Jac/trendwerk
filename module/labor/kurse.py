# -*- coding: utf-8 -*-
"""Kursreihen (Yahoo, nur lesen) und kleine Helfer für Reihen.
Eine Reihe ist {'d': [JJJJ-MM-TT, ...], 'c': [Schlusskurs, ...], 'cur': 'USD', 'name': '...'} mit aufsteigenden Tagen."""
import bisect
import datetime as dt
import time
from concurrent.futures import ThreadPoolExecutor

KOPF = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36'}
# Saxo-Börsenkürzel → Yahoo-Endung (für die Trades; Ausnahmen kommen zur Laufzeit aus dem Depot)
BOERSE = {'xnas': '', 'xnys': '', 'bats': '', 'arcx': '', 'xase': '', 'xetr': '.DE', 'xams': '.AS', 'xpar': '.PA', 'xlon': '.L', 'xmil': '.MI',
          'xswx': '.SW', 'xvtx': '.SW', 'xtse': '.TO', 'xhkg': '.HK', 'xtks': '.T', 'xcse': '.CO', 'xsto': '.ST', 'xosl': '.OL', 'xmce': '.MC',
          'xbru': '.BR', 'xhel': '.HE', 'xwbo': '.VI', 'xasx': '.AX'}


def aus_yahoo(res):
    """Antwort von Yahoo (chart.result[0]) in eine Reihe umbauen. Tage ohne Kurs fallen weg, doppelte Tage: der letzte gilt."""
    q = res['indicators']['quote'][0]['close']
    tage = {}
    for t, c in zip(res.get('timestamp') or [], q or []):
        if c is not None and c > 0:
            tage[dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()] = float(c)
    d = sorted(tage)
    meta = res.get('meta') or {}
    return {'d': d, 'c': [tage[x] for x in d], 'cur': meta.get('currency'), 'name': meta.get('shortName') or meta.get('symbol')}


def chart(sym, spanne='5y', versuche=4):
    """Tagesschlusskurse eines Titels oder None."""
    import requests
    for i in range(versuche):
        try:
            r = requests.get(f'https://query{1 + i % 2}.finance.yahoo.com/v8/finance/chart/{sym}',
                             params={'range': spanne, 'interval': '1d'}, headers=KOPF, timeout=30)
            if r.status_code == 404:
                return None
            reihe = aus_yahoo(r.json()['chart']['result'][0])
            return reihe if reihe['d'] else None
        except Exception:
            time.sleep(1.5 * (i + 1))
    return None


def laden(symbole, spanne='5y', arbeiter=6, holen=chart):
    """Viele Reihen parallel. Rückgabe {sym: reihe} nur für Titel mit Daten."""
    symbole = sorted(set(s for s in symbole if s))
    with ThreadPoolExecutor(arbeiter) as ex:
        roh = dict(zip(symbole, ex.map(lambda s: holen(s, spanne), symbole)))
    return {s: r for s, r in roh.items() if r and r.get('d')}


def yahoo_symbol(saxo, ausnahmen=None):
    """Saxo-Symbol «ASML:xams» → Yahoo «ASML.AS». Unbekannte Börsen (z. B. Derivate) → None."""
    ausnahmen = ausnahmen or {}
    if saxo in ausnahmen:
        return ausnahmen[saxo]
    if not saxo or ':' not in saxo or '/' in saxo:
        return None
    kopf, boerse = saxo.rsplit(':', 1)
    endung = BOERSE.get(boerse.lower())
    if endung is None:
        return None
    kopf = kopf.strip().upper()
    if endung == '.HK' and kopf.isdigit():
        kopf = kopf.zfill(4)
    return kopf + endung


def index_am(reihe, tag):
    """Index des letzten Handelstags am oder vor «tag» (JJJJ-MM-TT), sonst -1."""
    return bisect.bisect_right(reihe['d'], str(tag)[:10]) - 1


def kurs_am(reihe, tag):
    i = index_am(reihe, tag)
    return reihe['c'][i] if i >= 0 else None


def rendite(reihe, von, bis):
    """Rendite zwischen zwei Tagen (jeweils letzter Kurs am oder vor dem Tag) oder None."""
    a, b = kurs_am(reihe, von), kurs_am(reihe, bis)
    return b / a - 1 if a and b else None


def plus_tage(tag, n):
    return (dt.date.fromisoformat(str(tag)[:10]) + dt.timedelta(days=n)).isoformat()


def tage_zwischen(a, b):
    return (dt.date.fromisoformat(str(b)[:10]) - dt.date.fromisoformat(str(a)[:10])).days
