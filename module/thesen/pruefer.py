# -*- coding: utf-8 -*-
"""Trendwerk-Modul «thesen»: Thesen-Prüfer.

Prüft jede These gegen neue Daten und setzt einen von vier Zuständen:
  intakt      kein Bruchkriterium getroffen oder nah, Fassung nicht verfallen
  beobachten  ein Kriterium ist nah oder fällig, Quartalszahlen sind ungeprüft, ein Prognosemarkt hat sich stark bewegt, die Fassung ist verfallen
  verletzt    ein Bruchkriterium ist getroffen
  erfuellt    alle Ziel-Kriterien sind getroffen (die These hat sich eingelöst und muss neu gefasst werden)
Titel ohne eigene These tragen «keine_these». Der Prüfer rechnet nur; er handelt nicht und setzt keine Marken.

Eingabe `daten` (alles optional, fehlende Daten heissen «ohne_daten», nie «verletzt»):
  kurse       {yahoo_sym: [[JJJJ-MM-TT, schluss], …]} aufsteigend
  maerkte     {slug: ja zwischen 0 und 1}            Prognosemärkte, nur gelesen
  kennzahlen  {sym: {name: zahl oder liste}}         z. B. rev90, ueberraschung
  zahlen      {sym: {"letzte": JJJJ-MM-TT, "naechste": JJJJ-MM-TT}}
  checks      {sym: [{zahlen_datum, datum, these: stuetzt|neutral|gefaehrdet, bruch_erfuellt}]}   Thesen-Checks des Research-Agenten
Reine Funktionen ohne Netz; getestet in tests/."""
import datetime as dt

from . import modell
from .modell import tag, zahl

PUFFER = {'kurs': 0.05, 'markt': 0.05, 'kennzahl': 0.10}   # Abstand zur Schwelle, ab dem «beobachten» gilt (kurs/kennzahl relativ, markt in Punkten)
MARKT_SPRUNG = 0.15          # Bewegung eines verknüpften Prognosemarkts seit der Verknüpfung, ab der «beobachten» gilt
MANUELL_ALT_TAGE = 35        # ein manuell geprüftes Kriterium gilt so lange als frisch
ZUSTAENDE = ('intakt', 'beobachten', 'verletzt', 'erfuellt', 'keine_these')
RANG = {'verletzt': 0, 'beobachten': 1, 'erfuellt': 2, 'keine_these': 3, 'intakt': 4}


def trifft(ist, vergleich, schwelle):
    return {'<': ist < schwelle, '<=': ist <= schwelle, '>': ist > schwelle, '>=': ist >= schwelle}[vergleich]


def abstand(ist, vergleich, schwelle, typ):
    """Abstand bis zum Treffer: positiv = noch nicht getroffen. Kurs und Kennzahl relativ zur Schwelle, Markt in Punkten (0 bis 1)."""
    roh = (ist - schwelle) if vergleich in ('<', '<=') else (schwelle - ist)
    if typ == 'markt':
        return roh
    basis = abs(schwelle) if abs(schwelle) > 1e-9 else 1.0
    return roh / basis


def wochenschluesse(reihe):
    """Letzter Schlusskurs jeder Kalenderwoche, aufsteigend."""
    wochen = {}
    for d, c in reihe or []:
        t, w = tag(d), zahl(c)
        if t and w is not None:
            wochen[t.isocalendar()[:2]] = (t, w)
    return [w for _, w in sorted(wochen.values())]


def _ergebnis(k, status, ist=None, abst=None, grund=''):
    out = {'id': k.get('id'), 'rolle': k.get('rolle'), 'typ': k.get('typ'), 'status': status, 'text': k.get('text'), 'quelle': k.get('quelle'),
           'grund': grund}
    if ist is not None:
        out['ist'] = round(ist, 4)
    if zahl(k.get('schwelle')) is not None:
        out['schwelle'], out['vergleich'] = zahl(k['schwelle']), k.get('vergleich')
    if abst is not None:
        out['abstand'] = round(abst, 4)
    if k.get('datum'):
        out['datum'] = k['datum']
    return out


def pruefe_kriterium(k, sym, daten, heute):
    """Ein Kriterium gegen die Daten. Status: intakt, beobachten, verletzt (Bruch getroffen), erfuellt (Ziel getroffen), ohne_daten."""
    typ, treffer = k.get('typ'), ('verletzt' if k.get('rolle') == 'bruch' else 'erfuellt')
    h = tag(heute)
    if typ == 'frist':
        d = tag(k.get('datum'))
        if not d or not h:
            return _ergebnis(k, 'ohne_daten', grund='Datum fehlt')
        if h < d:
            return _ergebnis(k, 'intakt', grund=f'fällig in {(d - h).days} Tagen')
        g = tag(k.get('geprueft'))
        if g and g >= d and isinstance(k.get('erfuellt'), bool):
            return _ergebnis(k, treffer if k['erfuellt'] else 'intakt', grund=str(k.get('beleg') or 'geprüft'))
        return _ergebnis(k, 'beobachten', grund=f'Stichtag vorbei seit {(h - d).days} Tagen, noch nicht geprüft')
    if typ == 'manuell':
        if k.get('erfuellt') is True:
            return _ergebnis(k, treffer, grund=str(k.get('beleg') or ''))
        g = tag(k.get('geprueft'))
        if not g or not h or (h - g).days > MANUELL_ALT_TAGE:
            return _ergebnis(k, 'beobachten', grund='Prüfung älter als fünf Wochen')
        return _ergebnis(k, 'intakt', grund=str(k.get('beleg') or ''))
    schwelle, vergl = zahl(k.get('schwelle')), k.get('vergleich')
    if schwelle is None or vergl not in modell.VERGLEICHE:
        return _ergebnis(k, 'ohne_daten', grund='Schwelle oder Vergleich fehlt')
    ziel = str(k.get('quelle') or '').split(':', 1)[-1].strip()
    if typ == 'kurs':
        reihe = (daten.get('kurse') or {}).get(ziel or sym) or []
        werte = [zahl(c) for _, c in reihe if zahl(c) is not None]
        if not werte:
            return _ergebnis(k, 'ohne_daten', grund='kein Kurs')
        ist, n = werte[-1], k.get('wochen')
        if n:
            w = wochenschluesse(reihe)
            folge = 0
            for x in reversed(w):
                if not trifft(x, vergl, schwelle):
                    break
                folge += 1
            if folge >= n:
                return _ergebnis(k, treffer, ist, abstand(ist, vergl, schwelle, typ), f'{folge} Wochenschlüsse in Folge')
            if folge >= 1:
                return _ergebnis(k, 'beobachten', ist, abstand(ist, vergl, schwelle, typ), f'{folge} von {n} Wochenschlüssen')
    elif typ == 'markt':
        ist = zahl((daten.get('maerkte') or {}).get(ziel))
        if ist is None:
            return _ergebnis(k, 'ohne_daten', grund='Markt nicht gefunden')
    else:
        name = ziel or str(k.get('kennzahl') or '')
        v = ((daten.get('kennzahlen') or {}).get(sym) or {}).get(name)
        if isinstance(v, list):
            v = next((x for x in reversed(v) if zahl(x) is not None), None)
        ist = zahl(v)
        if ist is None:
            return _ergebnis(k, 'ohne_daten', grund='Kennzahl fehlt')
    a = abstand(ist, vergl, schwelle, typ)
    if trifft(ist, vergl, schwelle) and not k.get('wochen'):
        return _ergebnis(k, treffer, ist, a, 'Schwelle erreicht')
    puffer = zahl(k.get('puffer'))
    if puffer is None:
        puffer = PUFFER[typ]
    return _ergebnis(k, 'beobachten' if a <= puffer else 'intakt', ist, a, 'nah an der Schwelle' if a <= puffer else '')


def zahlen_check(these, daten, heute):
    """Thesen-Check nach Quartalszahlen: Hat der Titel seit dem Stand der Fassung Zahlen vorgelegt, braucht es einen Check.
    Rückgabe None (nichts fällig) oder {zahlen_datum, status: offen|stuetzt|neutral|gefaehrdet, bruch_erfuellt, ueberraschung}."""
    sym, s, h = these.get('sym'), tag(these.get('stand')), tag(heute)
    if not s or not h:
        return None
    kand = []
    z = (daten.get('zahlen') or {}).get(sym) or {}
    kand.append(tag(z.get('letzte')))
    for e in these.get('ereignisse') or []:
        if isinstance(e, dict) and e.get('art') == 'zahlen':
            kand.append(tag(e.get('datum')))
    for k in these.get('kriterien') or []:
        if isinstance(k, dict) and k.get('typ') == 'frist' and str(k.get('quelle') or '').startswith('zahlentermin'):
            kand.append(tag(k.get('datum')))
    kand = [d for d in kand if d and s < d <= h]
    if not kand:
        return None
    d = max(kand)
    out = {'zahlen_datum': d.isoformat(), 'status': 'offen', 'bruch_erfuellt': False}
    u = ((daten.get('kennzahlen') or {}).get(sym) or {}).get('ueberraschung')
    if isinstance(u, list) and u and zahl(u[-1]) is not None:
        out['ueberraschung'] = zahl(u[-1])
    for c in (daten.get('checks') or {}).get(sym) or []:
        cd = tag(c.get('zahlen_datum')) or tag(c.get('datum'))
        if cd and cd >= d and c.get('these') in ('stuetzt', 'neutral', 'gefaehrdet'):
            out.update(status=c['these'], bruch_erfuellt=bool(c.get('bruch_erfuellt')), check_datum=c.get('datum'), urteil=c.get('urteil'))
    return out


def markt_wirkung(these, daten):
    """Wirkung der verknüpften Prognosemärkte auf die Erwartung in Prozentpunkten, dazu die Bewegung je Markt."""
    zeilen, summe = [], 0.0
    for m in these.get('maerkte') or []:
        if not isinstance(m, dict):
            continue
        ja, basis = zahl((daten.get('maerkte') or {}).get(m.get('slug'))), zahl(m.get('basis'))
        z = {'slug': m.get('slug'), 'frage': m.get('frage'), 'basis': basis, 'ja': ja, 'wirkung_pct': zahl(m.get('wirkung_pct'))}
        if ja is not None and basis is not None:
            z['bewegung'] = round(ja - basis, 4)
            z['delta'] = round((m.get('richtung') or 1) * (ja - basis) * (zahl(m.get('wirkung_pct')) or 0.0), 2)
            summe += z['delta']
        zeilen.append(z)
    return round(summe, 1), zeilen


def pruefe_these(these, daten, heute, vorher=None):
    """Zustand einer These. `vorher` ist der Eintrag des letzten Laufs (für «seit»)."""
    sym = these.get('sym')
    vorher = vorher or {}
    alt_k = {k.get('id'): k for k in vorher.get('kriterien') or []}
    kriterien, gruende = [], []
    for k in these.get('kriterien') or []:
        r = pruefe_kriterium(k, sym, daten, heute)
        a = alt_k.get(r['id']) or {}
        r['seit'] = a.get('seit') if a.get('status') == r['status'] and a.get('seit') else heute
        kriterien.append(r)
    verfallen = modell.ist_verfallen(these, heute)
    check = zahlen_check(these, daten, heute)
    delta, maerkte = markt_wirkung(these, daten)
    if these.get('ergebnis') != 'these':
        status = 'keine_these'
        if verfallen:
            gruende.append('Fassung verfallen: neu prüfen, ob es inzwischen eine These gibt')
    else:
        bruch = [r for r in kriterien if r['rolle'] == 'bruch']
        ziel = [r for r in kriterien if r['rolle'] == 'ziel']
        if any(r['status'] == 'verletzt' for r in bruch) or (check and check['bruch_erfuellt']):
            status = 'verletzt'
            gruende += [f"Bruchkriterium getroffen: {r['text']}" for r in bruch if r['status'] == 'verletzt']
            if check and check['bruch_erfuellt']:
                gruende.append(f"Thesen-Check nach den Zahlen vom {check['zahlen_datum']}: Bruchkriterium erfüllt")
        elif ziel and all(r['status'] == 'erfuellt' for r in ziel):
            status = 'erfuellt'
            gruende.append('Alle Ziel-Kriterien erreicht: Die These hat sich eingelöst und braucht eine neue Fassung')
        else:
            gruende += [f"{'Nah' if r['typ'] in ('kurs', 'markt', 'kennzahl') else 'Fällig'}: {r['text']} ({r['grund']})" for r in kriterien if r['status'] == 'beobachten']
            if verfallen:
                gruende.append(f"Fassung verfallen am {these.get('verfall')}: neu fassen")
            if check and check['status'] == 'offen':
                gruende.append(f"Quartalszahlen vom {check['zahlen_datum']} sind noch nicht gegen die These geprüft")
            if check and check['status'] == 'gefaehrdet':
                gruende.append(f"Thesen-Check nach den Zahlen vom {check['zahlen_datum']}: These gefährdet")
            for m in maerkte:
                if m.get('bewegung') is not None and abs(m['bewegung']) >= MARKT_SPRUNG:
                    gruende.append(f"Prognosemarkt «{m.get('frage') or m['slug']}» steht bei {m['ja'] * 100:.0f} % statt {m['basis'] * 100:.0f} %")
            status = 'beobachten' if gruende else 'intakt'
    e = zahl(these.get('erwartung_pct'))
    out = {'sym': sym, 'name': these.get('name'), 'teil': these.get('teil'), 'fassung': these.get('fassung'), 'status': status,
           'seit': vorher.get('seit') if vorher.get('status') == status and vorher.get('fassung') == these.get('fassung') and vorher.get('seit') else heute,
           'geprueft': heute, 'gruende': gruende, 'kriterien': kriterien, 'verfallen': verfallen, 'verfall': these.get('verfall'),
           'check': check, 'maerkte': maerkte, 'markt_delta': delta,
           'erwartung_pct': e, 'erwartung_mit_markt': round(e + delta, 1) if e is not None else None}
    out['staerke'] = modell.staerke(these, status)
    return out


def auftraege(these, ergebnis):
    """Was der Wochenlauf für diesen Titel nachholen muss (Art wie in der Warteschlange)."""
    sym, name, out = these.get('sym'), these.get('name'), []
    c = ergebnis.get('check')
    if c and c['status'] == 'offen':
        out.append({'id': f"thesencheck-{sym}-{c['zahlen_datum']}", 'art': 'thesencheck', 'sym': sym, 'name': name, 'zahlen_datum': c['zahlen_datum'],
                    'grund': 'Quartalszahlen liegen vor: These gegen die Zahlen prüfen'})
    if ergebnis['status'] in ('verletzt', 'erfuellt') or ergebnis.get('verfallen'):
        grund = {'verletzt': 'These verletzt: neu recherchieren, eigene These neu bilden oder «keine These» feststellen',
                 'erfuellt': 'These erfüllt: neue Fassung für die nächsten sechs Monate'}.get(ergebnis['status'], 'Fassung verfallen: neu fassen')
        out.append({'id': f"these-{sym}-f{(these.get('fassung') or 0) + 1}", 'art': 'these', 'sym': sym, 'name': name, 'grund': grund})
    for r in ergebnis['kriterien']:
        if r['typ'] in ('frist', 'manuell') and r['status'] == 'beobachten':
            out.append({'id': f"kriterium-{sym}-{r['id']}", 'art': 'kriteriumcheck', 'sym': sym, 'name': name, 'kriterium': r['id'], 'grund': r['text']})
    return out


TITEL = {'verletzt': 'These verletzt', 'erfuellt': 'These erfüllt', 'beobachten': 'These beobachten', 'intakt': 'These wieder intakt'}
STUFE = {'verletzt': 'krit', 'erfuellt': 'warn', 'beobachten': 'warn', 'intakt': 'info'}   # Stufen wie in der Inbox des Kerns


def alarm(these, ergebnis, vorher, jetzt):
    """Alarm für die Inbox, wenn sich der Zustand geändert hat, im Format des Kerns: {id, zeit, modul, regel, stufe, titel, text, sym, ziel}.
    Die id ist für denselben Anlass immer gleich. Teil B meldet hier nichts: Kandidaten laufen über den Vergleich."""
    neu, alt = ergebnis['status'], (vorher or {}).get('status')
    if neu == alt or neu == 'keine_these':
        return None
    if these.get('teil') == 'B':
        return None
    if alt is None and neu in ('intakt', 'beobachten'):
        return None                     # erste Prüfung: nur melden, was Gewicht hat
    if neu == 'intakt' and alt != 'verletzt' and alt != 'beobachten':
        return None
    sym = these.get('sym')
    text = '; '.join(ergebnis['gruende'][:2]) or ('Kein Kriterium mehr nah oder fällig.' if neu == 'intakt' else '')
    return {'id': f"thesen:{neu}:{sym}:{ergebnis['seit']}", 'zeit': jetzt, 'modul': 'thesen', 'regel': neu, 'stufe': STUFE[neu],
            'titel': f"{these.get('name') or sym}: {TITEL[neu]}"[:120], 'text': text[:400], 'sym': sym, 'ziel': f'#thesen/{sym}'}


def inbox_fortschreiben(inbox, meldungen, jetzt, behalten=120):
    """Hängt neue Alarme an die Inbox des Moduls (keine doppelte id), neueste zuerst. Format wie kern_inbox.json: {stand, alarme}."""
    alt = (inbox or {}).get('alarme') if isinstance(inbox, dict) else None
    alt = [m for m in (alt or []) if isinstance(m, dict) and m.get('id')]
    bekannt = {m['id'] for m in alt}
    neu = [m for m in meldungen if m and m['id'] not in bekannt]
    alle = sorted(neu + alt, key=lambda m: str(m.get('zeit') or ''), reverse=True)[:behalten]
    return {'stand': jetzt, 'modul': 'thesen', 'alarme': alle}, neu


def lauf(bestand_a, bestand_b, daten, heute, stand_alt=None, jetzt=None):
    """Prüft alle Thesen beider Teile. Rückgabe (stand, meldungen, auftraege)."""
    jetzt = jetzt or dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    alt = (stand_alt or {}).get('titel') or {}
    titel, meldungen, offen = {}, [], []
    for bestand in (bestand_a, bestand_b):
        for sym, eintrag in sorted((modell.bestand_lesen(bestand).get('thesen') or {}).items()):
            these = (eintrag or {}).get('aktuell')
            if not isinstance(these, dict):
                continue
            r = pruefe_these(these, daten, heute, alt.get(sym))
            titel[sym] = r
            meldungen.append(alarm(these, r, alt.get(sym), jetzt))
            offen += auftraege(these, r)
    zaehler = {z: sum(1 for r in titel.values() if r['status'] == z) for z in ZUSTAENDE}
    stand = {'schema': modell.SCHEMA, 'stand': heute, 'geprueft': jetzt, 'zaehler': zaehler, 'titel': titel, 'auftraege': offen}
    return stand, [m for m in meldungen if m], offen
