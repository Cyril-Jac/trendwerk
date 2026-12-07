# -*- coding: utf-8 -*-
"""Kennzahlen aus Kursreihen (reine Funktionen)."""
import math


def rendite(c, n):
    if len(c) <= n or not c[-1 - n]:
        return None
    return round(c[-1] / c[-1 - n] - 1, 5)


def vola(c, fenster=126):
    """Jahres-Schwankung aus Tagesrenditen (log), None bei zu wenig Daten."""
    r = [math.log(b / a) for a, b in zip(c[-fenster - 1:-1], c[-fenster:]) if a and b and a > 0 and b > 0]
    if len(r) < 20:
        return None
    m = sum(r) / len(r)
    return round(math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1)) * math.sqrt(252), 4)


def max_rueckgang(c):
    hoch, tief = None, 0.0
    for x in c:
        if hoch is None or x > hoch:
            hoch = x
        if hoch:
            tief = min(tief, x / hoch - 1)
    return round(tief, 5) if c else None


def kennzahlen(t, c):
    """t: Tage (JJJJ-MM-TT), c: Schlusskurse, gleich lang. Rückgabe: Kennzahlen des letzten Tages."""
    if not c:
        return None
    jahr = c[-252:]
    hoch, tief = max(jahr), min(jahr)
    return {'kurs': round(c[-1], 6), 'tag': t[-1] if t else None,
            'r1t': rendite(c, 1), 'r5t': rendite(c, 5), 'r1m': rendite(c, 21), 'r3m': rendite(c, 63),
            'r6m': rendite(c, 126), 'r1j': rendite(c, 252), 'vol': vola(c),
            'hoch52': round(hoch, 6), 'tief52': round(tief, 6), 'vom_hoch': round(c[-1] / hoch - 1, 5) if hoch else None,
            'neues_hoch': len(jahr) >= 60 and c[-1] >= hoch, 'neues_tief': len(jahr) >= 60 and c[-1] <= tief,
            'rueckgang_1j': max_rueckgang(jahr), 'tage': len(c)}
