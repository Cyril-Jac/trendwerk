# -*- coding: utf-8 -*-
"""Journal: Entscheid, Begründung, Erwartung und der spätere Abgleich.
Die App legt Einträge an (Sammlung «ich», typ «journal»): {id, datum, sym, name, aktion, text, kurs, erwartung_pct, horizont_tage, ...}.
Ältere Einträge ohne eigene Erwartung nutzen die Erwartung des Signals von damals (erw, sechs Monate).
Der Lauf rechnet für jeden Eintrag den Zwischenstand und schreibt bei Fälligkeit einmal den Abgleich ins Dokument. Reine Funktionen."""
from . import kurse as K

HORIZONT = 182
NEGATIV = ('verkauf', 'verkauft', 'reduziert', 'geschlossen', 'nicht gekauft', 'verzichtet', 'kein einstieg')


def _zahl(x):
    try:
        return None if x is None or x == '' else float(x)
    except (TypeError, ValueError):
        return None


def urteil(erwartung, rendite, welt):
    """War die Erwartung richtig? erwartung und rendite in Prozent."""
    if erwartung is None:
        return 'ohne Erwartung', 'Kein Zahlenziel festgehalten; nur der Verlauf lässt sich zeigen.'
    diff = rendite - erwartung
    gleiche_richtung = (rendite >= 0) == (erwartung >= 0)
    toleranz = max(5.0, abs(erwartung) * 0.5)
    if gleiche_richtung and abs(diff) <= toleranz:
        art = 'eingetroffen'
    elif gleiche_richtung:
        art = 'Richtung stimmte'
    else:
        art = 'nicht eingetroffen'
    f = lambda x: f'{x:+.1f} %'.replace('-', '−')
    text = f'Erwartet {f(erwartung)}, gekommen {f(rendite)}' + (f' (Weltindex {f(welt)})' if welt is not None else '') + '.'
    return art, text


def abgleichen(eintraege, reihen, welt, heute):
    """Rückgabe (liste für labor.json, doks zum Schreiben)."""
    liste, doks = [], []
    w = reihen.get(welt)
    for e in eintraege:
        if e.get('typ') != 'journal' or not e.get('datum') or not e.get('id'):
            continue
        datum = str(e['datum'])[:10]
        horizont = int(_zahl(e.get('horizont_tage')) or HORIZONT)
        faellig = K.plus_tage(datum, horizont)
        erwartung = _zahl(e.get('erwartung_pct'))
        quelle = 'eigene'
        if erwartung is None and _zahl(e.get('erw')) is not None:
            erwartung, quelle = _zahl(e.get('erw')) * horizont / HORIZONT, 'signal'
        z = {'id': e['id'], 'datum': datum, 'sym': e.get('sym'), 'name': e.get('name') or e.get('sym'), 'aktion': e.get('aktion'),
             'text': str(e.get('text') or '')[:600], 'erwartung_pct': None if erwartung is None else round(erwartung, 1), 'erwartung_quelle': quelle if erwartung is not None else None,
             'horizont_tage': horizont, 'faellig': faellig, 'status': 'offen'}
        r = reihen.get(e.get('sym'))
        if e.get('abgleich'):
            z.update(status='abgeglichen', abgleich=e['abgleich'])
        elif r and K.kurs_am(r, datum):
            bis = min(faellig, heute)
            rs = K.rendite(r, datum, bis)
            rw = K.rendite(w, datum, bis) if w else None
            if rs is not None:
                stand = {'bis': bis, 'rendite_pct': round(rs * 100, 1), 'welt_pct': None if rw is None else round(rw * 100, 1),
                         'tage': K.tage_zwischen(datum, bis)}
                if faellig <= heute:
                    art, text = urteil(erwartung, stand['rendite_pct'], stand['welt_pct'])
                    ab = {**stand, 'erwartung_pct': z['erwartung_pct'], 'urteil': art, 'text': text, 'gerechnet': heute}
                    z.update(status='abgeglichen', abgleich=ab)
                    doks.append({'sammlung': 'ich', 'id': e['id'], 'daten': {'abgleich': ab}})
                else:
                    z['zwischenstand'] = stand
        else:
            z['status'] = 'ohne Kurs' if faellig <= heute else 'offen'
        liste.append(z)
    liste.sort(key=lambda z: z['datum'], reverse=True)
    fertig = [z for z in liste if z['status'] == 'abgeglichen' and z['abgleich'].get('urteil') != 'ohne Erwartung']
    n_ok = sum(z['abgleich']['urteil'] == 'eingetroffen' for z in fertig)
    n_richtung = sum(z['abgleich']['urteil'] in ('eingetroffen', 'Richtung stimmte') for z in fertig)
    abw = [z['abgleich']['rendite_pct'] - z['abgleich']['erwartung_pct'] for z in fertig if z['abgleich'].get('erwartung_pct') is not None]
    bilanz = {'eintraege': len(liste), 'abgeglichen': len(fertig), 'eingetroffen': n_ok, 'richtung_stimmte': n_richtung,
              'abweichung_mittel': round(sum(abw) / len(abw), 1) if abw else None,
              'naechster_abgleich': min((z['faellig'] for z in liste if z['status'] == 'offen'), default=None)}
    if abw and len(abw) >= 5:
        bilanz['text'] = ('Deine Erwartungen lagen im Mittel ' + f"{abs(bilanz['abweichung_mittel']):.1f} Punkte "
                          + ('zu hoch.' if bilanz['abweichung_mittel'] < 0 else 'zu tief.'))
    else:
        bilanz['text'] = 'Noch zu wenige abgeglichene Einträge für eine Bilanz (nötig sind fünf).'
    return {'eintraege': liste[:100], 'bilanz': bilanz}, doks
