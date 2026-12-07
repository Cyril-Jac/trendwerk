# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen», Teil B: Radar-Kandidat gegen die schwächste Depot-These.

Der Vergleich ist eine Gegenüberstellung, kein Auftrag: Er sagt, ob die These eines Kandidaten stärker ist als die schwächste
im Depot, und hält fest, ob die Mindesthaltedauer von sechs Monaten dort noch läuft. Reine Funktionen ohne Netz."""
from . import modell
from .modell import tag, zahl

VORSPRUNG_KLAR = 5.0        # Punkte Stärke, ab denen ein Kandidat «klar stärker» ist
SCHLECHT_GRENZE = -35.0     # schlechtes Szenario des Kandidaten nicht schlimmer als so viele Prozent (Regel des Topfs)


def schlecht_pct(these):
    kurs, w = zahl(these.get('kurs')), zahl(((these.get('szenarien') or {}).get('schlecht') or {}).get('wert'))
    return round((w / kurs - 1) * 100, 1) if kurs and w else None


def rangliste(bestand, stand):
    """Thesen eines Bestands, schwächste zuerst: [{sym, name, staerke, status, ergebnis}]."""
    out = []
    for sym, e in (modell.bestand_lesen(bestand).get('thesen') or {}).items():
        t = (e or {}).get('aktuell')
        if not isinstance(t, dict):
            continue
        s = ((stand or {}).get('titel') or {}).get(sym) or {}
        out.append({'sym': sym, 'name': t.get('name'), 'ergebnis': t.get('ergebnis'), 'status': s.get('status') or ('keine_these' if t.get('ergebnis') != 'these' else 'intakt'),
                    'staerke': modell.staerke(t, s.get('status')), 'erwartung_pct': t.get('erwartung_pct'), 'sicherheit_pct': t.get('sicherheit_pct')})
    return sorted(out, key=lambda x: (x['staerke'], x['sym']))


def vergleiche(kandidat, status_k, depot_these, status_d, heute, frei_ab=None):
    """Kandidat (Teil B) gegen eine Depot-These (Teil A)."""
    sk, sd = modell.staerke(kandidat, status_k), modell.staerke(depot_these, status_d)
    vorsprung = round(sk - sd, 1)
    sp = schlecht_pct(kandidat)
    gruende = []
    hat_these = kandidat.get('ergebnis') == 'these'
    if not hat_these:
        gruende.append('Der Kandidat hat keine eigene These')
    if hat_these and status_k not in (None, 'intakt'):
        gruende.append(f'Die These des Kandidaten steht auf «{status_k}»')
    if sp is not None and sp < SCHLECHT_GRENZE:
        gruende.append(f'Schlechtes Szenario des Kandidaten bei {sp:+.0f} %, die Regel erlaubt höchstens {SCHLECHT_GRENZE:.0f} %')
    if depot_these.get('ergebnis') != 'these':
        gruende.append('Im Depot steht ein Titel ohne eigene These')
    if status_d == 'verletzt':
        gruende.append('Die Depot-These ist verletzt')
    sauber = hat_these and status_k in (None, 'intakt') and (sp is None or sp >= SCHLECHT_GRENZE)
    if sauber and vorsprung >= VORSPRUNG_KLAR:
        urteil = 'klar_staerker'
    elif sauber and vorsprung > 1.0:
        urteil = 'staerker'
    elif vorsprung >= -1.0 and sauber:
        urteil = 'gleichauf'
    else:
        urteil = 'schwaecher'
    f, h = tag(frei_ab), tag(heute)
    offen = bool(f and h and f > h)
    if offen:
        gruende.append(f'Mindesthaltedauer im Depot läuft bis {f.isoformat()}: Der Vergleich ist bis dahin nur Information')
    zeile = lambda t, st: {'sym': t.get('sym'), 'name': t.get('name'), 'these': t.get('these'), 'ergebnis': t.get('ergebnis'), 'status': st,
                           'erwartung_pct': t.get('erwartung_pct'), 'sicherheit_pct': t.get('sicherheit_pct'), 'schlecht_pct': schlecht_pct(t),
                           'gegenthese': (t.get('gegenthese') or {}).get('text'), 'fassung': t.get('fassung'), 'stand': t.get('stand')}
    return {'kandidat': zeile(kandidat, status_k), 'depot': zeile(depot_these, status_d), 'staerke_kandidat': sk, 'staerke_depot': sd,
            'vorsprung': vorsprung, 'urteil': urteil, 'haltedauer_offen': offen, 'frei_ab': f.isoformat() if f else None, 'gruende': gruende, 'stand': heute}


def alle_vergleiche(bestand_a, bestand_b, stand, heute, frei_ab=None):
    """Jeder Kandidat aus Teil B gegen die schwächste Depot-These. `frei_ab`: {sym: Datum}, ab dem die Haltedauer erfüllt ist.
    Rückgabe {"schwaechste": {...} oder None, "rangliste_depot": [...], "vergleiche": [...]} – stärkster Kandidat zuerst."""
    rang = rangliste(bestand_a, stand)
    out = {'stand': heute, 'schwaechste': rang[0] if rang else None, 'rangliste_depot': rang, 'vergleiche': []}
    if not rang:
        return out
    a = modell.bestand_lesen(bestand_a)['thesen']
    schwach = a[rang[0]['sym']]['aktuell']
    titel = (stand or {}).get('titel') or {}
    for sym, e in (modell.bestand_lesen(bestand_b, 'B').get('thesen') or {}).items():
        k = (e or {}).get('aktuell')
        if isinstance(k, dict):
            out['vergleiche'].append(vergleiche(k, (titel.get(sym) or {}).get('status'), schwach, rang[0]['status'], heute, (frei_ab or {}).get(rang[0]['sym'])))
    out['vergleiche'].sort(key=lambda v: -v['vorsprung'])
    return out


def meldung(v, jetzt):
    """Inbox-Meldung, wenn ein Kandidat klar stärker ist als die schwächste Depot-These."""
    if v['urteil'] != 'klar_staerker':
        return None
    k, d = v['kandidat'], v['depot']
    return {'id': f"thesen:vergleich:{k['sym']}:{d['sym']}:f{k.get('fassung')}", 'modul': 'thesen', 'zeit': jetzt, 'stufe': 'hinweis', 'sym': k['sym'], 'name': k.get('name'),
            'titel': f"{k.get('name') or k['sym']}: These klar stärker als {d.get('name') or d['sym']}",
            'text': f"Stärke {v['staerke_kandidat']:+.1f} gegen {v['staerke_depot']:+.1f} Punkte." + (f" Haltedauer im Depot läuft bis {v['frei_ab']}." if v['haltedauer_offen'] else ''),
            'ziel': f"#thesen/{k['sym']}", 'status': 'vergleich'}
