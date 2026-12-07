# -*- coding: utf-8 -*-
"""Trendwerk-Kern: ein Lauf der Datenpipeline.
Aufruf:  python -m module.kern.lauf <teil> [<teil> …] [--trocken] [--titel SYM,SYM]
Teile:   kurse fundamental kalender polymarket fred insider news   (oder «alle»; «auto» nimmt, was laut kern_status.json fällig ist)
Schlüssel: Umgebungsvariable TRENDWERK_KEY (Actions-Secret). Ohne Schlüssel läuft nur --trocken (nichts wird geschrieben,
           geladen werden dann nur die öffentlichen Benchmarks und die mit --titel genannten Symbole).
Jeder Teil schreibt seine Datei kern_<teil>.json ins Gedächtnis (Tabelle tw_dateien). Ein Fehler in einem Teil stoppt die anderen nicht;
kern_status.json hält je Quelle fest, was geklappt hat, kern_inbox.json sammelt die Regel-Alarme."""
import datetime as dt
import os
import sys
import time

from . import VERSION, inbox, kennzahlen, regeln, titel as titel_mod
from .gedaechtnis import Gedaechtnis, GedaechtnisFehler, groesse, MAX_DATEI
from .quellen import edgar, fred, polymarket, rss, yahoo

TEILE = ('kurse', 'fundamental', 'kalender', 'polymarket', 'fred', 'insider', 'news')
# Abstand in Minuten seit dem letzten Erfolg, ab dem ein Teil wieder fällig ist. Der Zeitplan in GitHub Actions weckt nur;
# was läuft, entscheidet der Stand im Gedächtnis. Fällt ein Lauf aus, holt der nächste alles nach.
ABSTAND = {'kurse': 25, 'news': 55, 'polymarket': 110, 'fred': 600, 'fundamental': 1200, 'insider': 1200, 'kalender': 600}


def faellig(status, jetzt):
    quellen = (status or {}).get('quellen') or {}
    out = []
    for t in TEILE:
        zuletzt = (quellen.get(t) or {}).get('letzter_erfolg')
        try:
            alter = (jetzt - dt.datetime.fromisoformat(zuletzt)).total_seconds() / 60
        except Exception:
            alter = None
        if alter is None or alter >= ABSTAND[t]:
            out.append(t)
    if 'fundamental' in out and 'kalender' not in out:
        out.append('kalender')   # neue Zahlentermine gleich übernehmen
    return [t for t in TEILE if t in out]


class Kontext:
    def __init__(self, g, netz, jetzt=None, pause=time.sleep, extra_titel=(), umgebung=None):
        self.g, self.netz, self.pause = g, netz, pause
        self.jetzt = jetzt or dt.datetime.now(dt.timezone.utc)
        self.umgebung = os.environ if umgebung is None else umgebung
        self.neu = {}          # in diesem Lauf erzeugte Dateien: Name → Inhalt
        self._alt = {}
        self._u = None
        self._cfg = None
        self.extra_titel = list(extra_titel)

    @property
    def zeit(self):
        return self.jetzt.replace(microsecond=0).isoformat()

    @property
    def heute(self):
        return self.jetzt.date()

    def alt(self, name, standard=None):
        """Datei aus diesem Lauf oder die letzte Fassung aus dem Gedächtnis."""
        if name in self.neu:
            return self.neu[name]
        if name not in self._alt:
            try:
                self._alt[name] = self.g.datei(name)
            except GedaechtnisFehler:
                self._alt[name] = None
        v = self._alt[name]
        return standard if v is None else v

    @property
    def cfg(self):
        if self._cfg is None:
            eigene = None
            try:
                eigene = self.g.dok('ich', 'kern-einstellungen')
            except GedaechtnisFehler:
                pass
            self._cfg = titel_mod.einstellungen_mischen(titel_mod.standard(), eigene)
            if self.extra_titel:
                self._cfg['watchlist_extra'] = list(self._cfg.get('watchlist_extra') or []) + self.extra_titel
        return self._cfg

    @property
    def universum(self):
        if self._u is None:
            try:
                krit = self.g.kriterien()
            except GedaechtnisFehler:
                krit = []
            self._u = titel_mod.universum(self.alt('data.json', {}), krit, self.cfg)
            self._krit = krit
        return self._u

    @property
    def kriterien(self):
        self.universum
        return self._krit


# ---------------------------------------------------------------- Teile: jede Funktion gibt (ok, text[, detail]) zurück und legt Dateien in k.neu.
# text enthält nur Zahlen (er steht im öffentlichen Actions-Protokoll), detail darf Symbole nennen (steht nur in Supabase).
def teil_kurse(k):
    alt = (k.alt('kern_kurse.json', {}) or {}).get('titel') or {}
    jahre = int(k.cfg.get('reihen_jahre') or 2)
    titel, reihen, fehlt = {}, {}, []
    for e in k.universum:
        r = yahoo.reihe(k.netz, e['sym'], jahre)
        k.pause(0.25)
        if not r or len(r['c']) < 2:
            fehlt.append(e['sym'])
            if e['sym'] in alt:   # letzten Stand behalten und kennzeichnen
                titel[e['sym']] = dict(alt[e['sym']], veraltet=True, rollen=e['rollen'])
            continue
        z = kennzahlen.kennzahlen(r['t'], r['c'])
        z.update({'name': e['name'] or r.get('name') or e['sym'], 'cur': r.get('cur') or e.get('cur'), 'rollen': e['rollen'], 'quelle': r['quelle']})
        titel[e['sym']] = z
        reihen[e['sym']] = {'cur': z['cur'], 't': r['t'], 'c': r['c']}
    n, da = len(k.universum), len(reihen)
    if not da:
        return False, f'keine Kurse erhalten ({n} Titel versucht)'
    k.neu['kern_kurse.json'] = {'stand': k.zeit, 'quelle': 'Yahoo Finance, Rückfall Stooq (Tagesschluss)', 'titel': titel, 'fehlt': fehlt[:60]}
    inhalt = {'stand': k.zeit, 'reihen': reihen}
    tage = 520
    while groesse(inhalt) > MAX_DATEI and tage > 60:   # zu gross: Watchlist kürzen, Positionen und Benchmarks behalten die Länge
        tage //= 2
        for sym, r in reihen.items():
            if titel[sym]['rollen'][0] == 'watchlist':
                r['t'], r['c'] = r['t'][-tage:], r['c'][-tage:]
    k.neu['kern_reihen.json'] = inhalt
    ok = da >= max(1, int(0.6 * n))
    return ok, f'{da} von {n} Titeln', (f"ohne Kurs: {', '.join(fehlt[:12])}" if fehlt else '')


def teil_fundamental(k):
    alt = (k.alt('kern_fundamental.json', {}) or {}).get('titel') or {}
    firmen = titel_mod.firmen(k.universum)
    quelle = yahoo.Kennzahlen(k.netz)
    titel, fehlt = {}, []
    for e in firmen:
        z = quelle.holen(e['sym'])
        k.pause(0.4)
        if z:
            z['stand'] = k.zeit
            titel[e['sym']] = z
        else:
            fehlt.append(e['sym'])
            if e['sym'] in alt:
                titel[e['sym']] = dict(alt[e['sym']], veraltet=True)
        if len(fehlt) >= 6 and not any(not v.get('veraltet') for v in titel.values()):   # die Quelle antwortet gar nicht
            return False, 'Yahoo-Kennzahlen nicht erreichbar (Cookie/Crumb abgelehnt); letzter Stand bleibt'
    da = sum(1 for v in titel.values() if not v.get('veraltet'))
    if not da:
        return (True, 'keine Firmen im Universum') if not firmen else (False, f'keine Kennzahlen erhalten ({len(firmen)} versucht)')
    k.neu['kern_fundamental.json'] = {'stand': k.zeit, 'quelle': 'Yahoo Finance quoteSummary', 'titel': titel, 'fehlt': fehlt[:60]}
    return da >= max(1, int(0.5 * len(firmen))), f'{da} von {len(firmen)} Firmen', (f"ohne Kennzahlen: {', '.join(fehlt[:12])}" if fehlt else '')


def teil_kalender(k):
    termine, quellen = [], []
    fund = (k.alt('kern_fundamental.json', {}) or {}).get('titel') or {}
    kurse = (k.alt('kern_kurse.json', {}) or {}).get('titel') or {}
    ab, bis = k.heute.isoformat(), (k.heute + dt.timedelta(days=120)).isoformat()
    n = 0
    for sym, f in fund.items():
        d = str(f.get('zahlen_naechste') or '')[:10]
        if ab <= d <= bis:
            name = (kurse.get(sym) or {}).get('name') or f.get('name') or sym
            termine.append({'datum': d, 'art': 'Zahlen', 'sym': sym, 'text': f'{name}: Quartalszahlen',
                            'geschaetzt': bool(f.get('zahlen_geschaetzt')), 'quelle': 'Yahoo Finance'})
            n += 1
    quellen.append(f'{n} Zahlentermine')
    makro = k.alt('makro_termine.json', {}) or {}
    m = 0
    for t in makro.get('termine') or []:
        d = str((t or {}).get('datum') or '')[:10]
        if isinstance(t, dict) and ab <= d <= bis and t.get('text'):
            termine.append({'datum': d, 'art': 'Makro', 'text': str(t['text'])[:120], 'quelle': 'Themen-Scout'})
            m += 1
    try:
        f = fred.kalender(k.netz, k.cfg, (k.umgebung.get('FRED_API_KEY') or '').strip(), k.heute)
    except Exception:
        f = None
    if f is not None:
        termine += [t for t in f if ab <= t['datum'] <= bis]
        m += len(f)
    quellen.append(f'{m} Makrotermine' + ('' if f is not None else ' (ohne FRED-Kalender)'))
    eindeutig = {}
    for t in sorted(termine, key=lambda t: (t['datum'], t['art'], t.get('sym') or '', t['text'])):
        schl = (t['datum'], t['art'], t.get('sym') or ''.join(c for c in t['text'].lower() if c.isalnum())[:24])
        eindeutig.setdefault(schl, t)
    k.neu['kern_kalender.json'] = {'stand': k.zeit, 'termine': list(eindeutig.values())}
    return True, ', '.join(quellen)


def teil_polymarket(k):
    sb = k.alt('steckbriefe.json', []) or []
    if isinstance(sb, dict):
        sb = sb.get('steckbriefe') or []
    maerkte, fehler = polymarket.holen(k.netz, k.cfg, sb, k.kriterien, k.pause)
    if not maerkte:
        return False, f'keine Märkte erhalten ({fehler} Abfragen ohne Antwort)'
    heute = k.heute.isoformat()
    verlauf = polymarket.verlauf_fortschreiben((k.alt('kern_polymarket.json', {}) or {}).get('verlauf'), maerkte, heute)
    polymarket.aenderungen(maerkte, verlauf, heute)
    k.neu['kern_polymarket.json'] = {'stand': k.zeit, 'quelle': 'Polymarket Gamma API (nur lesen)', 'maerkte': maerkte, 'verlauf': verlauf,
                                     'abfragen_ohne_antwort': fehler}
    return True, f'{len(maerkte)} Märkte' + (f', {fehler} Abfragen ohne Antwort' if fehler else '')


def teil_fred(k):
    reihen, fehler = fred.holen(k.netz, k.cfg, k.heute, k.pause)
    if not reihen:
        return False, f'keine Reihen erhalten ({fehler} Fehler)'
    k.neu['kern_fred.json'] = {'stand': k.zeit, 'quelle': 'FRED, Federal Reserve Bank of St. Louis', 'reihen': reihen}
    return fehler <= len(reihen), f'{len(reihen)} Reihen' + (f', {fehler} ohne Antwort' if fehler else '')


def teil_insider(k):
    us = titel_mod.us_titel(k.universum)
    if not us:
        k.neu['kern_insider.json'] = {'stand': k.zeit, 'quelle': 'SEC EDGAR, Form 4', 'titel': {}}
        return True, 'keine US-Titel im Universum'
    daten, fehler = edgar.holen(k.netz, us, k.heute, 30, k.pause)
    k.neu['kern_insider.json'] = {'stand': k.zeit, 'quelle': 'SEC EDGAR, Form 4 (30 Tage)', 'titel': daten}
    return bool(daten) or not fehler, f'{len(daten)} von {len(us)} US-Titeln' + (f', {fehler} Abfragen ohne Antwort' if fehler else '')


def teil_news(k):
    zeilen, fehler, versucht = rss.holen(k.netz, k.cfg, titel_mod.firmen(k.universum), k.jetzt, k.pause)
    if not zeilen:
        return False, f'keine Schlagzeilen ({fehler} von {versucht} Feeds ohne Antwort)'
    k.neu['kern_news.json'] = {'stand': k.zeit, 'schlagzeilen': zeilen}
    return fehler < max(1, versucht) * 0.7, f'{len(zeilen)} Schlagzeilen' + (f', {fehler} von {versucht} Feeds ohne Antwort' if fehler else '')


FUNKTION = {'kurse': teil_kurse, 'fundamental': teil_fundamental, 'kalender': teil_kalender, 'polymarket': teil_polymarket,
            'fred': teil_fred, 'insider': teil_insider, 'news': teil_news}


def status_fortschreiben(alt, ergebnisse, zeit):
    """ergebnisse: {teil: (ok, text, detail)}. Zählt Fehler in Folge und hält den letzten Erfolg."""
    quellen = dict((alt or {}).get('quellen') or {})
    for teil, (ok, text, detail) in ergebnisse.items():
        v = quellen.get(teil) or {}
        quellen[teil] = {'ok': bool(ok), 'zeit': zeit, 'text': '. '.join(x for x in (str(text), str(detail or '')) if x)[:300],
                         'fehler_in_folge': 0 if ok else int(v.get('fehler_in_folge') or 0) + 1,
                         'letzter_erfolg': zeit if ok else v.get('letzter_erfolg')}
    return {'stand': zeit, 'version': VERSION, 'quellen': quellen}


def budget_von(umgebung):
    """Zeitbudget eines Laufs in Sekunden (Umgebung KERN_BUDGET_MIN, Standard 20 Minuten; der Workflow bricht nach 30 ab)."""
    try:
        return max(60.0, float((umgebung or {}).get('KERN_BUDGET_MIN') or 20) * 60)
    except (TypeError, ValueError):
        return 1200.0


def lauf(teile, k, lauf_name='kern', budget_s=None, uhr=time.monotonic):
    """Führt die Teile aus, rechnet die Regel-Alarme, schreibt alles. Rückgabe: (ergebnisse, anzahl neuer Alarme).
    Jeder Teil bekommt einen Anteil am Zeitbudget (die Netz-Frist); nach jedem Teil wird der Zwischenstand gesichert, damit ein Abbruch
    (Zeitlimit des Workflows) nichts verliert. Teile, für die kein Budget bleibt, laufen nicht und bleiben für den nächsten Lauf fällig."""
    budget_s = budget_von(k.umgebung) if budget_s is None else budget_s
    ende = uhr() + budget_s
    basis = k.alt('kern_status.json', {})          # Status vor diesem Lauf: Grundlage für jeden Zwischenstand
    ergebnisse, gesendet = {}, set()
    for n, t in enumerate(teile):
        rest = ende - uhr()
        if rest < 20:
            print(f"  {t}: übersprungen – Zeitbudget aufgebraucht, bleibt für den nächsten Lauf fällig")
            continue
        try:
            k.netz.frist = time.monotonic() + min(rest, max(90.0, rest / (len(teile) - n) * 1.5))   # die Netz-Frist läuft auf der echten Uhr
        except AttributeError:
            pass
        try:
            e = tuple(FUNKTION[t](k))
            ergebnisse[t] = e if len(e) == 3 else (e[0], e[1], '')
        except Exception as e:   # ein Teil darf die anderen nicht stoppen; die Meldung kann Symbole enthalten und bleibt deshalb privat
            ergebnisse[t] = (False, f'Fehler {type(e).__name__}', str(e)[:160])
        print(f"  {t}: {'ok' if ergebnisse[t][0] else 'FEHLER'} – {ergebnisse[t][1]}", flush=True)
        k.neu['kern_status.json'] = status_fortschreiben(basis, ergebnisse, k.zeit)
        zwischen = {name: inhalt for name, inhalt in k.neu.items() if name not in gesendet or name == 'kern_status.json'}
        try:
            k.g.schreibe_dateien(zwischen, lauf_name)
            gesendet.update(zwischen)
        except GedaechtnisFehler:
            pass                                       # der Schluss schreibt nochmals und meldet den Fehler
    try:
        k.netz.frist = None
    except AttributeError:
        pass
    status = status_fortschreiben(basis, ergebnisse, k.zeit)
    k.neu['kern_status.json'] = status
    lage = {n: k.alt(f'kern_{n}.json') for n in ('kurse', 'kalender', 'polymarket', 'insider', 'fred')}
    lage['status'] = status
    neue = regeln.alle(lage, k.cfg['regeln'], k.jetzt)
    liste, dazu = inbox.mischen((k.alt('kern_inbox.json', {}) or {}).get('alarme'), neue, k.jetzt)
    k.neu['kern_inbox.json'] = {'stand': k.zeit, 'alarme': liste}
    k.g.schreibe_dateien({n: i for n, i in k.neu.items() if n not in gesendet or n in ('kern_status.json', 'kern_inbox.json')}, lauf_name)
    return ergebnisse, dazu


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    trocken = '--trocken' in argv
    extra = []
    if '--titel' in argv:
        i = argv.index('--titel')
        extra = [s.strip() for s in (argv[i + 1] if i + 1 < len(argv) else '').split(',') if s.strip()]
        del argv[i:i + 2]
    teile = [a for a in argv if not a.startswith('--')]
    if 'alle' in teile:
        teile = list(TEILE)
    auto = teile == ['auto']
    if not teile or (not auto and any(t not in TEILE for t in teile)):
        print(__doc__)
        return 2
    g = Gedaechtnis(trocken=trocken)
    if not g.bereit and not trocken:
        print('ERGEBNIS: kein Schlüssel (Secret TRENDWERK_KEY fehlt). Nichts geladen, nichts geschrieben.')
        return 3
    from .netz import Netz
    k = Kontext(g, Netz(), extra_titel=extra)
    if auto:
        teile = faellig(k.alt('kern_status.json', {}), k.jetzt)
    if 'insider' in teile and not (k.umgebung.get('SEC_USER_AGENT') or '').strip():
        teile = [t for t in teile if t != 'insider']   # die SEC verlangt eine Kennung mit Kontakt (Actions-Variable SEC_USER_AGENT); ohne sie gar nicht erst fragen
        print('  insider: nicht eingerichtet (Actions-Variable SEC_USER_AGENT fehlt), übersprungen')
    if auto:
        if not teile:
            print('ERGEBNIS: nichts fällig, alle Quellen sind frisch.')
            return 0
    print(f"Trendwerk-Kern {VERSION}: {', '.join(teile)}{' (trocken)' if trocken else ''}")
    try:
        ergebnisse, dazu = lauf(teile, k, 'kern-' + '-'.join(teile)[:40])
    except GedaechtnisFehler as e:
        print(f'ERGEBNIS: Schreiben gescheitert ({e})')
        return 1
    gut = sum(1 for e in ergebnisse.values() if e[0])
    print(f"ERGEBNIS: {gut} von {len(ergebnisse)} Teilen ok, {dazu} neue Alarme, Dateien: {', '.join(sorted(k.neu))}"
          + (' (trocken, nichts geschrieben)' if trocken else ''))
    if trocken:   # Grössen zeigen, keine Inhalte (im öffentlichen Protokoll stehen nie Titel)
        for n, i in sorted(k.neu.items()):
            print(f'  {n}: {groesse(i)} Bytes')
    return 0 if gut else 1


if __name__ == '__main__':
    sys.exit(main())
