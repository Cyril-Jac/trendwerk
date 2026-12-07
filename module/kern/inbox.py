# -*- coding: utf-8 -*-
"""Inbox der Regel-Alarme (in der App, ohne Push). Jedes Modul darf Alarme liefern; das Format ist für alle gleich:
{id, zeit, modul, regel, stufe, titel, text, sym?, ziel?}. Die id ist für denselben Anlass immer gleich, damit nichts doppelt erscheint."""
import datetime as dt
import re

STUFEN = ('krit', 'warn', 'info')
ID = re.compile(r'^[a-z0-9-]{2,24}:[A-Za-z0-9_.:^=\-]{1,120}$')


def alarm(modul, regel, schluessel, stufe, titel, text, zeit, sym=None, ziel=None):
    if stufe not in STUFEN:
        raise ValueError('Stufe unbekannt: ' + str(stufe))
    a = {'id': f'{modul}:{regel}:{schluessel}', 'zeit': zeit, 'modul': modul, 'regel': regel, 'stufe': stufe,
         'titel': str(titel)[:120], 'text': str(text)[:400]}
    if sym:
        a['sym'] = sym
    if ziel:
        a['ziel'] = ziel
    return a


def gueltig(a):
    return (isinstance(a, dict) and isinstance(a.get('id'), str) and bool(ID.match(a['id'])) and a.get('stufe') in STUFEN
            and isinstance(a.get('zeit'), str) and len(a['zeit']) >= 10 and bool(a.get('titel')) and isinstance(a.get('modul'), str))


def mischen(alt, neu, jetzt, tage=45, grenze=300):
    """Bestehende und neue Alarme zusammenführen. Ein Alarm mit bekannter id behält seine erste Zeit (er gilt nicht als neu).
    Rückgabe: (liste, anzahl_neu), neueste zuerst, höchstens `grenze`, nichts älter als `tage`."""
    ab = (jetzt - dt.timedelta(days=tage)).isoformat()
    karte = {a['id']: a for a in (alt or []) if gueltig(a) and a['zeit'] >= ab}
    dazu = 0
    for a in neu or []:
        if not gueltig(a) or a['zeit'] < ab or a['id'] in karte:
            continue
        karte[a['id']] = a
        dazu += 1
    liste = sorted(karte.values(), key=lambda a: (a['zeit'], a['id']), reverse=True)[:grenze]
    return liste, dazu
