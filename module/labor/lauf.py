# -*- coding: utf-8 -*-
"""Lauf des Moduls «labor»: Eingaben aus dem Gedächtnis lesen, Kurse holen, rechnen, labor.json und Dokumente schreiben.

Aufruf (aus dem Stamm des Repos):
  python -m module.labor.lauf                      echter Lauf (Schlüssel in TRENDWERK_KEY)
  python -m module.labor.lauf --trocken            rechnet, schreibt aber nichts ins Gedächtnis
  python -m module.labor.lauf --demo --aus x.json  erfundene Daten, ohne Netz (für Tests und die Vorschau)
Die Konsole zeigt nur Zähler und den Zustand der Schritte: Das Repo ist öffentlich, also auch das Protokoll des Workflows.
Ausgang 0 = alles geschrieben, 2 = gerechnet mit Fehlern in einzelnen Schritten, 3 = Gedächtnis oder Kurse nicht erreichbar."""
import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path

from . import VERSION, backtest, bilanz, coach, journal, kurse, regeln, wertung

ORDNER = Path(__file__).resolve().parent
DATEI = 'labor.json'
ENTSCHEIDE = 'entscheide.json'   # festgehaltene Ratschläge der Entscheidvorlage (Quelle der Entscheid-Bilanz, wächst nur)


def schritt(betrieb, name, fn):
    """Einen Rechenschritt ausführen; ein Fehler stoppt die anderen nicht. Fehlertexte nennen nur die Art, nie Daten."""
    try:
        wert = fn()
        betrieb.append({'name': name, 'ok': True})
        return wert
    except Exception as e:  # noqa: BLE001
        betrieb.append({'name': name, 'ok': False, 'text': type(e).__name__})
        return None


def rechnen(ein, laeufe=400):
    """Alles rechnen. ein: {'heute', 'reihen', 'universum', 'signale', 'trades', 'positionen', 'kern', 'werte', 'ich', 'saxo_zu_yahoo', 'alarme_alt',
    'vorlage', 'raete_alt'}. Rückgabe (labor, doks); labor['_raete'] ist die fortgeschriebene Liste der Ratschläge (für entscheide.json)."""
    heute, reihen, uni = ein['heute'], ein['reihen'], ein['universum']
    welt = uni['welt']
    betrieb, doks = [], []
    out = {'stand': dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(), 'version': VERSION, 'kurse_bis': heute, 'welt': welt}

    out['backtest'] = {
        'kern': schritt(betrieb, 'Rückrechnung Kernthemen', lambda: backtest.rueckrechnung(reihen, uni['kern'], welt, laeufe=laeufe, name='Kernthemen')),
        'breit': schritt(betrieb, 'Rückrechnung breites Universum',
                         lambda: backtest.rueckrechnung(reihen, uni['breit'], welt, laeufe=laeufe, name='Breites Universum nach Sektoren')),
    }
    out['wertung'] = schritt(betrieb, 'Signal-Wertung', lambda: wertung.auswerten(ein['signale'], reihen, welt, heute))

    karte = {}
    for t in ein['trades']:
        sym = kurse.yahoo_symbol(t['saxo'], ein.get('saxo_zu_yahoo'))
        if sym in reihen:
            karte[t['saxo']] = reihen[sym]
    out['coach'] = schritt(betrieb, 'Coach', lambda: coach.auswerten(ein['trades'], karte, heute))

    def waechter():
        verkaeufe = regeln.verkaeufe_aus(coach.positionen(ein['trades'], heute))
        return regeln.pruefen(ein['positionen'], verkaeufe, heute, ein.get('werte'), ein.get('kern') or ())
    out['regeln'] = schritt(betrieb, 'Regel-Wächter', waechter)
    def tagebuch():
        liste, schreiben = journal.abgleichen(list((ein.get('ich') or {}).values()), reihen, welt, heute)
        doks.extend(schreiben)
        return liste
    out['journal'] = schritt(betrieb, 'Journal', tagebuch)
    # Entscheid-Bilanz: Ratschläge festhalten (scheitert das, bleibt die alte Liste unverändert) und in Franken bewerten
    alt_raete = ein.get('raete_alt') or []
    raete = schritt(betrieb, 'Entscheide festhalten', lambda: bilanz.festhalten(alt_raete, ein.get('vorlage'), ein['positionen'], heute))
    out['_raete'] = raete if raete is not None else alt_raete
    out['bilanz'] = schritt(betrieb, 'Entscheid-Bilanz', lambda: bilanz.auswerten(out['_raete'], reihen, welt, heute))
    # Inbox: Regelverstösse (rot) und frisch abgeglichene Journal-Einträge (Hinweis)
    neu = list((out['regeln'] or {}).get('meldungen', []))
    for d in doks:
        ab = d['daten'].get('abgleich') or {}
        neu.append({'id': f"labor:journal:{d['id']}"[:120], 'zeit': heute, 'modul': 'labor', 'regel': 'journal', 'stufe': 'info',
                    'titel': 'Journal: Abgleich da', 'text': f"{ab.get('urteil', '')}. {ab.get('text', '')}"[:400], 'ziel': 'm-labor-journal'})
    neu += bilanz.meldungen(out['bilanz'], heute)
    out['alarme'] = regeln.alarme_mischen(neu, ein.get('alarme_alt'), heute)
    out['betrieb'] = betrieb
    return out, doks


# ---------------------------------------------------------------- Eingaben
def _json(x, std):
    if isinstance(x, (dict, list)):
        return x
    try:
        return json.loads(x) if x else std
    except (TypeError, ValueError):
        return std


def eingaben_lesen(sp):
    """Signale, Trades, Depot, Einstellungen und Journal aus dem Gedächtnis."""
    daten = _json(sp.datei('data.json'), {}) or {}
    depot = _json(sp.datei('depot.json'), {}) or {}
    ich = sp.doks('ich')
    signale = wertung.aus_csv(sp.datei('signal_verlauf.csv') or '')
    trades = coach.aus_csv(sp.datei('trades.csv') or '')
    pos = ((daten.get('depot') or {}).get('positionen')) or depot.get('positionen') or []
    kern = [k.get('sym') for k in (depot.get('kern') or []) if isinstance(k, dict)]
    if isinstance(daten.get('kern'), dict) and daten['kern'].get('sym'):
        kern.append(daten['kern']['sym'])
    karte = {p['saxo']: p['sym'] for p in (depot.get('positionen') or []) + (depot.get('kern') or []) if isinstance(p, dict) and p.get('saxo') and p.get('sym')}
    werte = (ich.get('einstellungen') or {}).get('werte') or {}
    alt = _json(sp.datei(DATEI), {}) or {}
    vorlage = _json(sp.datei('vorlage.json'), {}) or {}
    ent = _json(sp.datei(ENTSCHEIDE), None)
    raete_alt = ent.get('raete') if isinstance(ent, dict) and isinstance(ent.get('raete'), list) else None
    if raete_alt is None:  # Datei fehlt: Liste aus der letzten labor.json übernehmen, damit nie Geschichte verloren geht
        frueher = ((alt.get('bilanz') or {}) if isinstance(alt, dict) else {}).get('raete') or []
        raete_alt = [{k: v for k, v in r.items() if k not in ('laufend', 'h', 'abgeschlossen')} for r in frueher if isinstance(r, dict)]
    return {'signale': signale, 'trades': trades, 'positionen': [p for p in pos if isinstance(p, dict) and p.get('sym')], 'kern': kern,
            'werte': werte, 'ich': ich, 'saxo_zu_yahoo': karte, 'alarme_alt': alt.get('alarme') if isinstance(alt, dict) else None,
            'vorlage': vorlage if isinstance(vorlage, dict) else {}, 'raete_alt': raete_alt}


def symbole(ein, uni):
    s = {uni['welt']} | {x for k in ('kern', 'breit') for v in uni[k].values() for x in v}
    s |= {x['sym'] for x in ein['signale']} | {p['sym'] for p in ein['positionen']}
    s |= {d.get('sym') for d in ein['ich'].values() if d.get('typ') == 'journal'}
    s |= {kurse.yahoo_symbol(t['saxo'], ein['saxo_zu_yahoo']) for t in ein['trades'] if not coach.ist_etf(t['name'])}
    # Entscheid-Bilanz: Titel der Ratschläge und Devisen für die Rechnung in Franken
    raete = ein.get('raete_alt') or []
    s |= {r.get('sym') for r in raete} | {v.get('sym') for v in (ein.get('vorlage') or {}).get('vorschlaege') or [] if isinstance(v, dict)}
    s |= set(bilanz.devisen_symbole(raete + ein['positionen'] + [v for v in (ein.get('vorlage') or {}).get('vorschlaege') or [] if isinstance(v, dict)]))
    return sorted(x for x in s if x)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Trendwerk-Labor')
    ap.add_argument('--demo', action='store_true', help='erfundene Daten, ohne Netz')
    ap.add_argument('--trocken', action='store_true', help='nichts ins Gedächtnis schreiben')
    ap.add_argument('--aus', help='labor.json zusätzlich in diese Datei schreiben (nur mit --demo, sonst stünden echte Daten auf der Platte)')
    ap.add_argument('--laeufe', type=int, default=400, help='Zahl der Zufallsdepots')
    a = ap.parse_args(argv)

    if a.demo:
        from . import demo
        ein = demo.alles()
        labor, doks = rechnen(ein, laeufe=a.laeufe)
        labor.pop('_raete', None)
        labor['demo'] = True
        if a.aus:
            Path(a.aus).write_text(json.dumps(labor, ensure_ascii=False), encoding='utf-8')
        print(f"ERGEBNIS: Demo gerechnet, {sum(s['ok'] for s in labor['betrieb'])} von {len(labor['betrieb'])} Schritten ok, {len(doks)} Dokumente")
        return 0 if all(s['ok'] for s in labor['betrieb']) else 2

    schluessel = (os.environ.get('TRENDWERK_KEY') or os.environ.get('TW_KEY') or '').strip()
    if not schluessel:
        print('ERGEBNIS: kein Schlüssel (TRENDWERK_KEY fehlt), nichts gerechnet')
        return 3
    from .speicher import Speicher
    sp = Speicher(schluessel)
    try:
        ein = eingaben_lesen(sp)
    except Exception as e:  # noqa: BLE001
        print(f'ERGEBNIS: Gedächtnis nicht lesbar ({type(e).__name__}: {str(e)[:80]})')
        return 3
    uni = json.loads((ORDNER / 'universum.json').read_text(encoding='utf-8'))
    liste = symbole(ein, uni)
    reihen = kurse.laden(liste)
    print(f"Eingaben: {len(ein['signale'])} Signale, {len(ein['trades'])} Trades, {len(ein['positionen'])} Positionen, "
          f"{sum(1 for d in ein['ich'].values() if d.get('typ') == 'journal')} Journal-Einträge, {len(ein['raete_alt'])} Ratschläge, "
          f"{len(ein['vorlage'].get('vorschlaege') or [])} Vorschläge in der Vorlage; Kurse {len(reihen)} von {len(liste)}")
    if uni['welt'] not in reihen or len(reihen) < len(liste) * 0.5:
        print('ERGEBNIS: zu wenige Kurse (Yahoo nicht erreichbar oder gedrosselt), nichts geschrieben')
        return 3
    ein.update(heute=reihen[uni['welt']]['d'][-1], reihen=reihen, universum=uni)
    labor, doks = rechnen(ein, laeufe=a.laeufe)
    raete = labor.pop('_raete', None)
    labor['kurse_fehlen'] = len(liste) - len(reihen)
    for s in labor['betrieb']:
        print(f"  {'ok    ' if s['ok'] else 'FEHLER'} {s['name']}{'' if s['ok'] else ' (' + s['text'] + ')'}")
    alle_ok = all(s['ok'] for s in labor['betrieb'])
    if a.trocken:
        print(f'ERGEBNIS: trocken gerechnet, {len(doks)} Dokumente wären geschrieben worden')
        return 0 if alle_ok else 2
    try:
        sp.datei_schreiben(DATEI, labor, 'labor', labor['stand'])
        if raete is not None:
            sp.datei_schreiben(ENTSCHEIDE, {'stand': labor['stand'], 'version': VERSION, 'raete': raete}, 'labor', labor['stand'])
        if doks:
            sp.doks_schreiben(doks)
    except Exception as e:  # noqa: BLE001
        print(f'ERGEBNIS: Schreiben gescheitert ({type(e).__name__}: {str(e)[:80]})')
        return 3
    b = (labor.get('bilanz') or {}).get('summe', {}).get('laufend', {})
    print(f"ERGEBNIS: {DATEI} geschrieben, {len(doks)} Dokumente (Abgleiche im Journal), {len(labor['alarme'])} Einträge in der Inbox, Regelampel {labor['regeln']['ampel'] if labor.get('regeln') else 'unbekannt'}, "
          f"{len(raete or [])} Ratschläge in {ENTSCHEIDE} ({b.get('n', 0)} bewertet)")
    return 0 if alle_ok else 2


if __name__ == '__main__':
    sys.exit(main())
