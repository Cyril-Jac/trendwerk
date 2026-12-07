# -*- coding: utf-8 -*-
"""Signal-Wertung: Was wurde aus den festgehaltenen Signalen nach 1, 3 und 6 Monaten, gemessen am Weltindex?
Dazu die Kalibrierung: Trafen Szenarien, denen 30 % gegeben wurden, auch in rund 30 % der Fälle ein?
Eingabe sind Zeilen wie in tw_signale / signal_verlauf.csv. Reine Funktionen."""
import csv
import io
import math

from . import kurse as K

HORIZONTE = {'1M': 30, '3M': 91, '6M': 182}
RICHTUNG = {  # +1: das Signal sagt «besser als der Markt», -1: «schlechter», 0: keine Richtung
    'Kandidat': 1, 'Kaufkandidat': 1, 'Halten': 1, 'Einsteigen': 1, 'Kaufen': 1,
    'Kein Einstieg': -1, 'These gebrochen': -1, 'Verkaufen': -1, 'Schliessen': -1, 'Schliessen bei Staerke': -1, 'Reduzieren': -1,
    'Beobachten': 0, 'These pruefen': 0, 'Halten mit Marke': 0}
SZENARIEN = ('gut', 'mittel', 'schlecht')
STUFEN = [(0, 20), (20, 35), (35, 50), (50, 70), (70, 101)]


def zahl(x):
    try:
        if x is None or x == '':
            return None
        return float(str(x).replace("'", '').replace(',', '.'))
    except (TypeError, ValueError):
        return None


def aus_csv(text):
    """signal_verlauf.csv (Strichpunkt-getrennt) in Zeilen umbauen."""
    out = []
    for r in csv.DictReader(io.StringIO(text or ''), delimiter=';'):
        if r.get('datum') and r.get('sym') and r.get('quelle'):
            z = {'datum': r['datum'][:10], 'quelle': r['quelle'], 'sym': r['sym'], 'name': r.get('name') or r['sym'], 'signal': r.get('signal') or ''}
            for f in ('erw', 'kurs', 'p_gut', 'k_gut', 'p_mittel', 'k_mittel', 'p_schlecht', 'k_schlecht'):
                z[f] = zahl(r.get(f))
            out.append(z)
    return out


def erste_je_serie(signale):
    """Wiederholt ein Lauf dasselbe Signal für denselben Titel, zählt nur das erste der Serie (sonst zählt ein Titel zehnmal)."""
    out, letzter = [], {}
    for s in sorted(signale, key=lambda s: (s['datum'], s['quelle'], s['sym'])):
        key = (s['quelle'], s['sym'])
        if letzter.get(key) != s.get('signal'):
            out.append(s)
        letzter[key] = s.get('signal')
    return out


def werten(signale, reihen, welt, heute):
    """Jedes Signal je Horizont gegen den Weltindex werten. Rückgabe Liste von Einträgen."""
    w = reihen.get(welt)
    out = []
    for s in erste_je_serie(signale):
        r = reihen.get(s['sym'])
        e = {'datum': s['datum'], 'quelle': s['quelle'], 'sym': s['sym'], 'name': s.get('name') or s['sym'], 'signal': s.get('signal') or '',
             'richtung': RICHTUNG.get(s.get('signal') or '', 0), 'h': {}}
        for h, tage in HORIZONTE.items():
            ziel = K.plus_tage(s['datum'], tage)
            if ziel > heute or not r or not w:
                e['h'][h] = {'faellig': ziel, 'offen': True} if ziel > heute else {'faellig': ziel, 'offen': False, 'fehlt': True}
                continue
            rs, rw = K.rendite(r, s['datum'], ziel), K.rendite(w, s['datum'], ziel)
            if rs is None or rw is None:
                e['h'][h] = {'faellig': ziel, 'offen': False, 'fehlt': True}
                continue
            ab = rs - rw
            treffer = None if e['richtung'] == 0 else (ab > 0) == (e['richtung'] > 0)
            e['h'][h] = {'faellig': ziel, 'offen': False, 'rendite': round(rs, 4), 'welt': round(rw, 4), 'abstand': round(ab, 4), 'treffer': treffer}
        out.append(e)
    return out


def summen(eintraege):
    """Trefferquote und mittlerer Abstand zum Weltindex je Quelle, Signal und Horizont."""
    gruppen = {}
    for e in eintraege:
        for key in ((e['quelle'], e['signal']), (e['quelle'], '*')):
            g = gruppen.setdefault(key, {'quelle': key[0], 'signal': key[1], 'richtung': e['richtung'] if key[1] != '*' else None, 'n': 0,
                                         'h': {h: {'n': 0, 'treffer': 0, 'gerichtet': 0, 'abstand': 0.0, 'offen': 0} for h in HORIZONTE}})
            g['n'] += 1
            for h, x in e['h'].items():
                z = g['h'][h]
                if x.get('offen'):
                    z['offen'] += 1
                elif 'abstand' in x:
                    z['n'] += 1
                    z['abstand'] += x['abstand'] * (e['richtung'] or 1 if key[1] == '*' else 1)
                    if x['treffer'] is not None:
                        z['gerichtet'] += 1
                        z['treffer'] += bool(x['treffer'])
    out = []
    for g in gruppen.values():
        for h, z in g['h'].items():
            z['trefferquote'] = round(z['treffer'] / z['gerichtet'], 3) if z['gerichtet'] else None
            z['abstand'] = round(z['abstand'] / z['n'], 4) if z['n'] else None
            # Unsicherheit der Trefferquote (ein Standardfehler): unter rund 30 Fällen sagt die Quote wenig
            z['unsicher'] = round(math.sqrt(0.25 / z['gerichtet']), 3) if z['gerichtet'] else None
        out.append(g)
    return sorted(out, key=lambda g: (g['quelle'], g['signal'] != '*', -g['n'], g['signal']))


def eingetroffen(kurs_spaeter, k_gut, k_mittel, k_schlecht):
    """Welches Szenario kam dem späteren Kurs am nächsten (im Verhältnis, nicht in Franken)?"""
    k = {'gut': k_gut, 'mittel': k_mittel, 'schlecht': k_schlecht}
    if not kurs_spaeter or kurs_spaeter <= 0 or any(not v or v <= 0 for v in k.values()):
        return None
    return min(SZENARIEN, key=lambda n: (abs(math.log(kurs_spaeter / k[n])), SZENARIEN.index(n)))


def kalibrierung(signale, reihen, heute, tage=HORIZONTE['6M']):
    """Szenario-Wahrscheinlichkeiten gegen das, was nach sechs Monaten eintraf.
    Der spätere Kurs wird über die Kursreihe auf die Währung und Stückelung des Signals umgerechnet (Signalkurs × Rendite)."""
    paare, faelle, naechste = [], [], None
    for s in erste_je_serie(signale):
        p = [s.get('p_' + n) for n in SZENARIEN]
        if any(x is None for x in p) or not s.get('kurs') or abs(sum(p) - 100) > 1.5:
            continue
        ziel = K.plus_tage(s['datum'], tage)
        if ziel > heute:
            naechste = min(naechste, ziel) if naechste else ziel
            continue
        r = K.rendite(reihen[s['sym']], s['datum'], ziel) if s['sym'] in reihen else None
        if r is None:
            continue
        spaeter = s['kurs'] * (1 + r)
        kam = eingetroffen(spaeter, s.get('k_gut'), s.get('k_mittel'), s.get('k_schlecht'))
        if not kam:
            continue
        faelle.append({'datum': s['datum'], 'sym': s['sym'], 'name': s.get('name') or s['sym'], 'kam': kam, 'p': {n: s['p_' + n] for n in SZENARIEN},
                       'kurs_spaeter': round(spaeter, 2), 'erw': s.get('erw'), 'rendite': round(r, 4)})
        for n in SZENARIEN:
            paare.append((s['p_' + n] / 100, 1.0 if n == kam else 0.0))
    stufen = []
    for a, b in STUFEN:
        xs = [(p, t) for p, t in paare if a <= p * 100 < b]
        stufen.append({'von': a, 'bis': min(b, 100), 'n': len(xs), 'gesagt': round(sum(p for p, _ in xs) / len(xs), 3) if xs else None,
                       'eingetroffen': round(sum(t for _, t in xs) / len(xs), 3) if xs else None})
    n = len(faelle)
    brier = sum((p - t) ** 2 for p, t in paare) / n if n else None                 # 0 = perfekt, 0.667 = würfeln mit je einem Drittel
    je = {s: {'gesagt': round(sum(f['p'][s] for f in faelle) / n / 100, 3), 'eingetroffen': round(sum(f['kam'] == s for f in faelle) / n, 3)} for s in SZENARIEN} if n else {}
    erw = [f for f in faelle if f['erw'] is not None]
    text = 'Noch kein Signal ist sechs Monate alt.' + (f' Die erste Kalibrierung kommt am {naechste[8:10]}.{naechste[5:7]}.{naechste[:4]}.' if naechste else '')
    if n:
        guete = 'besser als Würfeln' if brier < 0.6 else ('nicht besser als Würfeln' if brier > 0.7 else 'etwa wie Würfeln')
        text = (f'{n} Signale gewertet, Brier-Wert {brier:.2f} ({guete}; 0.67 entspricht je einem Drittel).'
                + (' Unter 30 Signalen ist das nur ein Zwischenstand.' if n < 30 else ''))
        if je and je['gut']['gesagt'] - je['gut']['eingetroffen'] > 0.10 and n >= 10:
            text += ' Das gute Szenario trat klar seltener ein als gesagt: Die Szenarien sind zu optimistisch.'
        elif je and je['schlecht']['gesagt'] - je['schlecht']['eingetroffen'] > 0.10 and n >= 10:
            text += ' Das schlechte Szenario trat klar seltener ein als gesagt: Die Szenarien sind zu vorsichtig.'
    return {'n': n, 'brier': round(brier, 3) if brier is not None else None, 'brier_wuerfeln': 0.667, 'stufen': stufen, 'szenarien': je,
            'erwartung_mittel': round(sum(f['erw'] for f in erw) / len(erw) / 100, 4) if erw else None,
            'rendite_mittel': round(sum(f['rendite'] for f in erw) / len(erw), 4) if erw else None,
            'naechste_faelligkeit': naechste, 'text': text, 'faelle': sorted(faelle, key=lambda f: f['datum'], reverse=True)[:60]}


def auswerten(signale, reihen, welt, heute):
    ein = werten(signale, reihen, welt, heute)
    offen = sorted({x['faellig'] for e in ein for x in e['h'].values() if x.get('offen')})
    return {'signale': len(ein), 'festgehalten': len(signale), 'seit': min((s['datum'] for s in signale), default=None), 'summen': summen(ein),
            'naechste_faelligkeit': offen[0] if offen else None,
            'eintraege': sorted(ein, key=lambda e: e['datum'], reverse=True)[:200],
            'kalibrierung': kalibrierung([s for s in signale if s.get('p_gut') is not None], reihen, heute),
            'hinweis': 'Treffer heisst: ein positives Signal lag nach dem Horizont über dem Weltindex, ein negatives darunter. Renditen in Handelswährung. '
                       'Wiederholt sich ein Signal von Lauf zu Lauf, zählt nur das erste.'}
