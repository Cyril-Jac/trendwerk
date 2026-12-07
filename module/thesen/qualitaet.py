# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen»: Qualitätsprüfung für Thesen, die ein Research-Agent liefert.

Über das Format (modell.fehler) hinaus gilt:
  - jede Zahl in These, Treibern und Gegenthese steht in einem Beleg mit Quelle und Datum (oder ist eine Zahl der Szenarien und Kriterien);
  - die Gegenthese ist Pflicht, eigenständig und bei einer These mit einem Beleg gestützt;
  - «keine These» ist ein gültiges Ergebnis, braucht aber ebenfalls Belege;
  - Szenarien sind eine eigene Wertschätzung: kein übernommenes Kursziel, Spanne mindestens eine normale Schwankung;
  - nichts vom Anleger (Kaufgrund, Einstand, Marken) im Text.
Rückgabe {"ok", "fehler": [...], "warnungen": [...]}. Reine Funktionen ohne Netz."""
import re

from . import modell
from .modell import tag, zahl

ZAHL = re.compile(r"(?<![\w.])[-−+]?\d[\d']*(?:[.,]\d+)?")
MIN_QUELLEN = {'these': 3, 'keine_these': 2}
BELEG_FRISCH_TAGE = 60
WOERTER_ANLEGER = re.compile(r'\b(kaufgrund|einstand|einstandspreis|stop-?loss|kaufzone|zielkurs|nachkaufen)\b', re.I)
TOLERANZ = 0.006


def zahlen_im_text(text):
    out = []
    for m in ZAHL.finditer(str(text or '')):
        roh = m.group(0).replace("'", '').replace('−', '-').replace('+', '')
        if ',' in roh:
            roh = roh.replace('.', '').replace(',', '.')
        try:
            out.append(abs(float(roh)))
        except ValueError:
            pass
    return out


def _gleich(a, mengen):
    return any(abs(a - b) <= max(TOLERANZ * max(abs(a), abs(b)), 1e-9) for b in mengen)


def erlaubte_zahlen(these):
    """Zahlen, die belegt sind (Belege) oder aus der These selbst stammen (Szenarien, Kriterien, Kurs, Horizont)."""
    belegt, eigen = [], [float(modell.HORIZONT_MONATE), 100.0]
    for b in these.get('belege') or []:
        if isinstance(b, dict):
            belegt += zahlen_im_text(b.get('aussage'))
            if zahl(b.get('zahl')) is not None:
                belegt.append(abs(zahl(b['zahl'])))
    if zahl(these.get('kurs')) is not None:
        eigen.append(zahl(these['kurs']))
    for s in (these.get('szenarien') or {}).values():
        if isinstance(s, dict):
            eigen += [abs(x) for x in (zahl(s.get('p')), zahl(s.get('wert'))) if x is not None]
            h = s.get('herleitung') if isinstance(s.get('herleitung'), dict) else {}
            eigen += [abs(x) for x in (zahl(h.get('wert')), zahl(h.get('vielfaches'))) if x is not None]
    for k in these.get('kriterien') or []:
        if isinstance(k, dict) and zahl(k.get('schwelle')) is not None:
            s = abs(zahl(k['schwelle']))
            eigen += [s, s * 100]            # 0.6 im Kriterium, «60 %» im Text
    return belegt, eigen


def unbelegte_zahlen(these):
    belegt, eigen = erlaubte_zahlen(these)
    out = []
    felder = [('these', these.get('these')), ('gegenthese', (these.get('gegenthese') or {}).get('text'))]
    felder += [(f'treiber[{i}]', t.get('text')) for i, t in enumerate(these.get('treiber') or []) if isinstance(t, dict)]
    for name, text in felder:
        for z in zahlen_im_text(text):
            if 1990 <= z <= 2100 and z == int(z):
                continue                      # Jahreszahl
            if not _gleich(z, belegt) and not _gleich(z, eigen):
                out.append((name, z))
    return out


def pruefe(these, heute=None, sigma6=None, konsens_ziel=None, vorher=None):
    """Qualitätsprüfung einer These. `sigma6`: normale Schwankung in sechs Monaten (0.3 = 30 %); `konsens_ziel`: mittleres
    Analysten-Kursziel zum Vergleich; `vorher`: letzte Fassung (für die Pflicht, Änderungen zu begründen)."""
    fehler, warn = list(modell.fehler(these)), []
    if not isinstance(these, dict):
        return {'ok': False, 'fehler': fehler, 'warnungen': warn}
    erg = these.get('ergebnis')
    belege = [b for b in these.get('belege') or [] if isinstance(b, dict)]
    urls = {str((b.get('quelle') or {}).get('url') or '').split('#')[0] for b in belege} - {''}
    if erg in MIN_QUELLEN and len(urls) < MIN_QUELLEN[erg]:
        fehler.append(f'Zu wenige Quellen: {len(urls)} statt mindestens {MIN_QUELLEN[erg]} verschiedene')
    s, h = tag(these.get('stand')), tag(heute or these.get('stand'))
    frisch = 0
    for b in belege:
        d = tag(b.get('datum'))
        if d and h and d > h:
            fehler.append(f"Beleg {b.get('id')}: Datum {b.get('datum')} liegt in der Zukunft")
        if d and s and (s - d).days <= BELEG_FRISCH_TAGE:
            frisch += 1
    if belege and frisch < min(2, len(belege)):
        fehler.append(f'Zu wenig Aktuelles: mindestens zwei Belege aus den letzten {BELEG_FRISCH_TAGE} Tagen vor dem Stand')
    for name, z in unbelegte_zahlen(these):
        fehler.append(f'Zahl {z:g} in {name} steht in keinem Beleg (jede Zahl braucht Quelle und Datum)')
    g = these.get('gegenthese') if isinstance(these.get('gegenthese'), dict) else {}
    gt, tt = str(g.get('text') or '').strip(), str(these.get('these') or '').strip()
    if gt and len(gt) < 60:
        fehler.append('Gegenthese ist zu dünn (unter 60 Zeichen): das stärkste Gegenargument ausformulieren')
    if gt and gt == tt:
        fehler.append('Gegenthese wiederholt die These')
    if erg == 'these':
        ids = {b.get('id') for b in belege}
        if not g.get('belege') or any(b not in ids for b in g['belege']):
            fehler.append('Gegenthese braucht mindestens einen eigenen Beleg (gegenthese.belege)')
        gs = zahl(g.get('staerke_pct'))
        if gs is None or not 5 <= gs <= 95:
            fehler.append('gegenthese.staerke_pct fehlt (5 bis 95: wie wahrscheinlich die Gegenthese recht behält)')
        sz, kurs = these.get('szenarien') or {}, zahl(these.get('kurs'))
        if kurs and sigma6 and all(isinstance(sz.get(n), dict) for n in modell.SZENARIEN):
            gut, schlecht = zahl(sz['gut'].get('wert')), zahl(sz['schlecht'].get('wert'))
            if gut and schlecht and not these.get('spanne_grund'):
                if gut / kurs - 1 < 0.7 * sigma6 or 1 - schlecht / kurs < 0.7 * sigma6:
                    fehler.append(f'Spanne der Szenarien ist enger als eine normale Schwankung (0.7 × {sigma6:g}); sonst im Feld spanne_grund begründen')
        if konsens_ziel:
            for n in modell.SZENARIEN:
                w = zahl((sz.get(n) or {}).get('wert'))
                if w and abs(w / konsens_ziel - 1) < 0.01:
                    fehler.append(f'Szenario {n} entspricht dem Analysten-Kursziel ({konsens_ziel:g}): Kursziele werden nie übernommen')
        sp = zahl((sz.get('schlecht') or {}).get('wert'))
        kk = [k for k in these.get('kriterien') or [] if isinstance(k, dict) and k.get('typ') == 'kurs' and k.get('rolle') == 'bruch'
              and str(k.get('quelle') or '') == f"yahoo:{these.get('sym')}"]
        if sp and kk and not any(abs((zahl(k.get('schwelle')) or 0) / sp - 1) <= 0.02 for k in kk):
            warn.append('Kein Kurs-Bruchkriterium auf dem Wert des schlechten Szenarios')
        for m in these.get('maerkte') or []:
            if isinstance(m, dict) and m.get('szenario') in modell.SZENARIEN and m.get('modus') == 'direkt':
                p, b = zahl((sz.get(m['szenario']) or {}).get('p')), zahl(m.get('basis'))
                if p is not None and b is not None and abs(p / 100 - b) > 0.15:
                    fehler.append(f"Szenario {m['szenario']} ({p:g} %) widerspricht dem Prognosemarkt {m.get('slug')} ({b * 100:.0f} %)")
        if not these.get('maerkte'):
            warn.append('Kein Prognosemarkt verknüpft: Aussenrisiken sind selbst geschätzt')
        if not these.get('ereignisse'):
            warn.append('Keine Ereignisse der nächsten sechs Monate genannt')
    texte = [tt, gt] + [str(t.get('text') or '') for t in these.get('treiber') or [] if isinstance(t, dict)] \
        + [str((s_ or {}).get('text') or '') for s_ in (these.get('szenarien') or {}).values() if isinstance(s_, dict)]
    for t in texte:
        m = WOERTER_ANLEGER.search(t)
        if m:
            fehler.append(f'Im Text steht «{m.group(0)}»: Kaufgrund, Einstand und Marken des Anlegers gehören nicht in eine These')
        if 'ß' in t:
            fehler.append('Eszett im Text: Schweizer Schreibweise (ss) verlangt')
    if vorher and isinstance(vorher, dict):
        a = these.get('aenderung') if isinstance(these.get('aenderung'), dict) else {}
        if not str(a.get('warum') or '').strip() or a.get('warum') == 'Erste Fassung':
            fehler.append('aenderung.warum fehlt: Es gibt eine frühere Fassung, also steht dort, warum sich etwas geändert hat oder warum nicht')
    fehler = list(dict.fromkeys(fehler))
    return {'ok': not fehler, 'fehler': fehler, 'warnungen': warn}
