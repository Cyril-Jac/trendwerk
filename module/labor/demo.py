# -*- coding: utf-8 -*-
"""Erfundene Daten für Tests und die Vorschau der Oberfläche. Nichts davon ist echt: Symbole, Kurse, Trades und Einträge sind gewürfelt."""
import datetime as dt
import math
import random

WELT = 'WELT'


def handelstage(n, ende='2026-12-04'):
    tag, out = dt.date.fromisoformat(ende), []
    while len(out) < n:
        if tag.weekday() < 5:
            out.append(tag.isoformat())
        tag -= dt.timedelta(days=1)
    return out[::-1]


def kurse(n=1300, koerbe=4, titel=8, saat=1, drift_korb=None, auswahl_bonus=0.0):
    """Weltindex plus Körbe. drift_korb: Zusatzdrift pro Jahr je Korb; auswahl_bonus: Trendstärke der Einzeltitel
    (0 = die Regel kann nichts wissen, grösser = starke Titel bleiben stark)."""
    rng = random.Random(saat)
    tage = handelstage(n)
    welt, reihen, kb = [100.0], {}, {}
    markt = [rng.gauss(0.07 / 252, 0.15 / math.sqrt(252)) for _ in range(n - 1)]
    for r in markt:
        welt.append(welt[-1] * math.exp(r))
    reihen[WELT] = {'d': tage, 'c': welt, 'cur': 'USD', 'name': 'Weltindex (erfunden)'}
    for k in range(koerbe):
        name = f'Korb {chr(65 + k)}'
        zusatz = (drift_korb or [0.0] * koerbe)[k % len(drift_korb or [0.0])]
        faktor = [rng.gauss(zusatz / 252, 0.12 / math.sqrt(252)) for _ in range(n - 1)]
        kb[name] = []
        for t in range(titel):
            sym = f'{chr(65 + k)}{t + 1:02d}'
            eigen = rng.gauss(0, auswahl_bonus)       # dauerhafte Stärke oder Schwäche des Titels
            c = [rng.uniform(20, 200)]
            for i in range(n - 1):
                c.append(c[-1] * math.exp(markt[i] + faktor[i] + eigen / 252 + rng.gauss(0, 0.22 / math.sqrt(252))))
            reihen[sym] = {'d': tage, 'c': c, 'cur': 'USD', 'name': f'Firma {sym}'}
            kb[name].append(sym)
    return reihen, kb
