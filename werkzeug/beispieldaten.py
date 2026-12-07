# -*- coding: utf-8 -*-
"""Erfundene, aber vollständige Beispieldaten für die Oberfläche von Trendwerk (alle Laufdateien der App plus Module).
Gebraucht für die Vorschau im Testmodus (index.html?test auf localhost) und für Bildschirm-Prüfungen der Oberfläche.
Alle Titel, Kurse, Beträge und Texte sind erfunden (Symbole enden auf «.X»). Nichts davon stammt aus echten Daten.
Aufruf aus dem Stamm des Repos:  python3 werkzeug/beispieldaten.py <ordner>   (z. B. /tmp/vorschau/testdaten)"""
import datetime as dt
import json
import math
import random
import sys
from pathlib import Path

HEUTE = dt.date(2026, 12, 7)
R = random.Random(42)

THEMEN = [
    ('KI-Halbleiter', 'Rechenzentren bauen aus, Chips bleiben knapp', True, [
        ('CHIPA.X', 'Chipwerk Alpha', 'USD', 212.0), ('CHIPB.X', 'Belichter Beta', 'EUR', 655.0), ('CHIPC.X', 'Speicher Gamma', 'USD', 94.0),
        ('CHIPD.X', 'Packaging Delta', 'USD', 48.0), ('CHIPZ.X', 'Zockerchip', 'USD', 11.5)]),
    ('Strom und Netze', 'Netzausbau für Rechenzentren und Wärmepumpen', True, [
        ('NETZA.X', 'Trafo Nord', 'EUR', 57.0), ('NETZB.X', 'Kabel Süd', 'CHF', 124.0), ('NETZC.X', 'Turbine West', 'SEK', 318.0), ('NETZD.X', 'Leitwerk Ost', 'USD', 76.0)]),
    ('Rüstung Europa', 'Budgets steigen, Aufträge reichen Jahre', False, [
        ('WEHRA.X', 'Panzerbau Eins', 'EUR', 910.0), ('WEHRB.X', 'Radar Zwei', 'EUR', 71.0), ('WEHRC.X', 'Sensorik Drei', 'SEK', 205.0)]),
    ('Kernkraft', 'Strombedarf wächst, neue Reaktoren geplant', True, [
        ('URANA.X', 'Uranmine Polar', 'CAD', 98.0), ('URANB.X', 'Brennstab Werk', 'USD', 33.0), ('URANC.X', 'Reaktor Modul', 'USD', 21.0)]),
    ('Seltene Erden', 'Westliche Lieferketten ohne China', True, [
        ('ERDEA.X', 'Magnetmetall', 'CAD', 14.2), ('ERDEB.X', 'Raffinerie Nordkap', 'EUR', 8.6), ('ERDEC.X', 'Lanthan Werke', 'USD', 26.0)]),
    ('Raumfahrt', 'Satelliten-Internet und Startkapazität', False, [
        ('ORBIA.X', 'Orbitfunk', 'USD', 41.0), ('ORBIB.X', 'Startrampe Eins', 'USD', 17.0)]),
    ('Abnehmmittel', 'Neue Wirkstoffe, wachsender Markt', False, [
        ('PHARA.X', 'Peptid Pharma', 'USD', 610.0), ('PHARB.X', 'Nordisk Medika', 'EUR', 52.0)]),
    ('Streaming und Werbung', 'Werbe-Abos und Sport-Rechte', True, [
        ('STRMA.X', 'Filmstrom', 'USD', 98.0), ('STRMB.X', 'Kanal Plus Zwei', 'EUR', 22.0)]),
]
FX = {'CHF': 1.0, 'EUR': 0.935, 'USD': 0.852, 'CAD': 0.611, 'SEK': 0.083, 'GBP': 1.09, 'GBp': 0.0109, 'DKK': 0.125, 'NOK': 0.079, 'AUD': 0.56, 'JPY': 0.0057, 'KRW': 0.00061}
# Depot: Symbol, Stück, Einstand, Kaufdatum, CFD, Kaufgrund (erfunden)
DEPOT = [
    ('CHIPA.X', 9, 168.0, '2026-03-14', False, 'Panikverkauf im Frühling, Unternehmenswert unverändert'),
    ('CHIPB.X', 2, 702.0, '2026-06-20', False, 'Zu stark gefallen, Kontra-Kauf'),
    ('NETZB.X', 12, 101.0, '2026-02-10', False, 'Netzausbau für Rechenzentren'),
    ('URANA.X', 22, 104.0, '2026-05-04', True, 'Kernkraft als Antwort auf Strombedarf'),
    ('WEHRC.X', 14, 228.0, '2026-04-22', True, 'Sensorik für neue Kriegsführung'),
    ('ERDEA.X', 70, 12.1, '2026-08-11', False, 'Westliche Raffinerien für seltene Erden'),
    ('ORBIA.X', 30, 35.0, '2026-07-01', False, 'Bewusste Wette auf Satelliten-Internet'),
    ('PHARB.X', 18, 61.0, '2026-09-15', False, 'Wachsender Markt für Abnehmmittel'),
    ('STRMA.X', 6, 104.0, '2026-10-02', False, 'Werbe-Abo treibt den Umsatz'),
]
SIGNALE = ['Kaufkandidat', 'Halten', 'Halten', 'These pruefen', 'Verkaufen']


def tag(n):
    return (HEUTE - dt.timedelta(days=n)).isoformat()


def spark(kurs, mom, n=36):
    werte, x = [], kurs / (1 + mom)
    for i in range(n):
        x *= 1 + (mom / n) + R.gauss(0, 0.018)
        werte.append(round(x, 2))
    f = kurs / werte[-1]
    return [round(w * f, 2) for w in werte]


def alle_titel():
    for name, treiber, wind, liste in THEMEN:
        for sym, tn, cur, kurs in liste:
            yield name, sym, tn, cur, kurs


def daten():
    themen, basis, kennzahlen, kurse = [], {}, {}, {}
    for name, treiber, wind, liste in THEMEN:
        tl = []
        for sym, tn, cur, kurs in liste:
            mom = round(R.uniform(-0.25, 0.65) + (0.12 if wind else -0.05), 3)
            sig = 'Kandidat' if wind and mom > 0.35 else ('Beobachten' if mom > 0.05 else 'Kein Signal')
            tl.append({'sym': sym, 'name': tn, 'cur': cur, 'kurs': kurs, 'mom': mom, 'r6m': round(mom * 0.7, 3), 'r1m': round(R.uniform(-0.08, 0.12), 3),
                       'vom_hoch': round(-abs(R.uniform(0, 0.28)), 3), 'vol': round(R.uniform(0.22, 0.75), 2), 'rwoche': round(R.uniform(-0.06, 0.07), 3),
                       'r1t': round(R.uniform(-0.03, 0.03), 4), 'r5t': round(R.uniform(-0.05, 0.06), 3), 'signal': sig,
                       'pruef': {'Thema mit Rueckenwind': wind, 'Bestes Drittel im Thema': mom > 0.3, 'Hoechstens 20 % unter 52-Wochen-Hoch': True, 'Keine Lotterie-Aktie': kurs > 12},
                       'spark': spark(kurs, mom), 'im_depot': any(sym == d[0] for d in DEPOT)})
            e = round(R.uniform(-3, 9), 1)
            basis[sym] = {'e': e, 'alpha': round(e - 3.5, 1), 'note': round(R.uniform(-1, 1), 2),
                          'teile': {'trend': round(R.uniform(-1, 1), 2), 'revision': round(R.uniform(-1, 1), 2), 'ueberraschung': round(R.uniform(-1, 1), 2),
                                    'wachstum': round(R.uniform(-1, 1), 2), 'bewertung': round(R.uniform(-1, 1), 2)}, 'daten': 5, 'lotterie': kurs < 12}
            kennzahlen[sym] = {'zahlen_naechste': tag(-R.randint(8, 80)), 'zahlen_geschaetzt': R.random() < 0.4, 'rev30': round(R.uniform(-0.05, 0.06), 3),
                               'rev90': round(R.uniform(-0.1, 0.12), 3), 'rauf30': R.randint(0, 9), 'runter30': R.randint(0, 6),
                               'ueberraschung': [round(R.uniform(-0.1, 0.15), 3) for _ in range(4)], 'umsatz_wachstum': round(R.uniform(-0.05, 0.4), 3),
                               'kgv_erwartet': round(R.uniform(9, 45), 1), 'kursziel': round(kurs * R.uniform(0.9, 1.35), 1), 'analysten': R.randint(4, 38)}
            kurse[sym] = {'kurs': kurs, 'cur': cur, 'tag': tag(3)}
        themen.append({'name': name, 'treiber': treiber, 'mom': round(sum(t['mom'] for t in tl) / len(tl), 3), 'rueckenwind': wind, 'titel': tl,
                       'woche': round(R.uniform(-0.04, 0.05), 3), 'neu': False, 'hype': None})
    preis = {sym: (tn, cur, kurs, th) for th, sym, tn, cur, kurs in alle_titel()}
    pos, zustand, bruch, spanne, pm = [], {}, {}, {}, {}
    for i, (sym, stueck, ein, seit, cfd, grund) in enumerate(DEPOT):
        tn, cur, kurs, th = preis[sym]
        fx = FX[cur]
        wert = stueck * kurs * fx
        gv = stueck * (kurs - ein) * fx
        tage = (HEUTE - dt.date.fromisoformat(seit)).days
        frei = (dt.date.fromisoformat(seit) + dt.timedelta(days=183)).isoformat()
        t = next(x for x in themen if x['name'] == th)['titel']
        tt = next(x for x in t if x['sym'] == sym)
        r1t, rwoche = tt['r1t'], tt['rwoche']
        fin = round(wert * 0.065) if cfd else 0
        signal = SIGNALE[i % len(SIGNALE)]
        ampel = 'krit' if signal == 'Verkaufen' else ('warn' if signal == 'These pruefen' or wert < 1000 else 'ok')
        hinweise = []
        if wert < 1000:
            hinweise.append(['warn', 'Unter 1000 Franken: Regel des Topfs (mindestens 1000 Franken pro Position) verletzt'])
        if cfd:
            hinweise.append(['krit' if signal == 'Verkaufen' else 'warn', f'CFD kostet rund CHF {fin} Zins pro Jahr'])
        pos.append({'sym': sym, 'name': tn, 'stueck': stueck, 'einstand': ein, 'seit': seit, 'cfd': cfd, 'treiber': th, 'pruef': 'Quartalszahlen' if i % 3 == 0 else '',
                    'kaufgrund': grund, 'kurs_saxo': kurs, 'cur': cur, 'kurs': kurs, 'wert_chf': round(wert), 'gv_chf': round(gv), 'gv_pct': round(kurs / ein - 1, 4),
                    'eigen_chf': round(wert * (0.2 if cfd else 1)), 'tage': tage, 'frei_ab': frei, 'vom_hoch': tt['vom_hoch'], 'mom': tt['mom'], 'spark': tt['spark'],
                    'fin_chf_jahr': fin, 'fin_chf_tag': round(fin / 365), 'fx': fx, 'vol': tt['vol'], 'rwoche': rwoche, 'r1t': r1t, 'r1m': tt['r1m'],
                    'woche_chf': round(wert * rwoche), 'tag_chf': round(wert * r1t), 'kurs_tag': tag(3), 'p_plus_12m': None, 'prueftermin': tag(-R.randint(10, 70)),
                    'prueftermin_geschaetzt': R.random() < 0.5, 'gewicht': 0.0, 'hinweise': hinweise, 'ampel': ampel})
        erw = round(R.uniform(-4, 9), 1)
        zustand[sym] = {'signal': signal, 'stand': tag(1), 'seit': tag(R.randint(2, 40)), 'erw': erw, 'x': round(erw - 3.5, 1)}
        bruch[sym] = [{'id': f'{sym}-k', 'typ': 'kurs', 'text': f'Kurs unter {round(kurs * 0.8, 1)} {cur}', 'wert': round(kurs * 0.8), 'ist': kurs, 'status': 'ok',
                       'abstand': -0.2, 'geprueft': None, 'beleg': None, 'seit': tag(30)},
                      {'id': f'{sym}-z', 'typ': 'zahlen', 'text': 'Umsatzwachstum unter 5 % im nächsten Quartal', 'wert': 5, 'ist': 9.0, 'status': 'ok', 'abstand': 0.4,
                       'geprueft': None, 'beleg': None, 'seit': tag(30)}]
        spanne[sym] = {'sigma6': round(tt['vol'] / math.sqrt(2), 3), 'gut': 0.35, 'schlecht': -0.3, 'eng_unten': False, 'eng_oben': False}
        pm[sym] = {'delta': round(R.uniform(-1.5, 1.5), 1), 'teile': [{'ereignis': 'Zölle auf Halbleiter', 'slug': 'zoelle', 'frage': 'Neue Zölle bis März?', 'ende': tag(-90),
                                                                         'markt_basis': 0.3, 'markt_jetzt': 0.42, 'richtung': -1, 'modus': 'p', 'p_basis': 30, 'p_jetzt': 42.0,
                                                                         'wirkung_pct': -8, 'delta': -1.0}]}
    wert = sum(p['wert_chf'] for p in pos)
    eigen = sum(p['eigen_chf'] for p in pos) + 2400
    for p in pos:
        p['gewicht'] = round(p['wert_chf'] / wert, 3)
    woche_chf = sum(p['woche_chf'] for p in pos)
    tag_chf = sum(p['tag_chf'] for p in pos)
    gv = [{'d': tag(7 * (50 - i)), 'chf': round(-900 + i * 55 + R.gauss(0, 260)), 'n': 9} for i in range(51)]
    alle = [t for th in themen for t in th['titel']]
    sortiert = sorted(alle, key=lambda t: t['rwoche'])
    syms = [p['sym'] for p in pos]
    n = len(syms)
    corr = [[1.0 if a == b else round(R.uniform(0.05, 0.75), 2) for b in range(n)] for a in range(n)]
    return {
        'stand': f'{tag(0)}T07:15:00+00:00', 'markt_mom': 0.11, 'fx': FX,
        'kosten': {'kommission': 0.0008, 'min': {'CHF': 3, 'USD': 1, 'EUR': 3}, 'min_sonst_chf': 5, 'fx': 0.0025, 'stempel_ausland': 0.0015, 'stempel_inland': 0.00075},
        'basis_meta': {'a': 3.4, 'drift': 3.5, 'puffer': 2, 'lotterie': {'vol': 0.8, 'abzug': 1.5}, 'h': 3.0, 'w_basis': 0.5, 'w_alt': 0.5, 'w_faktor': 1.0,
                       'w_text': 'Grundmodell und Schwarm zählen je zur Hälfte', 'gewichte': {'trend': 0.35, 'revision': 0.2, 'ueberraschung': 0.15, 'wachstum': 0.15, 'bewertung': 0.15},
                       'rueckrechnung': {'top10_6m': 0.09, 'welt_6m': 0.05, 'stichtage': 19, 'besser_als_welt': 0.63, 'von': '2024-12-01', 'bis': '2026-06-01'}, 'stand': tag(0)},
        'themen': themen, 'kennzahlen': kennzahlen, 'basis': basis, 'zustand': zustand, 'pm_wirkung': pm, 'spanne': spanne, 'kurse': kurse,
        'datenpruefung': {'geprueft': len(alle), 'gegen_saxo': n, 'warnungen': [], 'ok': True},
        'kern': {'name': 'Weltindex-ETF (Kern)', 'sym': 'KERN.X', 'wert_chf': 18400.0, 'gv_chf': 1210.0,
                 'kriterien': [{'id': 'zins', 'text': 'Finanzierung über 4 %', 'ist': 3.1, 'wert': 4.0, 'status': 'ok'}]},
        'depot_info': {'stand': tag(0), 'quelle': 'Beispiel', 'geholt': f'{tag(0)}T07:00:00', 'nebenbei': [], 'kern': [], 'aenderungen': []},
        'zahlen_faellig': [], 'bruch': bruch, 'bruch_neu': [],
        'depot': {'kasse_chf': 2400, 'positionen': pos, 'cfd_volumen_chf': sum(p['wert_chf'] for p in pos if p['cfd']), 'eigenkapital_chf': eigen,
                  'fin_chf_jahr': sum(p['fin_chf_jahr'] for p in pos),
                  'treiber': [{'name': th[0], 'chf': sum(p['wert_chf'] for p in pos if p['treiber'] == th[0]), 'anteil': round(sum(p['wert_chf'] for p in pos if p['treiber'] == th[0]) / wert, 3)}
                              for th in THEMEN if any(p['treiber'] == th[0] for p in pos)]},
        'backtest': {'von': '2024-12-01', 'bis': '2026-06-01', 'stichtage': 36, 'kandidaten_6m': 0.084, 'koerbe_6m': 0.061, 'welt_6m': 0.048, 'quote_besser_als_welt': 0.61,
                     'schlechtester_stichtag': -0.12, 'bester_stichtag': 0.27,
                     'verlauf': [{'tag': tag(14 * (35 - i)), 'k': round(0.02 * i + R.gauss(0, 0.03), 3), 'w': round(0.012 * i, 3), 'n': 8} for i in range(36)]},
        'fragen': [{'thema': 'KI-Halbleiter', 'suche': 'chips', 'ereignis': 'Exportverbot verschärft', 'frage': 'Verschärfte Chip-Exportregeln bis März?', 'slug': 'chips-export',
                    'ende': tag(-110), 'ja': 0.34, 'volumen_usd': 820000, 'liquiditaet_usd': 41000, 'aenderung_punkte': 6.0, 'alarm': False, 'betrifft': ['CHIPA.X']},
                   {'thema': 'Rüstung Europa', 'suche': 'waffenstillstand', 'ereignis': 'Waffenstillstand', 'frage': 'Waffenstillstand bis Juni?', 'slug': 'stillstand',
                    'ende': tag(-200), 'ja': 0.22, 'volumen_usd': 3100000, 'liquiditaet_usd': 150000, 'aenderung_punkte': -4.0, 'alarm': False, 'betrifft': ['WEHRC.X']}],
        'fragen_stand': tag(0),
        'woche': {'seit': tag(7), 'bis': tag(3), 'welt': 0.012, 'welt_tag': 0.004, 'depot_tag_chf': tag_chf, 'depot_tag_pct': round(tag_chf / wert, 4),
                  'depot_chf': woche_chf, 'depot_pct': round(woche_chf / wert, 4),
                  'themen': [{'name': t['name'], 'woche': t['woche']} for t in themen],
                  'bewegt': [{'sym': t['sym'], 'name': t['name'], 'rwoche': t['rwoche'], 'r1t': t['r1t']} for t in sortiert[-5:]],
                  'gewinner': [{'sym': t['sym'], 'name': t['name'], 'rwoche': t['rwoche'], 'r1t': t['r1t']} for t in sortiert[-6:]],
                  'verlierer': [{'sym': t['sym'], 'name': t['name'], 'rwoche': t['rwoche'], 'r1t': t['r1t']} for t in sortiert[:6]]},
        'entdecker': {'gemessen': 186, 'schwelle_mom': 0.3,
                      'treffer': [{'sym': f'ENTD{i}.X', 'name': f'Entdeckung {i}', 'sektor': ['Industrie', 'Technologie', 'Energie'][i % 3], 'cur': 'USD', 'kurs': 30.0 + i,
                                   'mom': round(0.3 + i * 0.03, 2), 'r6m': 0.2, 'rwoche': 0.01, 'vom_hoch': -0.05, 'vol': 0.4} for i in range(8)],
                      'woche': [], 'sektoren': [{'name': s, 'n': 20, 'mom': round(R.uniform(-0.1, 0.4), 2), 'woche': round(R.uniform(-0.03, 0.04), 3)} for s in ['Industrie', 'Technologie', 'Energie', 'Gesundheit']]},
        'risiko': {'wochen': 52, 'namen': [p['name'] for p in pos], 'syms': syms, 'corr': corr, 'korr_mittel': 0.38,
                   'paare_hoch': [{'a': pos[0]['name'], 'b': pos[1]['name'], 'k': 0.74}], 'paare_tief': [{'a': pos[2]['name'], 'b': pos[7]['name'], 'k': 0.05}],
                   'vol_chf_jahr': 6100, 'vol_pct_eigenkapital': 0.29, 'var95_monat_chf': 2300, 'schlechteste_4_wochen_chf': -3100, 'beta_welt': 1.4, 'chf_je_prozent_welt': 280,
                   'hebel': 1.6, 'wetten_effektiv': 5.2,
                   'beitrag': [{'name': p['name'], 'sym': p['sym'], 'anteil_risiko': round(1 / n, 3), 'anteil_volumen': p['gewicht'], 'vol_jahr': p['vol']} for p in pos],
                   'stress': [{'name': 'Tech-Einbruch wie 2022', 'chf': -4200, 'groesste': [pos[0]['name'], pos[1]['name'], pos[3]['name']]}],
                   'sim6m': {'p05': -3800, 'p25': -900, 'p50': 600, 'p75': 2100, 'p95': 4800, 'p_verlust': 0.41}},
        'gv_verlauf': gv,
        'termine': [{'datum': tag(-d), 'text': t, 'art': a} for d, t, a in [(2, 'Zinsentscheid US-Notenbank', 'Makro'), (4, 'Quartalszahlen Chipwerk Alpha', 'Zahlen'),
                                                                             (9, 'Inflation Eurozone', 'Makro'), (15, 'Haltefrist Orbitfunk endet', 'Regel'),
                                                                             (24, 'Quartalszahlen Filmstrom', 'Zahlen')]],
        'cash_chf': 2400.0, 'cfd_zins': 0.065,
        'regeln': ['Mindesthaltedauer 6 Monate', 'Höchstens 2 Titel pro Trend', 'Keine neuen CFDs', 'Mindestens 1000 Franken pro Position'],
    }


def steckbriefe(d):
    out = []
    for p in d['depot']['positionen'][:7]:
        k = p['kurs']
        out.append({'sym': p['sym'], 'name': p['name'], 'thema': p['treiber'], 'im_depot': True, 'signal': d['zustand'][p['sym']]['signal'], 'stand': '2026-12-01',
                    'kurzurteil': f'{p["name"]} bleibt im Trend, die Bewertung ist hoch.', 'these': 'Die Nachfrage im Thema wächst schneller als das Angebot.',
                    'markt_uebersieht': 'Wie schnell neue Kapazität dazukommt.', 'trendbezug': f'Direkt am Thema {p["treiber"]}.',
                    'zahlen': ['Umsatz +18 % im letzten Quartal', 'Marge 31 %', 'Auftragsbestand auf Rekord', 'Nettocash positiv', 'Kunden aus drei Kontinenten'],
                    'bewertung': 'KGV 28 auf Sicht 12 Monate', 'konsens': 'Mehrheit positiv',
                    'ausloeser': [{'datum': '2027-01-28', 'text': 'Quartalszahlen'}, {'datum': '2027-03-10', 'text': 'Investorentag'}],
                    'aussenrisiken': [{'ereignis': 'Neue Zölle', 'p_pct': 35, 'wirkung_pct': -8, 'erklaerung': 'Ein Drittel des Umsatzes geht in die USA.'}],
                    'premortem': ['Konkurrent senkt Preise', 'Grosser Kunde springt ab', 'Zölle treffen die Marge'],
                    'gegenthese': 'Die Kapazität wächst 2027 schneller als die Nachfrage.',
                    'szenarien': {'gut': {'p': 30, 'kurs': round(k * 1.35), 'text': 'Nachfrage bleibt hoch', 'herleitung': {'kennzahl': 'Gewinn je Aktie', 'wert': 8.0, 'einheit': p['cur'], 'vielfaches': 30, 'faktor': 1.0}},
                                  'mittel': {'p': 45, 'kurs': round(k * 1.08), 'text': 'Wachstum normalisiert sich', 'herleitung': {'kennzahl': 'Gewinn je Aktie', 'wert': 7.0, 'einheit': p['cur'], 'vielfaches': 26, 'faktor': 1.0}},
                                  'schlecht': {'p': 25, 'kurs': round(k * 0.72), 'text': 'Preiskampf', 'herleitung': {'kennzahl': 'Gewinn je Aktie', 'wert': 5.5, 'einheit': p['cur'], 'vielfaches': 20, 'faktor': 1.0}}},
                    'kurs_aktuell': k, 'waehrung': p['cur'], 'erwartung_pct': round(d['zustand'][p['sym']]['erw'] * 2, 1),
                    'these_bricht_wenn': 'Umsatzwachstum fällt unter 5 %.', 'bruch': [{'id': 'b1', 'typ': 'zahlen', 'wert': 5, 'text': 'Umsatzwachstum unter 5 %'}],
                    'pruefpunkt': '2027-01-28', 'sicherheit': 'mittel', 'quellen': [{'titel': 'Beispielquelle', 'url': 'https://example.org/beispiel'}]})
    return out


def rest(d):
    pos = d['depot']['positionen']
    n0 = pos[0]
    return {
        'bewegung.json': {'stand': d['stand'][:10], 'notizen': [{'sym': p['sym'], 'name': p['name'], 'datum': '2026-12-04', 'bewegung': f'{p["r1t"] * 100:+.1f} %',
                                                                  'grund': 'Analysten heben das Kursziel nach starken Aufträgen.', 'these': ['stuetzt', 'neutral', 'gefaehrdet'][i % 3],
                                                                  'quelle': {'titel': 'Beispielmeldung', 'url': 'https://example.org/meldung'}} for i, p in enumerate(pos[:5])]},
        'tagesbrief.json': {'datum': '2026-12-04', 'kopf': 'Chips ziehen an, Rüstung gibt nach. Für das Depot ein ruhiger Tag.',
                            'punkte': ['Chipwerk Alpha legt nach neuen Aufträgen zu.', 'Rüstungswerte geben nach Gesprächen über einen Waffenstillstand nach.',
                                       'Uranpreis stabil, Reaktor-Projekte in Planung.', 'Der Franken bleibt stark gegenüber dem Dollar.'],
                            'pruefen': ['Sensorik Drei: These prüfen nach schwachem Auftragseingang.'], 'quellen': [{'titel': 'Beispielquelle', 'url': 'https://example.org/brief'}]},
        'idee.json': {'datum': '2026-12-07', 'typ': 'keine', 'grund': 'Kein Titel erfüllt diese Woche alle Kriterien.',
                      'naechste': [{'sym': 'NETZD.X', 'name': 'Leitwerk Ost', 'was_fehlt': 'Erwartung 1 Punkt unter der Schwelle'}]},
        'wertung.json': {'stand': '2026-12-07', 'seit': '2026-11-30', 'signale': 24, 'summen': {}, 'naechste_wertung': '2027-01-02', 'horizonte': ['1M', '3M', '6M'], 'eintraege': []},
        'musterdepot.json': {'start': '2026-11-30', 'stand': '2026-12-07', 'depots': {k: {'start': '2026-11-30', 'startkapital': 10000, 'cash': 2000, 'positionen': [], 'trades': [],
                                                                                         'verlauf': [{'d': '2026-11-30', 'wert': 10000, 'welt': 1.0}, {'d': '2026-12-07', 'wert': 10120, 'welt': 1.004}],
                                                                                         'welt_start': 1.0, 'letzte_woche': '2026-12-07', 'wert': 10120, 'rendite': 0.012, 'welt_rendite': 0.004,
                                                                                         'regeln': ['2000 Franken je Position', 'Höchstens 5 Positionen'], 'kandidaten_heute': 3} for k in ('schwarm', 'radar')}},
        'coach.json': {'stand': '2026-12-07', 'trades_bis': '2026-12-04',
                       'kennzahlen': {'trades': 31, 'gewinner': 12, 'verlierer': 9, 'trefferquote': 0.57, 'gewinn_mittel': 0.21, 'verlust_mittel': -0.17, 'tage_gewinner': 61,
                                      'tage_verlierer': 118, 'offene_verlierer': 4, 'offene': 9, 'tage_offene_verlierer': 140, 'unter_wasser_tage': 96, 'danach_3m_gewinner': 0.08,
                                      'danach_3m_n': 6, 'tagesgeschaefte': 2, 'gewinn_verschenkt': 640},
                       'muster': [{'titel': 'Verlierer zu lange gehalten', 'zahl': '118 Tage', 'text': 'Verlierer bleiben doppelt so lange im Depot wie Gewinner.'},
                                  {'titel': 'Gewinne zu früh mitgenommen', 'zahl': '+8 %', 'text': 'Verkaufte Gewinner stiegen danach im Mittel um weitere 8 %.'}],
                       'geschlossen': [], 'offen': [{'sym': p['sym'], 'name': p['name'], 'cfd': p['cfd'], 'tage': p['tage'], 'gv_pct': p['gv_pct'], 'gv_chf': p['gv_chf'],
                                                     'unter_wasser_tage': 20, 'hoch_pct': 12.0, 'tief_pct': -9.0} for p in pos], 'hinweis': 'Erfundene Trades.'},
        'status.json': {'laeufe': {'tageslauf': {'start': '2026-12-04T18:17:00+00:00', 'ende': '2026-12-04T18:31:00+00:00', 'ergebnis': 'ok', 'text': 'Kurse, Signale, Abendbrief',
                                                 'schritte': [{'name': n, 'ergebnis': 'ok', 'text': '', 'zeit': '2026-12-04T18:20:00+00:00'} for n in ['Gedächtnis holen', 'Rechnen', 'Veröffentlichen', 'Gedächtnis schreiben']]},
                                   'wochenlauf': {'start': '2026-12-07T04:43:00+00:00', 'ende': '2026-12-07T05:20:00+00:00', 'ergebnis': 'ok', 'text': 'Trichter, Steckbriefe, Idee der Woche',
                                                  'schritte': [{'name': 'Trichter', 'ergebnis': 'ok', 'text': '', 'zeit': '2026-12-07T05:00:00+00:00'}]}},
                        'verlauf': [{'lauf': 'tageslauf', 'start': '2026-12-04T18:17:00+00:00', 'ende': '2026-12-04T18:31:00+00:00', 'ergebnis': 'ok', 'text': '', 'fehler': []}],
                        'letzter_erfolg': {'tageslauf': '2026-12-04T18:31:00+00:00', 'wochenlauf': '2026-12-07T05:20:00+00:00'}},
        'vorlage.json': {'stand': '2026-12-07', 'kurse_bis': '2026-12-04', 'cash_chf': 2400.0, 'eigenkapital_chf': d['depot']['eigenkapital_chf'],
                         'vorschlaege': [{'sym': pos[4]['sym'], 'name': pos[4]['name'], 'cfd': True, 'erw': -2.1, 'signal': 'Verkaufen', 'gv_chf': pos[4]['gv_chf'], 'gv_pct': pos[4]['gv_pct'],
                                          'kosten_chf': 8.4, 'haltefrist_ok': True, 'frei_ab': pos[4]['frei_ab'], 'art': 'verkaufen', 'prio': 1, 'betrag_chf': pos[4]['wert_chf'],
                                          'titel': f'{pos[4]["name"]} schliessen', 'grund': 'Die Erwartung deckt die Finanzierung nicht.', 'folge': 'Spart rund CHF 1 pro Tag.'}],
                         'kein_kauf': {'text': 'Kein Titel liegt 3 Punkte über dem Markt.', 'naechste': [{'sym': 'NETZD.X', 'name': 'Leitwerk Ost', 'erw': 5.9, 'fehlt': 0.6}]},
                         'halten': [{'sym': p['sym'], 'name': p['name'], 'erw': 4.0} for p in pos[:4]]},
        'warteschlange.json': {'stand': '2026-12-07', 'jobs': [{'id': f'j{i}', 'art': 'depot', 'sym': p['sym'], 'name': p['name'], 'prio': i, 'grund': 'Steckbrief älter als 14 Tage',
                                                               'schluessel': None, 'erstellt': '2026-12-07', 'status': 'offen', 'erledigt': None, 'text': ''} for i, p in enumerate(pos[:4])]},
        'zahlencheck.json': {},
        'einstellungen.json': {'werte': {'min_position_chf': 1000, 'cfd_frist': '2027-03-31'},
                               'cfd_start': [{'sym': p['sym'], 'name': p['name']} for p in pos if p['cfd']]},
        'trichter_backtest.json': {},
        'idee_platzhalter': n0['sym'],
    }


def main(ziel):
    ziel = Path(ziel)
    ziel.mkdir(parents=True, exist_ok=True)
    d = daten()
    dateien = {'data.json': d, 'steckbriefe.json': steckbriefe(d)}
    dateien.update({k: v for k, v in rest(d).items() if k.endswith('.json')})
    stamm = Path(__file__).resolve().parent.parent
    for n in ('scout.json', 'trichter.json', 'maerkte.json'):
        f = stamm / 'module' / 'radar-pro' / 'tests' / 'erfunden' / ('erfunden_' + n)
        if f.exists():
            dateien[n] = json.loads(f.read_text(encoding='utf-8'))
    for n, inhalt in dateien.items():
        (ziel / n).write_text(json.dumps(inhalt, ensure_ascii=False), encoding='utf-8')
    print(f'ERGEBNIS: {len(dateien)} erfundene Dateien in {ziel}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else 'beispieldaten'))
