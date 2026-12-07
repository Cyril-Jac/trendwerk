# -*- coding: utf-8 -*-
"""Eine Laufdatei ins Gedächtnis legen (Edge Function «trendwerk», POST /schreiben, dateien).
Gebraucht vom Claude-Lauf für Ergebnisse der Recherche, z. B. radar_pro_recherche.json.
Aufruf aus dem Stamm des Repos:  TRENDWERK_KEY=<K> python3 werkzeug/datei_hochladen.py <datei.json> [<name im Gedächtnis>] [--lauf <name>]
Der Schlüssel kommt nur aus der Umgebung und erscheint nie in der Ausgabe. Ausgabe: eine Zeile «ERGEBNIS: ...»."""
import datetime as dt
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

URL = os.environ.get('TW_URL') or 'https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk'
NAME = re.compile(r'^[a-z][a-z0-9_-]{1,60}\.json$')
ERLAUBT = {'radar_pro_recherche.json'}   # nur Dateien, die der Claude-Lauf liefert (Thesen schreibt module.thesen.lauf einbauen)


def nutzlast(name, inhalt, lauf, heute=None):
    if not NAME.match(name) or name not in ERLAUBT:
        raise ValueError(f'Name nicht erlaubt: {name}')
    roh = json.dumps(inhalt, ensure_ascii=False)
    stand = (inhalt.get('stand') if isinstance(inhalt, dict) else None) or (heute or dt.date.today().isoformat())
    return {'dateien': [{'name': name, 'inhalt': inhalt, 'groesse': len(roh.encode('utf-8')), 'lauf': lauf, 'stand': stand}]}


def main(argv=None):
    a = list(sys.argv[1:] if argv is None else argv)
    lauf = 'claude-lauf'
    if '--lauf' in a:
        i = a.index('--lauf'); lauf = a[i + 1][:40]; del a[i:i + 2]
    if not a:
        print(__doc__); return 2
    pfad = Path(a[0]); name = a[1] if len(a) > 1 else pfad.name
    schluessel = (os.environ.get('TRENDWERK_KEY') or os.environ.get('TW_KEY') or '').strip()
    if not schluessel:
        print('ERGEBNIS: kein Schlüssel (TRENDWERK_KEY fehlt), nichts geschrieben'); return 3
    try:
        inhalt = json.loads(pfad.read_text(encoding='utf-8'))
        daten = json.dumps(nutzlast(name, inhalt, lauf), ensure_ascii=False).encode('utf-8')
    except Exception as e:  # noqa: BLE001
        print(f'ERGEBNIS: Datei nicht lesbar oder nicht erlaubt ({type(e).__name__}: {str(e)[:120]})'); return 2
    req = urllib.request.Request(URL + '/schreiben', data=daten, method='POST',
                                 headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + schluessel})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            j = json.loads(r.read().decode('utf-8'))
    except Exception as e:  # noqa: BLE001
        print(f'ERGEBNIS: Gedächtnis nicht erreichbar ({type(e).__name__})'); return 3
    ok = bool(j.get('ok'))
    print(f"ERGEBNIS: {name} {'geschrieben' if ok else 'nicht geschrieben'}")
    return 0 if ok else 3


if __name__ == '__main__':
    sys.exit(main())
