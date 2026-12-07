# -*- coding: utf-8 -*-
"""FRED (Federal Reserve Bank of St. Louis), nur lesen. Reihen ohne Schlüssel über fredgraph.csv;
der Veröffentlichungskalender nur, wenn das optionale Secret FRED_API_KEY gesetzt ist."""
import csv
import datetime as dt
import io
import re

REIHE = re.compile(r'^[A-Z0-9_]{2,30}$')


def csv_lesen(text):
    """fredgraph.csv → [(datum, wert)], fehlende Werte («.») übersprungen."""
    out = []
    try:
        zeilen = list(csv.reader(io.StringIO(text or '')))
    except Exception:
        return out
    for z in zeilen[1:]:
        if len(z) >= 2 and re.match(r'^\d{4}-\d{2}-\d{2}$', z[0]):
            try:
                out.append((z[0], float(z[1])))
            except ValueError:
                continue
    return out


def reihe_zeile(eintrag, punkte, behalten=300):
    if not punkte:
        return None
    w = [p[1] for p in punkte]
    d = lambda n: round(w[-1] - w[-1 - n], 4) if len(w) > n else None
    return {'id': eintrag['id'], 'name': eintrag.get('name') or eintrag['id'], 'einheit': eintrag.get('einheit'),
            'datum': punkte[-1][0], 'wert': w[-1], 'vorher': w[-2] if len(w) > 1 else None,
            'd1': d(1), 'd20': d(20), 'd250': d(250),
            't': [p[0] for p in punkte[-behalten:]], 'w': w[-behalten:]}


def holen(netz, cfg, heute=None, pause=lambda s: None):
    heute = heute or dt.date.today()
    ab = (heute - dt.timedelta(days=3 * 366)).isoformat()
    reihen, fehler = [], 0
    for e in cfg.get('fred') or []:
        if not isinstance(e, dict) or not REIHE.match(str(e.get('id') or '')):
            continue
        try:
            text = netz.get_text('https://fred.stlouisfed.org/graph/fredgraph.csv', params={'id': e['id'], 'cosd': ab})
        except Exception:
            fehler += 1
            continue
        z = reihe_zeile(e, csv_lesen(text))
        if z:
            reihen.append(z)
        else:
            fehler += 1
        pause(0.3)
    return reihen, fehler


def kalender_lesen(j, text):
    """Antwort von fred/release/dates → Termine."""
    out = []
    for d in (j or {}).get('release_dates') or []:
        if isinstance(d, dict) and re.match(r'^\d{4}-\d{2}-\d{2}$', str(d.get('date') or '')):
            out.append({'datum': d['date'], 'art': 'Makro', 'text': text, 'quelle': 'FRED'})
    return out


def kalender(netz, cfg, schluessel, heute=None, tage=60):
    """Makrotermine der nächsten Wochen aus dem FRED-Veröffentlichungskalender (nur mit API-Schlüssel)."""
    if not schluessel:
        return None
    heute = heute or dt.date.today()
    out = []
    for e in cfg.get('fred_kalender') or []:
        if not isinstance(e, dict) or not isinstance(e.get('release'), int):
            continue
        try:
            j = netz.get_json('https://api.stlouisfed.org/fred/release/dates',
                              params={'release_id': e['release'], 'api_key': schluessel, 'file_type': 'json',
                                      'include_release_dates_with_no_data': 'true', 'sort_order': 'asc',
                                      'realtime_start': heute.isoformat(), 'realtime_end': (heute + dt.timedelta(days=tage)).isoformat()})
        except Exception:
            continue
        out += kalender_lesen(j, str(e.get('text') or 'Makrotermin')[:80])
    return out
