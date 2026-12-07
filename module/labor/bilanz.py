# -*- coding: utf-8 -*-
"""Entscheid-Bilanz: Was war der Rat der Entscheidvorlage wert, in Franken?

Jeder Vorschlag der Entscheidvorlage (schliessen, kaufen, prüfen) wird am ersten Tag festgehalten. Wiederholt die Vorlage
denselben Vorschlag an den folgenden Tagen, bleibt es ein Rat; verschwindet er und kommt später wieder, ist es ein neuer.
Danach rechnet die Bilanz zwei Wege bis sechs Monate nach dem Rat:
  befolgt   «schliessen»: verkaufen (Kosten laut Vorlage), das Geld liegt danach im Vergleich.
            «kaufen»: kaufen (Kosten laut Vorlage) statt im Vergleich zu bleiben.
  gehalten  nichts tun. Bei CFDs läuft die Finanzierung weiter.
Vergleich: bei Aktien der Weltindex in Franken (der Rat lautet «schlechter als der Markt»), bei CFDs Bargeld, denn ein CFD bindet nur Marge
und der Grund lautet «die Erwartung deckt die Finanzierung nicht».
Wert des Rats = befolgt − gehalten, in CHF. Positiv heisst: der Rat lag richtig. «prüfen» hat keine Richtung und wird nur verfolgt.
Ob Cyril den Rat befolgt hat, zeigt das Depot: verschwindet die Position nach «schliessen» (taucht sie nach «kaufen» auf), gilt er als befolgt.
Reine Funktionen; Kursreihen wie in kurse.py, Devisen als Yahoo-Reihen «EURCHF=X»."""
from . import kurse as K

HORIZONTE = {'1M': 30, '3M': 91, '6M': 182}
RICHTUNG = {'schliessen': -1, 'verkaufen': -1, 'reduzieren': -1, 'kaufen': 1, 'nachkaufen': 1, 'pruefen': 0}
ART_TEXT = {'schliessen': 'schliessen', 'verkaufen': 'verkaufen', 'reduzieren': 'reduzieren', 'kaufen': 'kaufen', 'nachkaufen': 'nachkaufen',
            'pruefen': 'prüfen'}
FRISCH_TAGE = 7  # so lange nach Erreichen eines Horizonts erscheint eine Meldung in der Inbox


def zahl(x):
    try:
        return None if x is None or x == '' else float(x)
    except (TypeError, ValueError):
        return None


def devisen_symbol(cur):
    """Yahoo-Reihe, die eine Währung in Franken umrechnet, oder None für Franken."""
    if not cur or cur == 'CHF':
        return None
    return 'GBPCHF=X' if cur in ('GBp', 'GBX') else f'{cur.upper()}CHF=X'


def devisen_symbole(raete, welt_cur='USD'):
    s = {devisen_symbol(welt_cur)} | {devisen_symbol(r.get('cur')) for r in raete}
    return sorted(x for x in s if x)


def rendite_chf(reihen, sym, cur, von, bis):
    """Rendite in Franken zwischen zwei Tagen: Kurs mal Devisenkurs. Ohne Devisenreihe gilt die Rendite in Landeswährung (fx_fehlt=True)."""
    r = K.rendite(reihen[sym], von, bis) if sym in reihen else None
    if r is None:
        return None, False
    fx = devisen_symbol(cur)
    if not fx:
        return r, False
    rf = K.rendite(reihen[fx], von, bis) if fx in reihen else None
    if rf is None:
        return r, True
    return (1 + r) * (1 + rf) - 1, False


# ---------------------------------------------------------------- Festhalten
def _neu(v, pos, datum):
    art = v['art']
    cfd = bool(pos.get('cfd') if pos else v.get('cfd'))
    stueck, kurs, fx = zahl((pos or {}).get('stueck')), zahl((pos or {}).get('kurs')), zahl((pos or {}).get('fx'))
    if RICHTUNG.get(art) == -1 and art != 'reduzieren' and pos:
        wert = stueck * kurs * fx if stueck and kurs and fx else zahl(pos.get('wert_chf'))
    else:
        wert = zahl(v.get('betrag_chf'))
    return {'id': f"{datum}:{v['sym']}:{art}", 'datum': datum, 'zuletzt': datum, 'offen': True, 'sym': v['sym'], 'name': v.get('name') or v['sym'],
            'art': art, 'richtung': RICHTUNG.get(art, 0), 'cfd': cfd, 'vergleich': 'cash' if cfd else 'welt',
            'cur': (pos or {}).get('cur') or v.get('cur') or 'CHF', 'wert_chf': round(abs(wert), 2) if wert is not None else None,
            'fin_chf_jahr': round(zahl((pos or {}).get('fin_chf_jahr')) or 0.0, 2) if cfd and RICHTUNG.get(art) == -1 else 0.0,
            'kosten_chf': round(zahl(v.get('kosten_chf')) or 0.0, 2), 'erw': zahl(v.get('erw')), 'titel': v.get('titel') or '',
            'grund': (v.get('grund') or '')[:300], 'befolgt_am': None}


def festhalten(alt, vorlage, positionen, heute):
    """Neue Ratschläge aus der Vorlage aufnehmen, bekannte fortschreiben, zurückgezogene schliessen, Befolgen erkennen.
    alt: bisherige Liste; vorlage: vorlage.json; positionen: Positionen aus data.json (Yahoo-Symbole). Rückgabe: neue Liste (alt bleibt unverändert)."""
    raete = [dict(r) for r in (alt or []) if isinstance(r, dict) and r.get('id')]
    v_stand = str((vorlage or {}).get('stand') or '')[:10]
    zuletzt = max((r.get('zuletzt') or r['datum'] for r in raete), default='')
    vorschlaege = [v for v in (vorlage or {}).get('vorschlaege') or [] if isinstance(v, dict) and v.get('sym') and v.get('art') in RICHTUNG]
    pos = {p['sym']: p for p in positionen or [] if isinstance(p, dict) and p.get('sym')}
    # Eine alte oder fehlende Vorlage ändert nichts: sonst würden Ratschläge fälschlich als zurückgezogen gelten
    if v_stand and v_stand >= zuletzt:
        jetzt = {(v['sym'], v['art']): v for v in vorschlaege}
        for r in raete:
            if not r.get('offen'):
                continue
            if (r['sym'], r['art']) in jetzt:
                r['zuletzt'] = v_stand
                jetzt.pop((r['sym'], r['art']))
            else:
                r['offen'], r['zurueckgezogen'] = False, v_stand
        for (sym, _), v in jetzt.items():
            if RICHTUNG[v['art']] == -1 and sym not in pos and pos:
                continue  # Verkaufsrat für eine Position, die es nicht mehr gibt
            raete.append(_neu(v, pos.get(sym), v_stand))
    if pos:  # ohne Depotdaten lässt sich Befolgen nicht beurteilen
        for r in raete:
            if r.get('befolgt_am') or r['datum'] > heute:
                continue
            if (r['richtung'] == -1 and r['sym'] not in pos) or (r['richtung'] == 1 and r['sym'] in pos):
                r['befolgt_am'] = heute
    return sorted(raete, key=lambda r: (r['datum'], r['sym'], r['art']))


# ---------------------------------------------------------------- Bewerten
def wert_bis(r, reihen, welt, bis):
    """Wert des Rats vom Tag des Rats bis «bis»."""
    bis = max(bis, r['datum'])
    tage = K.tage_zwischen(r['datum'], bis)
    rt, fx_fehlt = rendite_chf(reihen, r['sym'], r.get('cur'), r['datum'], bis)
    if r['vergleich'] == 'welt':
        rb, fx2 = rendite_chf(reihen, welt, reihen.get(welt, {}).get('cur') or 'USD', r['datum'], bis)
        fx_fehlt = fx_fehlt or fx2
    else:
        rb = 0.0
    e = {'bis': bis, 'tage': tage, 'titel_pct': round(rt * 100, 2) if rt is not None else None,
         'vergleich_pct': round(rb * 100, 2) if rb is not None else None}
    if fx_fehlt:
        e['fx_fehlt'] = True
    if tage == 0:  # am Tag des Rats gibt es noch keinen Verlauf; nur Kosten zu zählen hiesse, jeder Rat läge zuerst falsch
        e.update({'wert_chf': None, 'start': True})
        return e
    if rt is None or rb is None or not r.get('wert_chf') or r['richtung'] == 0:
        e['wert_chf'] = None
        if rt is None or rb is None:
            e['fehlt'] = True
        return e
    w0 = r['wert_chf']
    fin = r.get('fin_chf_jahr', 0.0) * tage / 365 if r['richtung'] == -1 else 0.0
    if r['richtung'] == -1:
        wert = w0 * (rb - rt) + fin - r.get('kosten_chf', 0.0)
    else:
        wert = w0 * (rt - rb) - r.get('kosten_chf', 0.0)
    e.update({'finanzierung_chf': round(fin, 2), 'kosten_chf': r.get('kosten_chf', 0.0), 'wert_chf': round(wert, 2), 'richtig': wert > 0})
    return e


def bewerten(r, reihen, welt, heute):
    ende = K.plus_tage(r['datum'], HORIZONTE['6M'])
    out = {**r, 'laufend': wert_bis(r, reihen, welt, min(heute, ende)), 'abgeschlossen': heute >= ende, 'h': {}}
    for h, tage in HORIZONTE.items():
        faellig = K.plus_tage(r['datum'], tage)
        out['h'][h] = wert_bis(r, reihen, welt, faellig) if faellig <= heute else {'faellig': faellig, 'offen': True}
        out['h'][h]['faellig'] = faellig
    return out


def _summe(werte):
    w = [e['wert_chf'] for e in werte if e.get('wert_chf') is not None]
    return {'n': len(w), 'richtig': sum(1 for x in w if x > 0), 'wert_chf': round(sum(w), 2)}


def betrag(x):
    return 'CHF ' + f"{abs(x):,.0f}".replace(',', "'")


def chf(x):
    return ('+' if round(x) > 0 else '−' if round(x) < 0 else '') + betrag(x)


def tag_ch(d):
    return f"{d[8:10]}.{d[5:7]}.{d[:4]}" if d else ''


def auswerten(raete, reihen, welt, heute):
    """Alle Ratschläge bewerten und zusammenfassen. Rückgabe für labor.json → bilanz."""
    liste = [bewerten(r, reihen, welt, heute) for r in raete]
    gerichtet = [x for x in liste if x['richtung'] != 0]
    lauf = _summe([x['laufend'] for x in gerichtet])
    bef = _summe([x['laufend'] for x in gerichtet if x.get('befolgt_am')])
    nicht = _summe([x['laufend'] for x in gerichtet if not x.get('befolgt_am')])
    fest = {h: _summe([x['h'][h] for x in gerichtet if not x['h'][h].get('offen')]) for h in HORIZONTE}
    offen = [x['h'][h]['faellig'] for x in gerichtet for h in HORIZONTE if x['h'][h].get('offen')]
    erster = min((x['datum'] for x in liste), default=None)
    if not liste:
        text = 'Noch kein Rat festgehalten. Die Bilanz beginnt mit dem nächsten Lauf nach einer Entscheidvorlage.'
    elif not lauf['n']:
        text = f"{len(liste)} Ratschläge seit {tag_ch(erster)} festgehalten. Die Bewertung beginnt mit dem nächsten Handelstag."
    else:
        text = (f"{len(gerichtet)} Ratschläge mit Richtung seit {tag_ch(erster)}: zusammen {chf(lauf['wert_chf'])} "
                f"gegenüber Nichtstun, {lauf['richtig']} von {lauf['n']} lagen bisher richtig.")
        if nicht['n']:
            w = nicht['wert_chf']
            text += f" Nicht befolgt: Halten hat dich bisher {betrag(w)} {'gekostet' if w > 0 else 'eingebracht'}."
        if fest['6M']['n'] < 30:
            text += ' Unter 30 Ratschlägen nach sechs Monaten ist das ein Zwischenstand.'
    return {'seit': erster, 'raete': liste, 'summe': {'laufend': lauf, 'befolgt': bef, 'nicht_befolgt': nicht, 'fest': fest},
            'naechste_faelligkeit': min(offen) if offen else None, 'text': text,
            'methode': ['Wert des Rats = befolgt minus gehalten, in Franken, bis sechs Monate nach dem Rat.',
                        'Aktien: Vergleich ist der Weltindex in Franken. CFDs: Vergleich ist Bargeld; die gesparte Finanzierung zählt für den Rat.',
                        'Kosten: Handelskosten laut Entscheidvorlage. Steuern und Dividenden sind nicht eingerechnet.',
                        'Befolgt: die Position verschwindet nach «schliessen» aus dem Depot (oder taucht nach «kaufen» auf).']}


def meldungen(bilanz, heute):
    """Inbox: ein Hinweis, wenn ein Rat einen Horizont erreicht (in den ersten Tagen danach)."""
    out = []
    for x in (bilanz or {}).get('raete') or []:
        if x['richtung'] == 0:
            continue
        for h, e in x['h'].items():
            if e.get('offen') or e.get('wert_chf') is None or not (heute >= e['faellig'] >= K.plus_tage(heute, -FRISCH_TAGE)):
                continue
            name = {'1M': '1 Monat', '3M': '3 Monaten', '6M': '6 Monaten'}[h]
            befolgt = 'befolgt' if x.get('befolgt_am') else 'nicht befolgt'
            out.append({'id': f"labor:rat:{x['id']}:{h}"[:120], 'zeit': e['faellig'], 'modul': 'labor', 'regel': 'rat', 'stufe': 'info',
                        'titel': f"Rat nach {name}: {x['name']} {ART_TEXT.get(x['art'], x['art'])}",
                        'text': (f"Rat vom {tag_ch(x['datum'])} ({befolgt}): {chf(e['wert_chf'])} gegenüber Nichtstun, "
                                 f"{'lag richtig' if e['wert_chf'] > 0 else 'lag falsch'}.")[:400], 'ziel': 'm-labor-bilanz'})
    return out
