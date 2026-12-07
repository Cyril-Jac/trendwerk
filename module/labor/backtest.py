# -*- coding: utf-8 -*-
"""Rückrechnung der Radar-Regel.

Die Regel (wie im Tageslauf): Ein Titel ist «Kandidat», wenn
  1. sein Korb Rückenwind hat (Median des 12-1-Momentums im Korb über dem des Weltindex),
  2. er zum besten Drittel seines Korbs gehört,
  3. er höchstens 20 % unter dem 52-Wochen-Hoch steht,
  4. er keine Lotterie-Aktie ist (Schwankung UND grösster Tagessprung im obersten Fünftel).
Dazu Cyrils Depotregeln: höchstens zwei Titel pro Korb, Haltedauer mindestens sechs Monate.

Gerechnet wird mit sechs Tranchen: Jeden Monat wird ein Sechstel des Kapitals in die aktuellen Kandidaten gelegt und sechs Monate gehalten.
So ist die Mindesthaltedauer eingehalten und das Ergebnis hängt nicht an einem einzelnen Starttag.

Verglichen wird nach Kosten mit
  - dem Weltindex (ETF, laufende Kosten und einmaliger Kauf),
  - den gleichgewichteten Körben (alle Titel, ohne Auswahl),
  - Zufallsdepots: zu jedem Stichtag gleich viele Titel aus denselben Körben, aber zufällig gezogen.
Der Vorsprung wird zerlegt in Körbe (Körbe gegen Welt), Zeitpunkt (Zufall in den Körben mit Rückenwind gegen alle Körbe) und Auswahl (Regel gegen Zufall).

Grenzen stehen im Ergebnis unter «grenzen». Reine Funktionen, keine Netzabfragen."""
import math
import numpy as np

SCHRITT = 21          # Handelstage zwischen zwei Stichtagen
HALTEN = 126          # Handelstage Haltedauer (sechs Monate)
TRANCHEN = HALTEN // SCHRITT
ANLAUF = 253          # Handelstage Geschichte, die ein Titel für die Kennzahlen braucht
KOSTEN_SEITE = 0.005  # Kommission, Währungswechsel und Stempel je Kauf oder Verkauf (Annahme, Saxo Classic)
TER_WELT = 0.002      # laufende Kosten des Welt-ETF pro Jahr
KNAPP = 0.03          # unter drei Punkten Vorsprung über die ganze Zeit gilt: kein nennenswerter Vorsprung


# ---------------------------------------------------------------- Raster
def raster(reihen, welt):
    """Alle Reihen auf den Kalender des Weltindex legen (letzter bekannter Kurs gilt weiter).
    Rückgabe (tage, P): P[sym] ist ein Feld der Länge len(tage), vor dem ersten Kurs NaN."""
    if welt not in reihen:
        raise ValueError(f'Weltindex {welt} fehlt in den Kursen')
    tage = list(reihen[welt]['d'])
    pos = {d: i for i, d in enumerate(tage)}
    P = {}
    for sym, r in reihen.items():
        feld = np.full(len(tage), np.nan)
        j, letzter = 0, np.nan
        d, c = r['d'], r['c']
        for i, tag in enumerate(tage):
            while j < len(d) and d[j] <= tag:
                letzter = c[j]
                j += 1
            feld[i] = letzter
        P[sym] = feld
    return tage, P


def kennzahlen(P, i):
    """Kennzahlen aller Titel zum Stichtag i, ohne Blick in die Zukunft. Nur Titel mit genug Geschichte."""
    out = {}
    if i < ANLAUF - 1:
        return out
    for sym, p in P.items():
        f = p[i - ANLAUF + 1:i + 1]
        if np.isnan(f[0]) or f[0] <= 0:
            continue
        lr = np.diff(np.log(f))
        out[sym] = {'mom': f[-22] / f[0] - 1, 'vom_hoch': f[-1] / f.max() - 1, 'vol': float(lr.std() * math.sqrt(252)),
                    'max1t': float(np.max(f[-21:] / f[-22:-1] - 1))}
    return out


def kandidaten(kz, koerbe, welt, max_pro_korb=2, min_titel=3):
    """Radar-Regel auf einen Stichtag anwenden. Rückgabe ({korb: [Kandidaten]}, {korb: [alle Titel mit Daten]})."""
    wahl, alle = {}, {}
    titel = [s for k in koerbe.values() for s in k if s in kz]
    if not titel or welt not in kz:
        return wahl, alle
    q80 = lambda f: float(np.quantile([kz[s][f] for s in set(titel)], 0.8))
    v80, m80 = q80('vol'), q80('max1t')
    markt = kz[welt]['mom']
    for name, syms in koerbe.items():
        da = [s for s in syms if s in kz]
        if len(da) < min_titel:
            continue
        alle[name] = da
        if float(np.median([kz[s]['mom'] for s in da])) <= markt:
            continue
        rang = sorted(da, key=lambda s: (-kz[s]['mom'], s))
        drittel = max(1, round(len(rang) / 3))
        gut = [s for s in rang[:drittel] if kz[s]['vom_hoch'] >= -0.20 and not (kz[s]['vol'] > v80 and kz[s]['max1t'] > m80)]
        if gut:
            wahl[name] = gut[:max_pro_korb]
    return wahl, alle


# ---------------------------------------------------------------- Depot rechnen
def tranchen_kurve(P, n_tage, stichtage, picks, kosten=KOSTEN_SEITE):
    """Wert eines Depots aus sechs Tranchen. picks[j] = Liste der Titel am Stichtag stichtage[j] (leer = Cash).
    Rückgabe (kurve ab stichtage[0], umschlag pro Jahr, anteil der Zeit im Cash)."""
    start, ende = stichtage[0], n_tage - 1
    kurve = np.zeros(ende - start + 1)
    umschlag, cash_tage = 0.0, 0
    for k in range(TRANCHEN):
        wert, alt = 1.0, []
        pfad = np.ones(ende - start + 1)
        meine = list(range(k, len(stichtage), TRANCHEN))
        for n, j in enumerate(meine):
            i = stichtage[j]
            bis = stichtage[meine[n + 1]] if n + 1 < len(meine) else ende
            neu = list(picks[j])
            weg = len(set(alt) - set(neu)) / len(alt) if alt else 0.0
            dazu = len(set(neu) - set(alt)) / len(neu) if neu else 0.0
            wert *= 1 - kosten * (weg + dazu)
            umschlag += (weg + dazu) / 2
            if neu:
                stueck = np.mean([P[s][i:bis + 1] / P[s][i] for s in neu], axis=0)
                pfad[i - start:bis - start + 1] = wert * stueck
                wert = float(pfad[bis - start])
            else:
                pfad[i - start:bis - start + 1] = wert
                cash_tage += bis - i
            alt = neu
        if meine and stichtage[meine[0]] > start:
            cash_tage += stichtage[meine[0]] - start
        kurve += pfad / TRANCHEN
    jahre = max((ende - start) / 252, 1e-9)
    return kurve, umschlag / TRANCHEN / jahre, cash_tage / TRANCHEN / max(ende - start, 1)


def max_rueckgang(kurve):
    """Grösster Rückgang vom Hoch (negative Zahl, 0 = nie gefallen)."""
    k = np.asarray(kurve, dtype=float)
    if len(k) == 0:
        return 0.0
    return float(np.min(k / np.maximum.accumulate(k) - 1))


def kennwerte(kurve):
    k = np.asarray(kurve, dtype=float)
    jahre = max((len(k) - 1) / 252, 1e-9)
    gesamt = float(k[-1] / k[0] - 1)
    lr = np.diff(np.log(k))
    return {'rendite': round(gesamt, 4), 'rendite_pa': round((1 + gesamt) ** (1 / jahre) - 1, 4), 'max_rueckgang': round(max_rueckgang(k), 4),
            'schwankung': round(float(lr.std() * math.sqrt(252)), 4) if len(lr) > 1 else 0.0}


def urteil(strategie, welt, koerbe, zufall_median, anteil, n_stichtage):
    """Ein ehrlicher Satz: Kommt der Vorsprung von der Auswahl oder nur von den Körben?"""
    p = lambda x: f'{x * 100:+.1f}'.replace('-', '−')
    pct = lambda x: f'{round(x * 100)} %'
    vor = strategie - welt
    if n_stichtage < 12:
        return 'offen', f'Zu wenig Geschichte für ein Urteil: erst {n_stichtage} Stichtage, nötig sind mindestens 12.'
    if vor <= KNAPP:
        lage = f'{p(vor)} Prozentpunkte hinter dem Weltindex' if vor <= 0 else f'nur {p(vor)} Prozentpunkte vor dem Weltindex'
        zusatz = (f' Die Auswahl selbst schlägt zwar {pct(anteil)} der Zufallsdepots aus denselben Körben, aber Körbe und Zeitpunkt brachten nichts.'
                  if anteil >= 0.75 else '')
        return 'kein_vorsprung', f'Kein nennenswerter Vorsprung: Die Regel liegt nach Kosten {lage}.' + zusatz
    if anteil >= 0.90:
        return 'auswahl', (f'Der Vorsprung von {p(vor)} Prozentpunkten auf den Weltindex kommt von der Auswahl: '
                           f'Die Regel schlägt {pct(anteil)} der Zufallsdepots aus denselben Körben.')
    if anteil <= 0.60:
        return 'koerbe', (f'Der Vorsprung von {p(vor)} Prozentpunkten auf den Weltindex kommt von den Körben, nicht von der Auswahl: '
                          f'{pct(1 - anteil)} der Zufallsdepots aus denselben Körben waren gleich gut oder besser.')
    return 'unklar', (f'Der Vorsprung von {p(vor)} Prozentpunkten auf den Weltindex kommt vor allem von den Körben; die Auswahl hilft, ist aber nicht gesichert '
                      f'(schlägt {pct(anteil)} der Zufallsdepots, verlangt sind 90 %).')


def rueckrechnung(reihen, koerbe, welt='URTH', laeufe=400, saat=7, kosten=KOSTEN_SEITE, ter_welt=TER_WELT, max_pro_korb=2, name='Kernthemen'):
    """Ganze Rückrechnung einer Variante. Rückgabe: Ergebnis-Wörterbuch für labor.json oder {'fehler': ...}."""
    koerbe = {k: [s for s in v if s in reihen] for k, v in koerbe.items()}
    koerbe = {k: v for k, v in koerbe.items() if len(v) >= 3}
    if not koerbe:
        return {'name': name, 'fehler': 'Kein Korb mit mindestens drei Titeln mit Kursen.'}
    brauch = {s for v in koerbe.values() for s in v} | {welt}
    tage, P = raster({s: reihen[s] for s in brauch}, welt)
    T = len(tage)
    stichtage = list(range(ANLAUF - 1, T - 1, SCHRITT))
    if len(stichtage) < 2:
        return {'name': name, 'fehler': f'Zu wenig Geschichte: {T} Handelstage, nötig sind mindestens {ANLAUF + SCHRITT}.'}
    wahl, alle = [], []
    for i in stichtage:
        w, a = kandidaten(kennzahlen(P, i), koerbe, welt, max_pro_korb)
        wahl.append(w)
        alle.append(a)
    start = stichtage[0]
    flach = lambda w: [s for k in sorted(w) for s in w[k]]
    strat, umschlag, cash = tranchen_kurve(P, T, stichtage, [flach(w) for w in wahl], kosten)
    # Weltindex nach Kosten
    w = P[welt][start:] / P[welt][start] * (1 - kosten)
    w = w * (1 - ter_welt) ** (np.arange(len(w)) / 252)
    # gleichgewichtete Körbe: jeder Korb für sich, alle Titel, dann der Mittelwert der Körbe
    korb_kurven = {}
    for k in koerbe:
        if any(k in a for a in alle):
            korb_kurven[k] = tranchen_kurve(P, T, stichtage, [a.get(k, []) for a in alle], kosten)[0]
    kb = np.mean(list(korb_kurven.values()), axis=0)
    # Zufallsdepots: gleich viele Titel aus denselben Körben wie die Regel
    rng = np.random.default_rng(saat)
    zufall = np.empty((laeufe, len(strat)))
    for r in range(laeufe):
        picks = [[s for k in sorted(wj) for s in rng.choice(sorted(aj[k]), size=len(wj[k]), replace=False)] for wj, aj in zip(wahl, alle)]
        zufall[r] = tranchen_kurve(P, T, stichtage, picks, kosten)[0]
    ende = zufall[:, -1]
    anteil = float(np.mean(ende < strat[-1]))
    med = float(np.median(ende))
    art, satz = urteil(float(strat[-1]), float(w[-1]), float(kb[-1]), med, anteil, len(stichtage))
    idx = sorted(set(list(range(0, len(strat), 5)) + [len(strat) - 1]))
    rund = lambda f: [round(float(x), 4) for x in np.asarray(f)[idx]]
    q = np.quantile(zufall, [0.05, 0.25, 0.5, 0.75, 0.95], axis=0)
    n_titel = [len(flach(x)) for x in wahl]
    return {
        'name': name, 'von': tage[start], 'bis': tage[-1], 'stichtage': len(stichtage), 'koerbe': len(koerbe), 'titel': len(brauch) - 1,
        'titel_im_depot_mittel': round(float(np.mean(n_titel)), 1), 'stichtage_ohne_kandidat': int(sum(n == 0 for n in n_titel)),
        'umschlag_pa': round(umschlag, 2), 'cash_anteil': round(cash, 3), 'kosten_seite': kosten, 'laeufe': laeufe,
        'strategie': kennwerte(strat), 'welt': kennwerte(w), 'korb': kennwerte(kb),
        'zufall': {'median': round(med - 1, 4), 'p5': round(float(np.quantile(ende, 0.05)) - 1, 4), 'p95': round(float(np.quantile(ende, 0.95)) - 1, 4),
                   'max_rueckgang_median': round(float(np.median([max_rueckgang(z) for z in zufall])), 4)},
        'anteil_zufall_geschlagen': round(anteil, 3),
        'zerlegung': {'koerbe': round(float(kb[-1] - w[-1]), 4), 'zeitpunkt': round(med - float(kb[-1]), 4), 'auswahl': round(float(strat[-1]) - med, 4),
                      'gesamt': round(float(strat[-1] - w[-1]), 4)},
        'urteil': satz, 'urteil_art': art,
        'kurven': {'tage': [tage[start + i] for i in idx], 'strategie': rund(strat), 'welt': rund(w), 'koerbe': rund(kb),
                   'zufall': {n: rund(q[i]) for i, n in enumerate(['p5', 'p25', 'p50', 'p75', 'p95'])}},
        'koerbe_einzeln': sorted(({'name': k, 'rendite': round(float(v[-1] - 1), 4), 'max_rueckgang': round(max_rueckgang(v), 4),
                                   'gewaehlt': int(sum(k in x for x in wahl))} for k, v in korb_kurven.items()), key=lambda x: -x['rendite']),
        'letzte_wahl': {'tag': tage[stichtage[-1]], 'titel': flach(wahl[-1])},
        'grenzen': ['Die Körbe sind die von heute: Wer vor Jahren andere Themen gewählt hätte, steht nicht in der Rechnung (Rückschaufehler).',
                    'Nur Titel, die es heute noch gibt (Überlebensfehler); das schönt alle Kurven, auch die Zufallsdepots.',
                    'Renditen in Handelswährung ohne Währungseffekt; Kosten pauschal je Kauf und Verkauf.',
                    'Ein einziger Verlauf der Geschichte: Erst ab 90 % geschlagenen Zufallsdepots gilt die Auswahl als belegt.'],
    }
