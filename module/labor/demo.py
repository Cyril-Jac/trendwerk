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


def alles(saat=11, n=1300):
    """Erfundene Eingaben für einen ganzen Lauf: Kurse, Körbe, Signale, Trades, Positionen, Journal."""
    rng = random.Random(saat)
    reihen, koerbe = kurse(n=n, koerbe=5, titel=8, saat=saat, drift_korb=[0.12, 0.04, 0.0, -0.03, 0.06], auswahl_bonus=0.12)
    sektoren = {f'Sektor {i + 1}': [] for i in range(4)}
    extra, _ = kurse(n=n, koerbe=4, titel=10, saat=saat + 1, drift_korb=[0.02], auswahl_bonus=0.05)
    for sym, r in extra.items():
        if sym != WELT:
            neu = 'S' + sym
            reihen[neu] = {**r, 'name': f'Firma {neu}'}
            sektoren[f'Sektor {ord(sym[0]) - 64}'].append(neu)
    tage = reihen[WELT]['d']
    heute = tage[-1]
    titel = [s for k in koerbe.values() for s in k]
    kurs = lambda sym, i: reihen[sym]['c'][i]
    # Signale: wöchentlich über gut ein Jahr, Schwarm mit Szenarien, Radar ohne
    signale = []
    for i in range(n - 290, n - 5, 5):
        for sym in rng.sample(titel, 6):
            k = kurs(sym, i)
            pg = rng.choice([20, 25, 30, 35, 40])
            ps = rng.choice([15, 20, 25, 30])
            signale.append({'datum': tage[i], 'quelle': 'schwarm', 'sym': sym, 'name': reihen[sym]['name'],
                            'signal': rng.choice(['Halten', 'Beobachten', 'Kein Einstieg', 'These pruefen']), 'erw': round(rng.uniform(-4, 9), 1), 'kurs': round(k, 2),
                            'p_gut': pg, 'k_gut': round(k * rng.uniform(1.15, 1.4), 2), 'p_mittel': 100 - pg - ps, 'k_mittel': round(k * rng.uniform(0.98, 1.08), 2),
                            'p_schlecht': ps, 'k_schlecht': round(k * rng.uniform(0.65, 0.88), 2)})
        for sym in rng.sample(titel, 8):
            signale.append({'datum': tage[i], 'quelle': 'radar', 'sym': sym, 'name': reihen[sym]['name'],
                            'signal': rng.choice(['Kandidat', 'Beobachten', 'Kein Einstieg']), 'kurs': round(kurs(sym, i), 2)})
    # Trades: 14 Positionen mit Käufen, Nachkäufen und Verkäufen
    trades, positionen = [], []
    for nr, sym in enumerate(rng.sample(titel, 14)):
        saxo = f'{sym}:xnas'
        i0 = rng.randrange(n - 600, n - 150)
        menge = rng.randrange(5, 40)
        t = lambda i, r, m: trades.append({'datum': tage[i], 'saxo': saxo, 'richtung': r, 'menge': m, 'kurs': round(kurs(sym, i), 2),
                                           'betrag_chf': round((-1 if r == 'K' else 1) * m * kurs(sym, i), 2), 'name': reihen[sym]['name']})
        t(i0, 'K', menge)
        if nr % 3 == 0:
            t(i0 + rng.randrange(30, 90), 'K', menge // 2 + 1)
        if nr < 9:
            bis = min(n - 1, i0 + rng.randrange(25, 400))
            t(bis, 'V', menge + (menge // 2 + 1 if nr % 3 == 0 else 0))
        else:
            thema = next(k for k, v in koerbe.items() if sym in v)
            positionen.append({'sym': sym, 'saxo': saxo, 'name': reihen[sym]['name'], 'cfd': nr == 13, 'fin_chf_jahr': 180.0 if nr == 13 else 0.0, 'seit': tage[i0], 'treiber': thema,
                               'wert_chf': round(menge * kurs(sym, n - 1) * 0.9)})
    trades.sort(key=lambda x: x['datum'])
    journal = []
    for nr, sym in enumerate(rng.sample(titel, 7)):
        i = n - 260 + nr * 38
        journal.append({'typ': 'journal', 'id': f'j-{1000 + nr}', 'datum': tage[i], 'sym': sym, 'name': reihen[sym]['name'],
                        'aktion': rng.choice(['gekauft', 'gehalten', 'nicht gekauft']), 'text': 'Erfundener Eintrag: Begründung des Entscheids in einem Satz.',
                        'kurs': round(kurs(sym, i), 2), 'erwartung_pct': rng.choice([-5, 5, 8, 12, 20]), 'horizont_tage': rng.choice([91, 182])})
    # Entscheid-Bilanz: frühere Ratschläge (teils befolgt) und die heutige Vorlage
    reihen['USDCHF=X'] = {'d': tage, 'c': [0.9 * math.exp(0.02 * math.sin(i / 60)) for i in range(n)], 'cur': 'CHF', 'name': 'USD in CHF (erfunden)'}
    gehalten = [p['sym'] for p in positionen]
    weg = [t['saxo'].split(':')[0] for t in trades if t['richtung'] == 'V']
    frei = [s for s in titel if s not in gehalten and s not in weg]
    def rat(i, sym, art, cfd=False, wert=1500.0, fin=0.0, befolgt=None):
        return {'id': f'{tage[i]}:{sym}:{art}', 'datum': tage[i], 'zuletzt': tage[min(n - 1, i + 15)], 'offen': False, 'zurueckgezogen': tage[min(n - 1, i + 16)],
                'sym': sym, 'name': reihen[sym]['name'], 'art': art, 'richtung': {'schliessen': -1, 'kaufen': 1}.get(art, 0), 'cfd': cfd,
                'vergleich': 'cash' if cfd else 'welt', 'cur': 'USD', 'wert_chf': wert, 'fin_chf_jahr': fin, 'kosten_chf': 12.0 if cfd else 6.0,
                'erw': 1.5, 'titel': f"{reihen[sym]['name']} {art}", 'grund': 'Erfundener Grund: Erwartung unter dem Markt.', 'befolgt_am': befolgt}
    raete_alt = [rat(n - 170, weg[0], 'schliessen', befolgt=tage[n - 168]), rat(n - 160, gehalten[0], 'schliessen'),
                 rat(n - 140, gehalten[-1], 'schliessen', cfd=True, wert=2400.0, fin=190.0), rat(n - 100, frei[0], 'kaufen', wert=1200.0),
                 rat(n - 60, weg[1], 'schliessen', befolgt=tage[n - 58]), rat(n - 25, gehalten[1], 'schliessen'), rat(n - 25, frei[1], 'pruefen')]
    for p in positionen:
        p['cur'] = 'USD'
    vorlage = {'stand': heute + 'T11:00:00+00:00', 'vorschlaege': [
        {'art': 'schliessen', 'sym': gehalten[-1], 'name': reihen[gehalten[-1]]['name'], 'cfd': True, 'kosten_chf': 11.0, 'erw': 2.0,
         'titel': 'CFD schliessen', 'grund': 'Erfundener Grund: Die Erwartung deckt die Finanzierung nicht.'},
        {'art': 'kaufen', 'sym': frei[2], 'name': reihen[frei[2]]['name'], 'betrag_chf': 1500, 'kosten_chf': 5.0, 'erw': 7.0,
         'titel': 'Kaufen', 'grund': 'Erfundener Grund: Kandidat mit Vorsprung.'}]}
    return {'heute': heute, 'reihen': reihen, 'universum': {'welt': WELT, 'kern': koerbe, 'breit': sektoren}, 'signale': signale, 'trades': trades,
            'positionen': positionen, 'kern': [], 'werte': {'min_position_chf': 1000, 'regeln_seit': tage[n - 200]},
            'ich': {j['id']: j for j in journal}, 'saxo_zu_yahoo': {p['saxo']: p['sym'] for p in positionen},
            'vorlage': vorlage, 'raete_alt': raete_alt}
