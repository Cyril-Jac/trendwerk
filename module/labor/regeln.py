# -*- coding: utf-8 -*-
"""Regel-Wächter: prüft Cyrils Depotregeln maschinell und baut daraus die Regelampel und die Meldungen für die Inbox.
Regeln: Mindesthaltedauer, höchstens zwei Titel pro Trend (und höchstens drei Trends), keine neuen CFDs, kein Hebel im Aktientopf,
Mindestgrösse je Position. Eingaben kommen zur Laufzeit aus Supabase; die Schwellen stehen in STANDARD und lassen sich über die
Einstellungen der App (ich/einstellungen → werte) überschreiben. Reine Funktionen."""
import re

from . import kurse as K

STANDARD = {
    'min_halte_tage': 182,          # sechs Monate
    'max_titel_pro_trend': 2,
    'max_trends': 3,
    'min_position_chf': None,       # persönlicher Wert: kommt nur aus den Einstellungen der App (ich/einstellungen → werte)
    'regeln_seit': '2026-12-01',    # ab diesem Tag gelten die Regeln; älteres ist Bestand und wird nur gezeigt
    'frisch_tage': 45,              # so lange gilt ein Verstoss in den Trades als neu (danach nur noch in der Liste)
}
HEBEL = re.compile(r'(leverag|gehebelt|hebel|\b[2-5]x\b|x[2-5]\b|daily (long|short)|\bshort\b|turbo|knock|mini[- ]future|warrant|optionsschein|faktor|\bcall\b|\bput\b)', re.I)
OK, WARN, VERSTOSS = 'ok', 'warn', 'verstoss'
RANG = {OK: 0, WARN: 1, VERSTOSS: 2}


def einstellungen(werte=None):
    """Schwellen aus den Einstellungen der App übernehmen, soweit dort gesetzt."""
    e = dict(STANDARD)
    for k, v in (werte or {}).items():
        if k in e and v not in (None, ''):
            try:
                e[k] = str(v)[:10] if k == 'regeln_seit' else (float(v) if k == 'min_position_chf' else int(float(v)))
            except (TypeError, ValueError):
                pass
    return e


def _schluessel(*teile):
    """Fester Schlüssel je Anlass im Format der Inbox des Kerns (labor:<regel>:<rest>), damit nichts doppelt erscheint."""
    return ('labor:' + ':'.join(re.sub(r'[^A-Za-z0-9_.-]+', '_', str(t)) for t in teile))[:120]


def _pruefung(id_, titel, regel, faelle, text_ok, text_schlecht, bestand=None):
    status = max((f['stufe'] for f in faelle), key=RANG.get, default=OK)
    return {'id': id_, 'titel': titel, 'regel': regel, 'status': status, 'text': text_schlecht if faelle else text_ok,
            'faelle': faelle, 'bestand': bestand or []}


def ist_cfd(p):
    return bool(p.get('cfd')) or str(p.get('art', '')).upper() == 'CFD' or 'CFD' in str(p.get('name', '')).upper().split()


def pruefen(positionen, verkaeufe, heute, werte=None, kern=()):
    """positionen: [{sym, name, cfd, seit, treiber, wert_chf}] (Trading-Topf, ohne Kern).
    verkaeufe: geschlossene oder teilweise verkaufte Positionen [{name, von, datum, tage}] aus coach.positionen.
    Rückgabe {'ampel', 'pruefungen', 'meldungen'}."""
    e = einstellungen(werte)
    seit, kern = e['regeln_seit'], set(kern)
    pos = [p for p in positionen if p.get('sym') not in kern]
    aktien = [p for p in pos if not ist_cfd(p)]
    out = []
    fall = lambda stufe, name, text, *key: {'stufe': stufe, 'name': name, 'text': text, 'schluessel': _schluessel(*key)}

    # 1. Mindesthaltedauer
    f, alt = [], []
    for v in verkaeufe:
        if v['tage'] >= e['min_halte_tage']:
            continue
        eintrag = fall(VERSTOSS if K.tage_zwischen(v['datum'], heute) <= e['frisch_tage'] else WARN, v['name'],
                       f"verkauft am {v['datum']} nach {v['tage']} Tagen, verlangt sind {e['min_halte_tage']}", 'haltedauer', v['name'], v['datum'])
        (f if v['datum'] >= seit else alt).append(eintrag)
    out.append(_pruefung('haltedauer', 'Mindesthaltedauer', f"Mindestens {round(e['min_halte_tage'] / 30.4)} Monate halten", f,
                         f"Kein Verkauf vor {e['min_halte_tage']} Tagen seit {seit}.", f"{len(f)} Verkauf/Verkäufe vor Ablauf der Mindesthaltedauer.",
                         [{'name': a['name'], 'text': a['text']} for a in alt][-8:]))

    # 2. Höchstens zwei Titel pro Trend, höchstens drei Trends
    trends = {}
    for p in pos:
        trends.setdefault(p.get('treiber') or 'ohne Trend', []).append(p.get('name') or p.get('sym'))
    f = [fall(VERSTOSS, t, f"{len(n)} Titel im Trend «{t}» ({', '.join(sorted(n))}), erlaubt sind {e['max_titel_pro_trend']}", 'trend', t, len(n))
         for t, n in sorted(trends.items()) if len(n) > e['max_titel_pro_trend'] and t != 'ohne Trend']
    echte = [t for t in trends if t != 'ohne Trend']
    if len(echte) > e['max_trends']:
        f.append(fall(WARN, 'Trends', f"{len(echte)} Trends im Topf ({', '.join(sorted(echte))}), vorgesehen sind höchstens {e['max_trends']}", 'trends', len(echte)))
    if 'ohne Trend' in trends:
        f.append(fall(WARN, 'ohne Trend', f"ohne zugeordneten Trend: {', '.join(sorted(trends['ohne Trend']))}", 'ohne_trend', len(trends['ohne Trend'])))
    out.append(_pruefung('trend', 'Titel pro Trend', f"Höchstens {e['max_trends']} Trends, je 1 bis {e['max_titel_pro_trend']} Titel", f,
                         f"{len(echte)} Trends, keiner mit mehr als {e['max_titel_pro_trend']} Titeln.", 'Zu viele Titel in einem Trend oder zu viele Trends.'))

    # 3. Keine neuen CFDs
    cfd = [p for p in pos if ist_cfd(p)]
    f = [fall(VERSTOSS, p.get('name') or p['sym'], f"CFD eröffnet am {p.get('seit')}, nach dem Stichtag {seit}", 'cfd', p['sym'], p.get('seit'))
         for p in cfd if str(p.get('seit') or '') >= seit]
    out.append(_pruefung('cfd', 'Keine neuen CFDs', 'Keine neuen CFDs; der Bestand läuft nach Ausstiegsplan aus', f,
                         (f"Kein neuer CFD seit {seit}." + (f" {len(cfd)} aus dem Bestand laufen noch." if cfd else '')), f"{len(f)} neuer CFD seit {seit}.",
                         [{'name': p.get('name') or p['sym'], 'text': f"Bestand seit {p.get('seit')}"} for p in cfd if str(p.get('seit') or '') < seit]))

    # 4. Kein Hebel im Aktientopf
    f = [fall(VERSTOSS, p.get('name') or p['sym'], 'Produkt mit Hebel im Aktientopf (am Namen erkannt)', 'hebel', p['sym'])
         for p in aktien if HEBEL.search(str(p.get('name') or ''))]
    out.append(_pruefung('hebel', 'Kein Hebel im Aktientopf', 'Im Aktientopf nur ungehebelte Titel; Hebel gibt es nur im Kern', f,
                         'Kein gehebeltes Produkt im Aktientopf.', f"{len(f)} gehebeltes Produkt im Aktientopf."))

    # 5. Mindestgrösse je Position
    f, grenze = [], e['min_position_chf']
    if grenze is None:
        f.append(fall(WARN, 'Einstellung fehlt', 'Mindestgrösse ist in den Einstellungen der App nicht gesetzt (min_position_chf)', 'groesse_fehlt'))
    for p in aktien if grenze is not None else []:
        w = p.get('wert_chf')
        if w is None:
            f.append(fall(WARN, p.get('name') or p['sym'], 'Wert in CHF unbekannt, Grösse nicht prüfbar', 'groesse_unbekannt', p['sym']))
        elif w < grenze:
            neu = str(p.get('seit') or '') >= seit
            f.append(fall(VERSTOSS if neu else WARN, p.get('name') or p['sym'],
                          f"{round(w / grenze * 100)} % der Mindestgrösse" + ('' if neu else ' (Bestand von vor dem Stichtag)'), 'groesse', p['sym']))
    out.append(_pruefung('groesse', 'Mindestgrösse je Position', 'Jede Position mindestens so gross wie in den Einstellungen festgelegt', f,
                         f"Alle {len(aktien)} Aktienpositionen erreichen die Mindestgrösse.",
                         'Mindestgrösse nicht prüfbar.' if grenze is None else f"{len(f)} Position(en) unter der Mindestgrösse."))

    ampel = max((p['status'] for p in out), key=RANG.get, default=OK)
    meldungen = [{'id': x['schluessel'], 'zeit': heute, 'modul': 'labor', 'regel': p['id'], 'stufe': 'krit', 'titel': f"Regel verletzt: {p['titel']}"[:120],
                  'text': f"{x['name']}: {x['text']}."[:400], 'ziel': 'm-labor-regeln'}
                 for p in out for x in p['faelle'] if x['stufe'] == VERSTOSS]
    return {'ampel': ampel, 'stand': heute, 'regeln_seit': seit, 'pruefungen': out, 'meldungen': meldungen,
            'zusammenfassung': {OK: 'Alle Regeln eingehalten.', WARN: 'Keine neue Verletzung, aber Punkte zum Aufräumen.',
                                VERSTOSS: f"{len(meldungen)} Regelverletzung(en) offen."}[ampel]}


def verkaeufe_aus(positionen_coach):
    """Verkäufe aus coach.positionen() für die Prüfung der Haltedauer (ohne ETFs)."""
    out = []
    for p in positionen_coach:
        if p.get('etf'):
            continue
        for v in p['verkaeufe']:
            out.append({'name': p['name'], 'von': p['von'], 'datum': v['datum'], 'tage': K.tage_zwischen(p['von'], v['datum'])})
    return out


def alarme_mischen(neu, alt, heute, tage_info=45):
    """Alarme für die Inbox der App (Format des Kerns: id, zeit, modul, regel, stufe, titel, text).
    Ein Verstoss, der schon gemeldet war, behält seine erste Zeit; behobene Verstösse fallen weg; Hinweise (info) bleiben 45 Tage stehen."""
    erste = {a['id']: a.get('zeit') for a in alt or [] if isinstance(a, dict) and a.get('id')}
    out = {}
    for a in neu:
        out[a['id']] = {**a, 'zeit': erste.get(a['id']) or a['zeit']}
    for a in alt or []:
        if isinstance(a, dict) and a.get('stufe') == 'info' and a.get('id') not in out and str(a.get('zeit') or '') >= K.plus_tage(heute, -tage_info):
            out[a['id']] = a
    return sorted(out.values(), key=lambda a: (a['zeit'], a['id']), reverse=True)[:200]
