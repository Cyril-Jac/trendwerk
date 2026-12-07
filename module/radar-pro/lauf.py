# -*- coding: utf-8 -*-
"""Trendwerk radar-pro: ein Durchlauf. Holt Depot, Trichter, Radar und Steckbriefe aus Supabase, liest Prognosemärkte, rechnet und schreibt
radar_pro.json zurück ins Gedächtnis (die App liest es dort).
Aufruf: python lauf.py                      echter Lauf (Umgebung: TRENDWERK_KEY)
        python lauf.py --ordner <ordner>    Probelauf mit Dateien aus einem Ordner, schreibt <ordner>/radar_pro.json, kein Netz
        python lauf.py --trocken            echte Daten lesen und rechnen, aber nichts schreiben
Ausgang 0 = geschrieben, 2 = Eingabedaten fehlen, 3 = Gedächtnis nicht erreichbar."""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from radar_pro import prognosemarkt as pm                      # noqa: E402
from radar_pro.basis import parameter                          # noqa: E402
from radar_pro.bericht import bauen                            # noqa: E402
from radar_pro.speicher import AUSGABE, RECHERCHE, Speicher    # noqa: E402
from radar_pro.trends import katalog_laden, landkarte          # noqa: E402

EINGABEN = {"data": "data.json", "trichter": "trichter.json", "scout": "scout.json", "steckbriefe": "steckbriefe.json", "recherche": RECHERCHE}


def aus_ordner(ordner):
    def lies(name):
        try:
            return json.loads((Path(ordner) / name).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
    e = {k: lies(n) for k, n in EINGABEN.items()}
    e["einstellungen"], e["maerkte_fest"] = lies("einstellungen.json"), lies("maerkte.json")
    return e


def aus_speicher(sp):
    e = {k: sp.datei(n) for k, n in EINGABEN.items()}
    e["einstellungen"], e["maerkte_fest"] = sp.einstellungen(), None
    return e


def rechnen(e, heute, netz=True):
    katalog = katalog_laden()
    sb = e["steckbriefe"] if isinstance(e["steckbriefe"], list) else (e["steckbriefe"] or {}).get("steckbriefe") or []
    stand = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    trends, _ = landkarte(e["data"], e["scout"], katalog, e["recherche"], e["trichter"], sb)
    maerkte, fehlt, quelle = e.get("maerkte_fest") or {}, [], "Datei"
    if not e.get("maerkte_fest"):
        maerkte, quelle = pm.aus_gedaechtnis(e["data"]), "letzter Tageslauf"
        if netz:
            neu, fehlt = pm.holen(pm.slugs_aus(trends, sb), stand)
            if neu:
                maerkte, quelle = {**maerkte, **neu}, "Polymarket"
    quellen = {"data": (e["data"] or {}).get("stand"), "trichter": (e["trichter"] or {}).get("stand") if e["trichter"] else None,
               "trichter_fehlt": not e["trichter"], "recherche": (e["recherche"] or {}).get("stand") if e["recherche"] else None,
               "katalog": katalog.get("stand"), "prognosemaerkte": quelle, "maerkte_ohne_stand": fehlt, "steckbriefe": len(sb), "scout": len(e["scout"] or [])}
    return bauen(e["data"], e["trichter"], e["scout"], sb, e["recherche"], katalog, maerkte, e["einstellungen"], heute, quellen)


def main(argv=None):
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--ordner")
    a.add_argument("--trocken", action="store_true")
    a.add_argument("--heute", help="JJJJ-MM-TT, nur für Tests")
    o = a.parse_args(argv)
    heute = dt.date.fromisoformat(o.heute) if o.heute else dt.date.today()
    start = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    sp = None
    try:
        if o.ordner:
            e = aus_ordner(o.ordner)
        else:
            sp = Speicher()
            e = aus_speicher(sp)
    except Exception as ex:   # Schlüssel oder Netz
        print(f"ERGEBNIS: Gedächtnis nicht erreichbar ({str(ex)[:160]})")
        return 3
    if not isinstance(e["data"], dict) or not e["data"].get("themen"):
        print("ERGEBNIS: data.json fehlt oder hat keine Themen, nichts gerechnet")
        return 2
    erg = rechnen(e, heute, netz=not o.ordner)
    # Protokoll ohne persönliche Werte: nur Anzahlen (das Actions-Protokoll eines öffentlichen Repos ist öffentlich lesbar)
    print(f"Trends {len(erg['trends'])}, Ranglistenzeilen {len(erg['rangliste'])}, Kandidaten {len(erg['kandidaten'])}, "
          f"offene Recherchen {len(erg['recherche_offen'])}, Parameter-Schema {erg['schema']}")
    if o.ordner:
        (Path(o.ordner) / AUSGABE).write_text(json.dumps(erg, ensure_ascii=False, indent=1), encoding="utf-8")
        print("ERGEBNIS: Probelauf geschrieben nach " + str(Path(o.ordner) / AUSGABE))
        return 0
    if o.trocken:
        print("ERGEBNIS: trocken gerechnet, nichts geschrieben")
        return 0
    ende = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    zeile = {"id": f"{start[:19]}-radar-pro", "lauf": "radar-pro", "start": start, "ende": ende, "ergebnis": "ok",
             "text": f"{len(erg['trends'])} Trends, {len(erg['kandidaten'])} Kandidaten", "schritte": []}
    try:
        sp.schreiben(AUSGABE, erg, "radar-pro", erg["stand"], zeile)
    except Exception as ex:
        print(f"ERGEBNIS: Schreiben fehlgeschlagen ({str(ex)[:160]})")
        return 3
    print("ERGEBNIS: radar_pro.json im Gedächtnis gespeichert")
    return 0


if __name__ == "__main__":
    sys.exit(main())
