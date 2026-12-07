# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen»: Datenmodell.

Eine These gehört der KI, nicht dem Anleger: Der Research-Agent bildet sie selbst oder stellt fest, dass es keine gibt
(`ergebnis` = "keine_these"). Es gibt keine Ein- oder Ausstiegsmarken und keine übernommenen Kursziele: Die drei Szenarien
tragen eine eigene Wertschätzung, hergeleitet aus Kennzahl × Vielfaches.

Ablage (Supabase, Tabelle tw_dateien):
  thesen.json    Teil A, Titel im Depot      {"schema", "stand", "thesen": {sym: {"aktuell": These, "fassungen": [Kurzfassung …]}}}
  thesen_b.json  Teil B, Radar-Kandidaten    gleiches Format
JSON-Schlüssel und feste Werte stehen ohne Umlaute (wie in der übrigen App), Texte mit echten Umlauten.
Reine Funktionen ohne Netz; getestet in tests/."""
import copy
import datetime as dt
import re

SCHEMA = 1
HORIZONT_MONATE = 6            # Anlagehorizont pro Entscheid und Mindesthaltedauer
VERFALL_TAGE = 45              # ohne Zahlentermin gilt eine Fassung höchstens so lange
VERFALL_NACH_ZAHLEN_TAGE = 7   # nach Quartalszahlen muss die These neu gefasst sein
SZENARIEN = ('gut', 'mittel', 'schlecht')
ERGEBNISSE = ('these', 'keine_these')
ROLLEN = ('bruch', 'ziel')     # bruch: Treffer verletzt die These; ziel: Treffer heisst, die These hat sich erfüllt
TYPEN = ('kurs', 'markt', 'kennzahl', 'frist', 'manuell')
VERGLEICHE = ('<', '<=', '>', '>=')
DATUM = re.compile(r'^\d{4}-\d{2}-\d{2}$')
URL = re.compile(r'^https://[^\s]+$')
# Felder, die nie in einer These stehen dürfen: Sie gehören dem Anleger, nicht dem Urteil der KI.
VERBOTEN = ('kaufgrund', 'einstand', 'einstieg', 'ausstieg', 'stopp', 'kaufzone', 'zielkurs', 'kursziel', 'gv_chf', 'gv_pct', 'stueck', 'wert_chf')


def tag(x):
    """ISO-Datum (JJJJ-MM-TT) → date, sonst None."""
    try:
        return dt.date.fromisoformat(str(x)[:10])
    except Exception:
        return None


def zahl(x):
    try:
        if x is None or x == '' or isinstance(x, bool):
            return None
        return float(x)
    except Exception:
        return None


def erwartung_pct(these):
    """Wahrscheinlichkeitsgewichtete Rendite in Prozent über sechs Monate gegenüber dem Kurs der Fassung."""
    kurs = zahl(these.get('kurs'))
    sz = these.get('szenarien') or {}
    if not kurs or kurs <= 0 or any(n not in sz for n in SZENARIEN):
        return None
    summe = 0.0
    for n in SZENARIEN:
        p, w = zahl(sz[n].get('p')), zahl(sz[n].get('wert'))
        if p is None or w is None:
            return None
        summe += p / 100.0 * (w / kurs - 1.0)
    return round(summe * 100.0, 1)


def verfall_datum(stand, naechste_zahlen=None):
    """Verfallsdatum einer Fassung: spätestens VERFALL_TAGE nach dem Stand, früher, wenn vorher Quartalszahlen kommen."""
    s = tag(stand)
    if not s:
        return None
    ende = s + dt.timedelta(days=VERFALL_TAGE)
    z = tag(naechste_zahlen)
    if z and z >= s:
        ende = min(ende, z + dt.timedelta(days=VERFALL_NACH_ZAHLEN_TAGE))
    return ende.isoformat()


def ist_verfallen(these, heute):
    v, h = tag(these.get('verfall')), tag(heute)
    return bool(v and h and h > v)


def staerke(these, status=None):
    """Eine Zahl für den Vergleich von Thesen: Erwartung in Prozentpunkten, gewichtet mit der Sicherheit.
    Ohne These 0. Eine verletzte These ist immer die schwächste; «beobachten» kostet zwei Punkte."""
    if not these or these.get('ergebnis') != 'these':
        return 0.0
    if status == 'verletzt':
        return -100.0
    e = zahl(these.get('erwartung_pct'))
    if e is None:
        e = erwartung_pct(these) or 0.0
    s = zahl(these.get('sicherheit_pct')) or 50.0
    wert = e * max(0.0, min(s, 100.0)) / 100.0
    if status == 'beobachten':
        wert -= 2.0
    return round(wert, 1)


# ---------------------------------------------------------------- Prüfung des Formats
def _alle_schluessel(o, pfad=''):
    if isinstance(o, dict):
        for k, v in o.items():
            yield k, pfad + '/' + k
            yield from _alle_schluessel(v, pfad + '/' + k)
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from _alle_schluessel(v, f'{pfad}[{i}]')


def kriterium_fehler(k, i=0):
    f, wo = [], f"kriterien[{i}]"
    if not isinstance(k, dict):
        return [wo + ': kein Objekt']
    if not re.match(r'^[a-z0-9_-]{1,40}$', str(k.get('id') or '')):
        f.append(wo + ': id fehlt oder ist ungültig (Kleinbuchstaben, Ziffern, _ und -)')
    if k.get('rolle') not in ROLLEN:
        f.append(wo + ': rolle muss "bruch" oder "ziel" sein')
    typ = k.get('typ')
    if typ not in TYPEN:
        return f + [wo + ': typ unbekannt']
    if not str(k.get('text') or '').strip():
        f.append(wo + ': text fehlt')
    if not str(k.get('quelle') or '').strip():
        f.append(wo + ': quelle fehlt (z. B. "yahoo:SYM", "polymarket:slug", "kennzahlen:rev90", "zahlentermin", "research")')
    if typ in ('kurs', 'markt', 'kennzahl'):
        if not str(k.get('kennzahl') or '').strip():
            f.append(wo + ': kennzahl fehlt')
        if k.get('vergleich') not in VERGLEICHE:
            f.append(wo + ': vergleich muss <, <=, > oder >= sein')
        if zahl(k.get('schwelle')) is None:
            f.append(wo + ': schwelle fehlt')
        q = str(k.get('quelle') or '')
        if typ == 'kurs' and not q.startswith('yahoo:'):
            f.append(wo + ': quelle eines Kurs-Kriteriums beginnt mit "yahoo:"')
        if typ == 'markt':
            if not q.startswith('polymarket:'):
                f.append(wo + ': quelle eines Markt-Kriteriums beginnt mit "polymarket:"')
            s = zahl(k.get('schwelle'))
            if s is not None and not 0 <= s <= 1:
                f.append(wo + ': schwelle eines Markt-Kriteriums liegt zwischen 0 und 1')
        if typ == 'kennzahl' and not q.startswith('kennzahlen:'):
            f.append(wo + ': quelle eines Kennzahl-Kriteriums beginnt mit "kennzahlen:"')
        if k.get('wochen') is not None and not (isinstance(k['wochen'], int) and 1 <= k['wochen'] <= 26):
            f.append(wo + ': wochen ist eine ganze Zahl von 1 bis 26')
    if typ == 'frist' and not DATUM.match(str(k.get('datum') or '')):
        f.append(wo + ': datum fehlt (JJJJ-MM-TT)')
    if typ == 'manuell':
        if not isinstance(k.get('erfuellt'), bool):
            f.append(wo + ': erfuellt muss true oder false sein')
        if not DATUM.match(str(k.get('geprueft') or '')):
            f.append(wo + ': geprueft fehlt (JJJJ-MM-TT)')
        if not str(k.get('beleg') or '').strip():
            f.append(wo + ': beleg fehlt')
    return f


def fehler(these):
    """Liste der Formatfehler einer These (leer = gültig). Inhaltliche Qualität prüft qualitaet.py."""
    f = []
    if not isinstance(these, dict):
        return ['These ist kein Objekt']
    for feld in ('sym', 'name', 'stand', 'verfall', 'fassung', 'teil', 'ergebnis'):
        if these.get(feld) in (None, ''):
            f.append(f'{feld} fehlt')
    if these.get('teil') not in ('A', 'B'):
        f.append('teil muss "A" (Depot) oder "B" (Radar) sein')
    if these.get('ergebnis') not in ERGEBNISSE:
        f.append('ergebnis muss "these" oder "keine_these" sein')
    for feld in ('stand', 'verfall'):
        if these.get(feld) and not DATUM.match(str(these[feld])):
            f.append(f'{feld} ist kein Datum JJJJ-MM-TT')
    if tag(these.get('stand')) and tag(these.get('verfall')) and tag(these['verfall']) <= tag(these['stand']):
        f.append('verfall liegt nicht nach stand')
    if not isinstance(these.get('fassung'), int) or isinstance(these.get('fassung'), bool) or (these.get('fassung') or 0) < 1:
        f.append('fassung ist eine ganze Zahl ab 1')
    for k, pfad in _alle_schluessel(these):
        if k.lower() in VERBOTEN:
            f.append(f'Feld {pfad} gehört nicht in eine These (Kaufgrund, Einstand, Marken und Kursziele bleiben draussen)')
    if not str(these.get('these') or '').strip():
        f.append('these fehlt (bei "keine_these": ein Satz, warum es keine gibt)')
    belege = these.get('belege') if isinstance(these.get('belege'), list) else []
    ids = set()
    for i, b in enumerate(belege):
        if not isinstance(b, dict):
            f.append(f'belege[{i}]: kein Objekt')
            continue
        if not b.get('id') or b['id'] in ids:
            f.append(f'belege[{i}]: id fehlt oder ist doppelt')
        ids.add(b.get('id'))
        if not str(b.get('aussage') or '').strip():
            f.append(f'belege[{i}]: aussage fehlt')
        q = b.get('quelle') if isinstance(b.get('quelle'), dict) else {}
        if not URL.match(str(q.get('url') or '')) or not str(q.get('titel') or '').strip():
            f.append(f'belege[{i}]: quelle braucht titel und url (https)')
        if not DATUM.match(str(b.get('datum') or '')):
            f.append(f'belege[{i}]: datum fehlt (JJJJ-MM-TT)')
    g = these.get('gegenthese') if isinstance(these.get('gegenthese'), dict) else {}
    if not str(g.get('text') or '').strip():
        f.append('gegenthese.text fehlt (Pflicht, auch ohne eigene These)')
    if these.get('ergebnis') == 'these':
        if len(str(these.get('these') or '').strip()) > 320:
            f.append('these ist länger als ein Satz (höchstens 320 Zeichen)')
        tr = these.get('treiber') if isinstance(these.get('treiber'), list) else []
        if not 1 <= len(tr) <= 5:
            f.append('treiber: 1 bis 5 Einträge')
        for i, t in enumerate(tr):
            if not isinstance(t, dict) or not str(t.get('text') or '').strip():
                f.append(f'treiber[{i}]: text fehlt')
            elif not t.get('belege') or any(b not in ids for b in t['belege']):
                f.append(f'treiber[{i}]: belege verweist auf keinen vorhandenen Beleg')
        kurs = zahl(these.get('kurs'))
        if not kurs or kurs <= 0:
            f.append('kurs fehlt')
        if not str(these.get('waehrung') or '').strip():
            f.append('waehrung fehlt')
        sz = these.get('szenarien') if isinstance(these.get('szenarien'), dict) else {}
        psum = 0.0
        for n in SZENARIEN:
            s = sz.get(n)
            if not isinstance(s, dict):
                f.append(f'szenarien.{n} fehlt')
                continue
            p, w = zahl(s.get('p')), zahl(s.get('wert'))
            if p is None or not 1 <= p <= 98:
                f.append(f'szenarien.{n}.p fehlt oder liegt ausserhalb 1 bis 98')
            psum += p or 0
            if w is None or w <= 0:
                f.append(f'szenarien.{n}.wert fehlt')
            if not str(s.get('text') or '').strip():
                f.append(f'szenarien.{n}.text fehlt')
            h = s.get('herleitung') if isinstance(s.get('herleitung'), dict) else None
            if not h or zahl(h.get('wert')) is None or zahl(h.get('vielfaches')) is None or not str(h.get('kennzahl') or '').strip():
                f.append(f'szenarien.{n}.herleitung fehlt (kennzahl, wert, vielfaches): eigene Wertschätzung, kein übernommenes Kursziel')
            elif w:
                soll = zahl(h['wert']) * zahl(h['vielfaches']) * (zahl(h.get('faktor')) or 1.0)
                if abs(soll / w - 1.0) > 0.02:
                    f.append(f'szenarien.{n}: wert {w} passt nicht zur Herleitung ({round(soll, 2)}), Abweichung über 2 %')
        if all(isinstance(sz.get(n), dict) for n in SZENARIEN):
            if abs(psum - 100.0) > 0.01:
                f.append(f'Wahrscheinlichkeiten der Szenarien ergeben {psum:g} statt 100')
            w = [zahl(sz[n].get('wert')) or 0 for n in SZENARIEN]
            if not w[0] > w[1] > w[2]:
                f.append('szenarien: gut > mittel > schlecht verlangt')
        e = erwartung_pct(these)
        if e is not None and zahl(these.get('erwartung_pct')) is not None and abs(e - zahl(these['erwartung_pct'])) > 1.5:
            f.append(f"erwartung_pct {these['erwartung_pct']} weicht von der Rechnung aus den Szenarien ab ({e})")
        s = zahl(these.get('sicherheit_pct'))
        if s is None or not 50 <= s <= 90:
            f.append('sicherheit_pct liegt zwischen 50 und 90')
        kr = these.get('kriterien') if isinstance(these.get('kriterien'), list) else []
        if len([k for k in kr if isinstance(k, dict) and k.get('rolle') == 'bruch']) < 2:
            f.append('kriterien: mindestens zwei Bruchkriterien')
        if not any(isinstance(k, dict) and k.get('rolle') == 'bruch' and k.get('typ') in ('kurs', 'markt', 'kennzahl') for k in kr):
            f.append('kriterien: mindestens ein Bruchkriterium, das ein Programm ohne Recherche prüfen kann (kurs, markt oder kennzahl)')
        kid = [k.get('id') for k in kr if isinstance(k, dict)]
        if len(kid) != len(set(kid)):
            f.append('kriterien: id doppelt')
        for i, k in enumerate(kr):
            f += kriterium_fehler(k, i)
    else:
        if these.get('szenarien'):
            f.append('ohne These keine Szenarien (ergebnis "keine_these")')
        for i, k in enumerate(these.get('kriterien') or []):
            f += kriterium_fehler(k, i)
    for i, m in enumerate(these.get('maerkte') or []):
        if not isinstance(m, dict) or not m.get('slug') or zahl(m.get('basis')) is None or not 0 <= zahl(m['basis']) <= 1 \
                or m.get('richtung') not in (1, -1) or zahl(m.get('wirkung_pct')) is None or not DATUM.match(str(m.get('verknuepft') or '')):
            f.append(f'maerkte[{i}]: slug, basis (0 bis 1), richtung (1 oder -1), wirkung_pct und verknuepft (Datum) verlangt')
    for i, e in enumerate(these.get('ereignisse') or []):
        if not isinstance(e, dict) or not str(e.get('text') or '').strip() or not re.match(r'^\d{4}-\d{2}(-\d{2})?$', str(e.get('datum') or '')):
            f.append(f'ereignisse[{i}]: datum (JJJJ-MM-TT oder JJJJ-MM) und text verlangt')
    if (these.get('fassung') or 1) > 1:
        a = these.get('aenderung') if isinstance(these.get('aenderung'), dict) else {}
        if not a.get('was') or not str(a.get('warum') or '').strip():
            f.append('aenderung fehlt: ab Fassung 2 steht dort, was sich geändert hat (was) und warum')
    return f


# ---------------------------------------------------------------- Fassungen
def kurzfassung(these, abgeloest=None, status=None):
    """Was der Zeitstrahl von einer Fassung behält."""
    return {'fassung': these.get('fassung'), 'stand': these.get('stand'), 'ergebnis': these.get('ergebnis'), 'these': these.get('these'),
            'erwartung_pct': these.get('erwartung_pct'), 'sicherheit_pct': these.get('sicherheit_pct'), 'kurs': these.get('kurs'),
            'waehrung': these.get('waehrung'), 'aenderung': these.get('aenderung'), 'abgeloest': abgeloest, 'status_am_ende': status}


def unterschied(alt, neu):
    """Was sich zwischen zwei Fassungen maschinell feststellen lässt (das «warum» liefert der Research-Agent)."""
    was = []
    if not alt:
        return ['Erste Fassung']
    if alt.get('ergebnis') != neu.get('ergebnis'):
        was.append('Neu eine eigene These' if neu.get('ergebnis') == 'these' else 'Keine eigene These mehr')
    elif (alt.get('these') or '').strip() != (neu.get('these') or '').strip():
        was.append('These neu formuliert')
    ea, en = zahl(alt.get('erwartung_pct')), zahl(neu.get('erwartung_pct'))
    if ea is not None and en is not None and abs(en - ea) >= 1.0:
        was.append(f"Erwartung {ea:+.1f} % → {en:+.1f} %")
    for n in SZENARIEN:
        a, b = ((alt.get('szenarien') or {}).get(n) or {}), ((neu.get('szenarien') or {}).get(n) or {})
        pa, pb = zahl(a.get('p')), zahl(b.get('p'))
        if pa is not None and pb is not None and abs(pb - pa) >= 5:
            was.append(f"Szenario {n}: Wahrscheinlichkeit {pa:g} % → {pb:g} %")
        wa, wb = zahl(a.get('wert')), zahl(b.get('wert'))
        if wa and wb and abs(wb / wa - 1) >= 0.05:
            was.append(f"Szenario {n}: Wert {wa:g} → {wb:g}")
    ka = {k.get('id'): k for k in alt.get('kriterien') or [] if isinstance(k, dict)}
    kb = {k.get('id'): k for k in neu.get('kriterien') or [] if isinstance(k, dict)}
    for i in kb:
        if i not in ka:
            was.append(f'Kriterium neu: {i}')
        elif zahl(ka[i].get('schwelle')) != zahl(kb[i].get('schwelle')) or ka[i].get('datum') != kb[i].get('datum'):
            was.append(f'Kriterium angepasst: {i}')
    for i in ka:
        if i not in kb:
            was.append(f'Kriterium gestrichen: {i}')
    ta = {(t.get('text') or '').strip() for t in alt.get('treiber') or [] if isinstance(t, dict)}
    tb = {(t.get('text') or '').strip() for t in neu.get('treiber') or [] if isinstance(t, dict)}
    if ta != tb:
        was.append('Treiber geändert')
    if (alt.get('gegenthese') or {}).get('text') != (neu.get('gegenthese') or {}).get('text'):
        was.append('Gegenthese geändert')
    return was or ['Bestätigt, keine wesentliche Änderung']


def leerer_bestand(teil='A'):
    return {'schema': SCHEMA, 'teil': teil, 'stand': None, 'thesen': {}}


def bestand_lesen(inhalt, teil='A'):
    """Macht aus dem Inhalt von thesen.json / thesen_b.json einen gültigen Bestand (leer oder kaputt → leerer Bestand)."""
    if isinstance(inhalt, dict) and isinstance(inhalt.get('thesen'), dict):
        b = copy.deepcopy(inhalt)
        b.setdefault('schema', SCHEMA)
        b.setdefault('teil', teil)
        return b
    return leerer_bestand(teil)


def einbauen(bestand, neu, heute, status_alt=None, naechste_zahlen=None):
    """Legt eine neue Fassung in den Bestand: zählt die Fassung hoch, ergänzt Verfall, Erwartung und die maschinell
    feststellbaren Änderungen und schiebt die alte Fassung in den Zeitstrahl. Gibt (bestand, these) zurück; nichts wird gelöscht."""
    bestand = bestand_lesen(bestand, neu.get('teil') or 'A')
    neu = copy.deepcopy(neu)
    sym = neu.get('sym')
    eintrag = bestand['thesen'].get(sym) or {'aktuell': None, 'fassungen': []}
    alt = eintrag.get('aktuell')
    neu['schema'] = SCHEMA
    neu['fassung'] = (alt.get('fassung') or 0) + 1 if alt else 1
    neu['stand'] = neu.get('stand') or heute
    neu['horizont_monate'] = HORIZONT_MONATE
    if not neu.get('verfall'):
        neu['verfall'] = verfall_datum(neu['stand'], naechste_zahlen)
    if neu.get('ergebnis') == 'these':
        neu['erwartung_pct'] = erwartung_pct(neu)
    a = neu.get('aenderung') if isinstance(neu.get('aenderung'), dict) else {}
    auto = unterschied(alt, neu)
    a['gegen_fassung'] = alt.get('fassung') if alt else None
    a['was'] = list(dict.fromkeys(list(a.get('was') or []) + auto)) if alt else auto
    a.setdefault('warum', 'Erste Fassung' if not alt else '')
    neu['aenderung'] = a
    if alt:
        eintrag['fassungen'] = (eintrag.get('fassungen') or []) + [kurzfassung(alt, abgeloest=neu['stand'], status=status_alt)]
    eintrag['aktuell'] = neu
    bestand['thesen'][sym] = eintrag
    bestand['stand'] = heute
    return bestand, neu
