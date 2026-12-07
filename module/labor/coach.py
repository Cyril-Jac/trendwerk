# -*- coding: utf-8 -*-
"""Coach: Muster aus den echten Trades. Je Muster Häufigkeit, Kosten in Prozent und eine konkrete Regel.
Eingabe: Trades wie in trades.csv (datum, saxo, richtung K/V, menge, kurs, betrag_chf, name) und Kursreihen je Saxo-Symbol.
Gerechnet wird in Handelswährung ohne Kosten; ETFs und Tagesgeschäfte (unter drei Tagen) sind nicht dabei. Reine Funktionen."""
import csv
import io
import statistics as st

from . import kurse as K
from .wertung import zahl

ETF = ('ETF', 'ETC', 'UCITS')
GEWINN_SCHWELLE = 0.15      # ab so viel Buchgewinn zählt «lag einmal klar im Plus»
NAH_AM_HOCH = 0.03          # Kauf höchstens 3 % unter dem 52-Wochen-Hoch
NACHKAUF_MINUS = 0.10       # Nachkauf mindestens 10 % unter dem Durchschnittseinstand
VERLUST_STOPP = -0.15       # Marke, an der ein Verlierer hätte geprüft werden müssen
LANG = 182                  # Tage


def aus_csv(text):
    out = []
    for r in csv.DictReader(io.StringIO(text or ''), delimiter=';'):
        if r.get('datum') and r.get('saxo') and (r.get('richtung') or '')[:1].upper() in ('K', 'V'):
            out.append({'datum': r['datum'][:10], 'saxo': r['saxo'], 'richtung': r['richtung'][:1].upper(), 'menge': abs(zahl(r.get('menge')) or 0),
                        'kurs': zahl(r.get('kurs')), 'betrag_chf': zahl(r.get('betrag_chf')), 'name': r.get('name') or r['saxo']})
    return out


def ist_etf(name):
    return any(e in (name or '') for e in ETF)


def positionen(trades, heute):
    """Trades zu Positionen zusammensetzen: vom ersten Kauf bis zum vollständigen Verkauf (oder heute noch offen).
    Ein Split in den Saxo-Daten (Verkauf des ganzen Bestands und Rückkauf am selben Tag zum gleichen Gegenwert) zählt nicht als Handel:
    Die Position läuft weiter, frühere Käufe werden auf die neue Stückelung umgerechnet."""
    out, offen, splits = [], {}, set()
    trades = sorted(trades, key=lambda t: (t['datum'], t['richtung'] != 'V'))
    for nr, t in enumerate(trades):
        m, k = t['menge'], t['kurs']
        if t['richtung'] == 'K':
            if k is None or m <= 0 or nr in splits:
                continue
            p = offen.get(t['saxo'])
            if p is None:
                p = offen[t['saxo']] = {'saxo': t['saxo'], 'name': t['name'], 'von': t['datum'], 'menge': 0.0, 'kosten': 0.0, 'erloes': 0.0,
                                        'gekauft': 0.0, 'kaeufe': [], 'verkaeufe': []}
            p['kaeufe'].append({'datum': t['datum'], 'kurs': k, 'menge': m, 'einstand_vorher': p['kosten'] / p['menge'] if p['menge'] > 1e-9 else None})
            p['menge'] += m
            p['kosten'] += m * k
            p['gekauft'] += m * k
        else:
            p = offen.get(t['saxo'])
            if p is None or p['menge'] <= 1e-9 or m <= 0:
                continue
            if k is None:
                if t.get('betrag_chf'):
                    continue
                k = 0.0                                              # wertlos verfallen
            if m >= p['menge'] - 1e-9 and k > 0:
                gegen = next((i for i, x in enumerate(trades) if i not in splits and x['datum'] == t['datum'] and x['saxo'] == t['saxo']
                              and x['richtung'] == 'K' and x['kurs'] and abs(x['menge'] - m) > 1e-9
                              and abs(x['menge'] * x['kurs'] - m * k) <= 0.02 * m * k), None)
                if gegen is not None:
                    f = trades[gegen]['menge'] / m
                    splits.add(gegen)
                    p['menge'] *= f
                    for kauf in p['kaeufe']:
                        kauf.update(kurs=kauf['kurs'] / f, menge=kauf['menge'] * f,
                                    einstand_vorher=kauf['einstand_vorher'] / f if kauf['einstand_vorher'] else None)
                    for v in p['verkaeufe']:
                        v.update(kurs=v['kurs'] / f, menge=v['menge'] * f)
                    continue
            m = min(m, p['menge'])
            avg = p['kosten'] / p['menge']
            p['verkaeufe'].append({'datum': t['datum'], 'kurs': k, 'menge': m, 'rendite': k / avg - 1 if avg > 0 else None})
            p['erloes'] += m * k
            p['kosten'] -= m * avg
            p['menge'] -= m
            if p['menge'] <= 1e-9:
                p.update(bis=t['datum'], offen=False)
                out.append(offen.pop(t['saxo']))
    for p in offen.values():
        p.update(bis=heute, offen=True)
        out.append(p)
    for p in out:
        p['tage'] = K.tage_zwischen(p['von'], p['bis'])
        p['etf'] = ist_etf(p['name'])
    return out


def _fenster(reihe, von, bis):
    a, b = K.index_am(reihe, von), K.index_am(reihe, bis)
    a = max(a, 0)
    return reihe['c'][a:b + 1] if b >= a else []


def anreichern(pos, reihen, heute):
    """Rendite, Hoch und Tief während der Haltezeit je Position (alles relativ zum Durchschnittseinstand)."""
    out = []
    for p in pos:
        if p['etf'] or (not p['offen'] and p['tage'] < 3) or not p['kaeufe']:
            continue
        r = reihen.get(p['saxo'])
        einstand = p['gekauft'] / sum(k['menge'] for k in p['kaeufe']) if p['kaeufe'] else None
        if not einstand or einstand <= 0:
            continue
        if p['offen']:
            if not r:
                continue
            # Kursreihe und Saxo-Kurs können in der Stückelung abweichen: über die Rendite seit dem letzten Kauf rechnen
            letzter = p['kaeufe'][-1]
            seit = K.rendite(r, letzter['datum'], heute)
            if seit is None:
                continue
            rendite = (p['erloes'] + p['menge'] * letzter['kurs'] * (1 + seit)) / p['gekauft'] - 1
        else:
            rendite = p['erloes'] / p['gekauft'] - 1
        e = {'saxo': p['saxo'], 'name': p['name'], 'von': p['von'], 'bis': p['bis'], 'tage': p['tage'], 'offen': p['offen'], 'rendite': round(rendite, 4),
             'einstand': einstand, 'kaeufe': p['kaeufe'], 'verkaeufe': p['verkaeufe'], 'hoch': None, 'tief': None, 'danach_3m': None}
        if r:
            basis = K.kurs_am(r, p['von'])
            f = _fenster(r, p['von'], p['bis'])
            if basis and f:
                skala = p['kaeufe'][0]['kurs'] / basis          # Kursreihe auf die Stückelung der Trades legen
                e['hoch'] = round(max(f) * skala / einstand - 1, 4)
                e['tief'] = round(min(f) * skala / einstand - 1, 4)
                e['_skala'] = skala
            if not p['offen']:
                ziel = K.plus_tage(p['bis'], 91)
                if ziel <= heute:
                    d = K.rendite(r, p['bis'], ziel)
                    e['danach_3m'] = round(d, 4) if d is not None else None
        out.append(e)
    return out


def _mittel(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def _karte(id_, titel, faelle, basis, kosten, regel, text, beispiele):
    return {'id': id_, 'titel': titel, 'n': len(faelle), 'basis': basis, 'haeufigkeit': round(len(faelle) / basis, 3) if basis else None,
            'kosten_pct': round(kosten * 100, 1) if kosten is not None else None, 'regel': regel, 'text': text,
            'beispiele': sorted(beispiele, key=lambda b: b.get('kosten_pct') or 0)[:5]}


def muster(pos, reihen, heute):
    """Die Muster. pos = Ergebnis von anreichern(). Kosten sind Prozentpunkte des Einsatzes je betroffener Position (negativ = hat gekostet)."""
    karten = []
    pc = lambda x: f'{x * 100:+.0f} %'.replace('-', '−')
    bsp = lambda p, kosten, wort: {'name': p['name'], 'von': p['von'], 'bis': None if p['offen'] else p['bis'], 'kosten_pct': round(kosten * 100, 1), 'text': wort}

    # 1. Gewinn wieder abgegeben: lag klar im Plus, endete weit darunter
    mit_hoch = [p for p in pos if p['hoch'] is not None]
    f = [p for p in mit_hoch if p['hoch'] >= GEWINN_SCHWELLE and p['rendite'] <= p['hoch'] / 3]
    kosten = _mittel([p['rendite'] - p['hoch'] for p in f])
    karten.append(_karte('gewinn_abgegeben', 'Gewinn wieder abgegeben', f, len(mit_hoch), kosten,
                         f'Liegt eine Position {GEWINN_SCHWELLE * 100:.0f} % im Plus, den Stopp auf den Einstand nachziehen; '
                         f'fällt sie vom Hoch um die Hälfte des Gewinns zurück, die These am selben Tag prüfen und entscheiden.',
                         (f'{len(f)} von {len(mit_hoch)} Positionen lagen mindestens {GEWINN_SCHWELLE * 100:.0f} % im Plus und endeten bei höchstens einem Drittel davon. '
                          f'Zwischen Hoch und Ausgang liegen im Mittel {pc(kosten)} des Einsatzes.') if f else 'Kein Fall in den Trades.',
                         [bsp(p, p['rendite'] - p['hoch'], f"Hoch {pc(p['hoch'])}, {'heute' if p['offen'] else 'Ausgang'} {pc(p['rendite'])}") for p in f]))

    # 2. Einstieg am Hoch: Kauf nahe am 52-Wochen-Hoch, drei Monate später tiefer
    kaeufe = []
    for p in pos:
        r = reihen.get(p['saxo'])
        if not r:
            continue
        for k in p['kaeufe']:
            i = K.index_am(r, k['datum'])
            ziel = K.plus_tage(k['datum'], 91)
            if i < 60 or ziel > heute:
                continue
            fenster = r['c'][max(0, i - 251):i + 1]
            kaeufe.append({'p': p, 'datum': k['datum'], 'am_hoch': r['c'][i] >= max(fenster) * (1 - NAH_AM_HOCH), 'r3m': K.rendite(r, k['datum'], ziel)})
    kaeufe = [k for k in kaeufe if k['r3m'] is not None]
    f = [k for k in kaeufe if k['am_hoch'] and k['r3m'] < 0]
    hoch_alle = [k for k in kaeufe if k['am_hoch']]
    rest = _mittel([k['r3m'] for k in kaeufe if not k['am_hoch']])
    am_hoch = _mittel([k['r3m'] for k in hoch_alle])
    kosten = _mittel([k['r3m'] for k in f])
    vergleich = (f' Alle {len(hoch_alle)} Käufe am Hoch brachten nach drei Monaten im Mittel {pc(am_hoch)}'
                 + (f', die übrigen {pc(rest)}.' if rest is not None else '.')) if hoch_alle else ''
    karten.append(_karte('einstieg_am_hoch', 'Einstieg am Hoch', f, len(kaeufe), kosten,
                         'Nach einem neuen 52-Wochen-Hoch nicht am selben Tag kaufen: in zwei Hälften einsteigen, die zweite frühestens vier Wochen später '
                         'oder nach einem Rücksetzer von 5 %.',
                         (f'{len(f)} von {len(kaeufe)} Käufen lagen höchstens {NAH_AM_HOCH * 100:.0f} % unter dem 52-Wochen-Hoch und standen drei Monate später tiefer, '
                          f'im Mittel {pc(kosten)}.' + vergleich) if f else ('Kein Kauf am Hoch, der drei Monate später tiefer stand.' + vergleich),
                         [bsp(k['p'], k['r3m'], f"Kauf {k['datum']}, drei Monate später {pc(k['r3m'])}") for k in f]))

    # 3. Nachgekauft im Minus
    nach, alle_nach = [], 0
    for p in pos:
        r = reihen.get(p['saxo'])
        for k in p['kaeufe'][1:]:
            if not k['einstand_vorher']:
                continue
            alle_nach += 1
            if k['kurs'] / k['einstand_vorher'] - 1 <= -NACHKAUF_MINUS:
                if p['offen']:
                    seither = K.rendite(r, k['datum'], heute) if r else None
                else:
                    letzter = p['verkaeufe'][-1]['kurs'] if p['verkaeufe'] else None
                    seither = letzter / k['kurs'] - 1 if letzter is not None and k['kurs'] else None
                if seither is not None:
                    nach.append({'p': p, 'datum': k['datum'], 'tiefer': k['kurs'] / k['einstand_vorher'] - 1, 'seither': seither})
    kosten = _mittel([n['seither'] for n in nach])
    karten.append(_karte('nachgekauft_im_minus', 'Nachgekauft im Minus', nach, max(alle_nach, len(nach)) or len(pos), kosten,
                         'Nachkaufen nur, wenn die These seit dem ersten Kauf mit einer neuen Zahl bestätigt wurde, nie wegen des tieferen Kurses allein; '
                         'sonst gilt die Position als voll.',
                         (f'{len(nach)}-mal nachgekauft, als der Kurs mindestens {NACHKAUF_MINUS * 100:.0f} % unter dem Einstand lag. '
                          f'Diese Nachkäufe stehen im Mittel bei {pc(kosten)}'
                          + (': Das Verbilligen hat sich bisher nicht ausgezahlt.' if kosten < 0 else ': Bisher ging es auf, das Risiko der Position wurde aber grösser.'))
                         if nach else 'Kein Nachkauf unter dem Einstand in den Trades.',
                         [bsp(n['p'], n['seither'], f"Nachkauf {n['datum']} bei {pc(n['tiefer'])} zum Einstand, seither {pc(n['seither'])}") for n in nach]))

    # 4. Verlierer zu lange gehalten
    gewinner = [p for p in pos if not p['offen'] and p['rendite'] > 0]
    verlierer = [p for p in pos if p['rendite'] <= 0]
    tage_gew = st.median([p['tage'] for p in gewinner]) if gewinner else None
    f = [p for p in verlierer if p['rendite'] < VERLUST_STOPP and p['tage'] > max(LANG, (tage_gew or 0) * 1.5)]
    kosten = _mittel([p['rendite'] - VERLUST_STOPP for p in f])
    karten.append(_karte('verlierer_zu_lange', 'Verlierer zu lange gehalten', f, len(verlierer), kosten,
                         f'Steht eine Position {abs(VERLUST_STOPP) * 100:.0f} % im Minus, innert einer Woche entscheiden: Würde ich sie heute neu kaufen? '
                         'Wenn nein, verkaufen. Der Einstand zählt dabei nicht.',
                         (f'{len(f)} von {len(verlierer)} Verlierern blieben länger als {max(LANG, round((tage_gew or 0) * 1.5))} Tage im Depot und liegen tiefer als '
                          f'{pc(VERLUST_STOPP)}' + (f' (verkaufte Gewinner hieltst du im Mittel {round(tage_gew)} Tage)' if tage_gew else '') +
                          f'. Seit der Marke von {pc(VERLUST_STOPP)} kamen im Mittel weitere {pc(kosten)} dazu.') if f else 'Kein Verlierer, der lange unter der Marke lag.',
                         [bsp(p, p['rendite'] - VERLUST_STOPP, f"{p['tage']} Tage, {pc(p['rendite'])}") for p in f]))

    # 5. Gewinner zu früh verkauft (unter sechs Monaten, danach weiter gestiegen)
    frueh_alle = [p for p in gewinner if p['danach_3m'] is not None]
    f = [p for p in frueh_alle if p['tage'] < LANG and p['danach_3m'] > 0.05]
    kosten = _mittel([-p['danach_3m'] for p in f])
    karten.append(_karte('gewinner_zu_frueh', 'Gewinner zu früh verkauft', f, len(frueh_alle), kosten,
                         'Einen Gewinner vor Ablauf von sechs Monaten nur verkaufen, wenn ein Bruchkriterium gerissen ist; sonst höchstens die Hälfte.',
                         (f'{len(f)} von {len(frueh_alle)} Gewinnverkäufen kamen vor sechs Monaten, und der Titel stieg in den drei Monaten danach weiter, '
                          f'im Mittel um {pc(-kosten)}.') if f else 'Kein früher Gewinnverkauf, nach dem der Titel klar weiter stieg.',
                         [bsp(p, -p['danach_3m'], f"verkauft nach {p['tage']} Tagen mit {pc(p['rendite'])}, danach {pc(p['danach_3m'])}") for p in f]))
    return sorted(karten, key=lambda k: (k['n'] == 0, (k['kosten_pct'] or 0) * k['n']))


def auswerten(trades, reihen, heute):
    pos = anreichern(positionen(trades, heute), reihen, heute)
    zu = [p for p in pos if not p['offen']]
    gew = [p for p in zu if p['rendite'] > 0]
    verl = [p for p in zu if p['rendite'] <= 0]
    med = lambda xs: round(st.median(xs)) if xs else None
    kz = {'positionen': len(pos), 'abgeschlossen': len(zu), 'offen': len(pos) - len(zu), 'trefferquote': round(len(gew) / len(zu), 3) if zu else None,
          'gewinn_mittel': round(_mittel([p['rendite'] for p in gew]), 4) if gew else None, 'verlust_mittel': round(_mittel([p['rendite'] for p in verl]), 4) if verl else None,
          'tage_gewinner': med([p['tage'] for p in gew]), 'tage_verlierer': med([p['tage'] for p in verl]),
          'offene_verlierer': sum(1 for p in pos if p['offen'] and p['rendite'] < 0)}
    karten = muster(pos, reihen, heute)
    teuer = next((k for k in karten if k['n'] and (k['kosten_pct'] or 0) < 0), None)
    return {'trades': len(trades), 'trades_bis': max((t['datum'] for t in trades), default=None), 'kennzahlen': kz, 'muster': karten,
            'teuerstes': teuer['id'] if teuer else None,
            'ohne_kurse': sorted({p['name'] for p in positionen(trades, heute) if not p['etf'] and p['saxo'] not in reihen})[:20],
            'hinweis': 'Renditen in Handelswährung ohne Kosten und Währungseffekt. ETFs und Tagesgeschäfte unter drei Tagen sind nicht dabei. '
                       'Kosten sind Prozentpunkte des Einsatzes je betroffener Position.'}
