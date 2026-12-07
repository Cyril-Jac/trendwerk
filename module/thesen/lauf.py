# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen»: Befehle.

  python3 -m module.thesen.lauf pruefen [--trocken]            Prüfer (GitHub Action): Thesen aus dem Gedächtnis lesen, gegen neue Daten prüfen,
                                                        thesen_stand.json und thesen_inbox.json zurückschreiben
  python3 -m module.thesen.lauf offen                          Was der Wochenlauf recherchieren soll (Titel ohne These, verfallen, verletzt, Check fällig)
  python3 -m module.thesen.lauf qualitaet <datei> [sigma6]     Qualitätsprüfung einer oder mehrerer Thesen eines Research-Agenten (Ausgang 1 bei Fehlern)
  python3 -m module.thesen.lauf einbauen <datei> [--trocken]   Geprüfte Thesen als neue Fassung ins Gedächtnis legen (thesen.json / thesen_b.json)
  python3 -m module.thesen.lauf check <datei> [--trocken]      Ergebnis eines Thesen-Checks nach Quartalszahlen ablegen
Schlüssel: Umgebungsvariable TRENDWERK_KEY (oder TW_KEY). Aufruf aus dem Stamm des Repos."""
import datetime as dt
import json
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

from . import modell, pruefer, qualitaet, quellen, vergleich

DATEI = {'A': 'thesen.json', 'B': 'thesen_b.json'}
STAND, INBOX = 'thesen_stand.json', 'thesen_inbox.json'


def heute_zh():
    return dt.datetime.now(ZoneInfo('Europe/Zurich')).date().isoformat()


def jetzt_utc():
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def bestaende(g):
    return modell.bestand_lesen(g.datei(DATEI['A']), 'A'), modell.bestand_lesen(g.datei(DATEI['B']), 'B')


def pruefen(g, heute=None, jetzt=None, hole=quellen.hole, trocken=False):
    """Ein Prüflauf. Rückgabe (stand, inbox, neue_meldungen)."""
    heute, jetzt = heute or heute_zh(), jetzt or jetzt_utc()
    a, b = bestaende(g)
    alt = g.datei(STAND)
    alt = alt if isinstance(alt, dict) else {}
    daten, frei, hinweise = quellen.sammle([a, b], g, heute, alt, hole=hole)
    stand, meldungen, _ = pruefer.lauf(a, b, daten, heute, alt, jetzt)
    v = vergleich.alle_vergleiche(a, b, stand, heute, frei)
    stand['vergleich'] = v
    meldungen += [m for m in (vergleich.meldung(x, jetzt) for x in v['vergleiche']) if m]
    stand['zahlen'] = {s: z.get('naechste') for s, z in daten['zahlen'].items() if z.get('naechste')} or (alt.get('zahlen') or {})
    stand['hinweise'] = hinweise
    inbox, neu = pruefer.inbox_fortschreiben(g.datei(INBOX), meldungen, jetzt)
    if not trocken:
        g.schreiben({STAND: stand, INBOX: inbox})
    return stand, inbox, neu


def offen(g, heute=None):
    """Aufgaben für den Wochenlauf, wichtigste zuerst: [{id, art, teil, sym, name, grund}]."""
    heute = heute or heute_zh()
    a, b = bestaende(g)
    stand = g.datei(STAND)
    stand = stand if isinstance(stand, dict) else {}
    out = [dict(x, teil=((stand.get('titel') or {}).get(x['sym']) or {}).get('teil')) for x in stand.get('auftraege') or []]
    da = {x['id'] for x in out}
    sb = g.datei('steckbriefe.json') or []
    for s in sb if isinstance(sb, list) else []:
        sym = s.get('sym')
        teil = 'A' if s.get('im_depot') else 'B'
        e = ((a if teil == 'A' else b)['thesen'].get(sym) or {}).get('aktuell')
        anderswo = ((b if teil == 'A' else a)['thesen'].get(sym) or {}).get('aktuell')
        if sym and not e:
            grund = 'Titel ist neu im Depot: These als Teil A neu fassen' if anderswo and teil == 'A' else 'Noch keine These'
            out.append({'id': f'these-{sym}-f1', 'art': 'these', 'teil': teil, 'sym': sym, 'name': s.get('name'), 'grund': grund})
        elif e and modell.ist_verfallen(e, heute) and f"these-{sym}-f{e['fassung'] + 1}" not in da:
            out.append({'id': f"these-{sym}-f{e['fassung'] + 1}", 'art': 'these', 'teil': teil, 'sym': sym, 'name': s.get('name'), 'grund': 'Fassung verfallen: neu fassen'})
    rang = {'thesencheck': 0, 'kriteriumcheck': 1, 'these': 2}
    out.sort(key=lambda x: (rang.get(x['art'], 9), 0 if x.get('teil') == 'A' else 1, x['sym']))
    return list({x['id']: x for x in out}.values())


def lies_thesen(pfad):
    d = json.loads(Path(pfad).read_text(encoding='utf-8'))
    return d if isinstance(d, list) else [d]


def einbauen(g, thesen, heute=None, trocken=False):
    """Prüft jede These und legt die gültigen als neue Fassung ab. Rückgabe [(sym, ok, fehler, warnungen)]."""
    heute = heute or heute_zh()
    best = dict(zip('AB', bestaende(g)))
    stand = g.datei(STAND)
    titel = (stand.get('titel') if isinstance(stand, dict) else None) or {}
    termine = g.datei('zahlen_termine.json') or {}
    bericht, geaendert = [], set()
    for t in thesen:
        teil, sym = t.get('teil'), t.get('sym')
        if teil not in best:
            bericht.append((sym, False, ['teil muss "A" oder "B" sein'], []))
            continue
        alt = (best[teil]['thesen'].get(sym) or {}).get('aktuell')
        roh = {k: v for k, v in t.items() if k not in ('fassung', 'verfall', 'schema', 'erwartung_pct')}
        neu_b, neu = modell.einbauen(best[teil], roh, heute, status_alt=(titel.get(sym) or {}).get('status'),
                                     naechste_zahlen=(termine.get(sym) or {}).get('naechste') if isinstance(termine, dict) else None)
        q = qualitaet.pruefe(neu, heute, sigma6=t.get('_sigma6'), konsens_ziel=t.get('_konsens_ziel'), vorher=alt)
        bericht.append((sym, q['ok'], q['fehler'], q['warnungen']))
        if q['ok']:
            neu.pop('_sigma6', None), neu.pop('_konsens_ziel', None)
            best[teil] = neu_b
            geaendert.add(teil)
    if geaendert and not trocken:
        g.schreiben({DATEI[t]: best[t] for t in geaendert}, lauf='thesen-wochenlauf')
    return bericht


def check_ablegen(g, checks, trocken=False):
    """Legt Thesen-Checks ({sym, zahlen_datum, datum, these, urteil, bruch_erfuellt, beleg, quellen}) im Bestand ab."""
    best = dict(zip('AB', bestaende(g)))
    geaendert = set()
    for c in checks:
        if c.get('these') not in ('stuetzt', 'neutral', 'gefaehrdet') or not modell.tag(c.get('zahlen_datum')) or not modell.tag(c.get('datum')):
            raise ValueError(f"Check {c.get('sym')}: these (stuetzt|neutral|gefaehrdet), zahlen_datum und datum verlangt")
        for teil in 'AB':
            if c.get('sym') in best[teil]['thesen']:
                liste = best[teil].setdefault('checks', {}).setdefault(c['sym'], [])
                liste[:] = [x for x in liste if x.get('zahlen_datum') != c['zahlen_datum']] + [c]
                geaendert.add(teil)
    if geaendert and not trocken:
        g.schreiben({DATEI[t]: best[t] for t in geaendert}, lauf='thesen-wochenlauf')
    return sorted(geaendert)


def main(argv=None):
    a = [x for x in (argv if argv is not None else sys.argv[1:]) if not x.startswith('--')]
    trocken = '--trocken' in (argv if argv is not None else sys.argv)
    if not a or a[0] not in ('pruefen', 'offen', 'qualitaet', 'einbauen', 'check'):
        print(__doc__)
        return 1
    if a[0] == 'qualitaet':
        schlecht = 0
        for t in lies_thesen(a[1]):
            if not t.get('fassung'):          # Rohfassung eines Agenten: Fassung, Verfall und Erwartung wie beim Einbauen ergänzen
                _, t = modell.einbauen(None, t, t.get('stand') or heute_zh())
            q = qualitaet.pruefe(t, sigma6=float(a[2]) if len(a) > 2 else t.get('_sigma6'), konsens_ziel=t.get('_konsens_ziel'))
            schlecht += not q['ok']
            print(f"{t.get('sym')}: {'ok' if q['ok'] else 'FEHLER'}")
            for f in q['fehler']:
                print('  Fehler:', f)
            for w in q['warnungen']:
                print('  Hinweis:', w)
        return 1 if schlecht else 0
    if not quellen.schluessel():
        print('ERGEBNIS: kein Schlüssel (TRENDWERK_KEY fehlt): nichts geprüft')
        return 3
    g = quellen.Gedaechtnis()
    try:
        if a[0] == 'pruefen':
            stand, _, neu = pruefen(g, trocken=trocken)
            z = stand['zaehler']
            print(f"ERGEBNIS: {len(stand['titel'])} Thesen geprüft ({z['intakt']} intakt, {z['beobachten']} beobachten, {z['verletzt']} verletzt, "
                  f"{z['erfuellt']} erfüllt, {z['keine_these']} ohne These), {len(neu)} neue Meldungen, {len(stand['auftraege'])} Aufträge"
                  + (f", Hinweise: {len(stand['hinweise'])}" if stand['hinweise'] else '') + (' (trocken, nichts geschrieben)' if trocken else ''))
        elif a[0] == 'offen':
            print(json.dumps(offen(g), ensure_ascii=False, indent=1))
        elif a[0] == 'einbauen':
            bericht = einbauen(g, lies_thesen(a[1]), trocken=trocken)
            for sym, ok, fehler, warn in bericht:
                print(f"{sym}: {'eingebaut' if ok else 'ABGELEHNT'}")
                for f in fehler:
                    print('  Fehler:', f)
                for w in warn:
                    print('  Hinweis:', w)
            return 0 if all(ok for _, ok, _, _ in bericht) else 1
        else:
            print('ERGEBNIS: Checks abgelegt in Teil', ', '.join(check_ablegen(g, lies_thesen(a[1]), trocken=trocken)) or '–')
    except Exception as e:
        print(f'ERGEBNIS: Fehler ({str(e)[:200]})')
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
