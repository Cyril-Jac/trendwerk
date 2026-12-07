"""Werkzeug der Auskunft (Befehlszeile). Läuft in der KI-Sitzung «Auskunft»; kennt nur die Rolle «auskunft».
Die Auskunft beantwortet Cyrils Fragen zur Zeitung und erstellt Anfrage-Analysen im Reinraum. Sie schreibt nie an die Redaktion.

    TW_AK=<Schlüssel> python3 -m werk.auskunft offen                 offene Fragen und Anfragen (Exit 3: nichts zu tun)
    TW_AK=<Schlüssel> python3 -m werk.auskunft kontext call C-0003   Ausgabe/Call samt Fakten als Kontext
    TW_AK=<Schlüssel> python3 -m werk.auskunft kurse SYMBOL          Kursbild (wie bei der Redaktion)
    TW_AK=<Schlüssel> python3 -m werk.auskunft suche Firmenname      gültiges Yahoo-Symbol finden
    TW_AK=<Schlüssel> python3 -m werk.auskunft antwort <id> antwort.json      {antwort, quellen:[{titel,url,datum}]}
    TW_AK=<Schlüssel> python3 -m werk.auskunft anfrage <id> anfrage.json      {ergebnis:{…}, prognose:{…}}
    TW_AK=<Schlüssel> python3 -m werk.auskunft fehler frage|anfrage <id> "Grund"
    TW_AK=<Schlüssel> python3 -m werk.auskunft lauf ok|teilweise|fehler|nichts "Text"

Arbeitsordner: $ARBEIT oder /tmp/auskunft."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path

from . import kursbild, netz

ORDNER = Path(os.environ.get("ARBEIT", "/tmp/auskunft"))
MODELL = os.environ.get("AUSKUNFT_MODELL", "")
PROGNOSE_ARTEN = ("kauf", "warnung", "neutral")


def schreib(name, daten):
    p = ORDNER / name
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(daten, ensure_ascii=False, indent=2) if not isinstance(daten, str) else daten, encoding="utf-8")
    return p


def anfrage_pruefen(d: dict) -> list[str]:
    """Form einer Anfrage-Analyse: dieselben Pflichten wie ein Call, damit sie gleich gemessen werden kann."""
    f = []
    e, p = d.get("ergebnis"), d.get("prognose")
    if not isinstance(e, dict) or not isinstance(p, dict):
        return ["ergebnis und prognose müssen Objekte sein"]
    for k in ("urteil", "these", "risiken", "quellen"):
        if not e.get(k):
            f.append(f"ergebnis.{k} fehlt")
    if p.get("art") not in PROGNOSE_ARTEN:
        f.append("prognose.art: kauf, warnung oder neutral")
    try:
        if dt.date.fromisoformat(str(p.get("horizont_bis"))) <= dt.date.today() + dt.timedelta(days=14):
            f.append("prognose.horizont_bis: mindestens zwei Wochen")
    except ValueError:
        f.append("prognose.horizont_bis: Datum JJJJ-MM-TT")
    if p.get("art") != "neutral":
        for k in ("benchmark_thema", "einsatz", "ueberzeugung", "faktenlage"):
            if not p.get(k):
                f.append(f"prognose.{k} fehlt")
    return f


def befehl_offen(a):
    o = netz.get("auskunft", "offen")
    schreib("offen.json", o)
    print(f"{len(o['fragen'])} offene Fragen, {len(o['anfragen'])} offene Anfragen")
    for f in o["fragen"]:
        print(f"- Frage {f['id']} zu {f.get('bezug_art')} {f.get('bezug_id') or ''}: {f['frage'][:160]}")
    for x in o["anfragen"]:
        print(f"- Anfrage {x['id']}: {x['symbol']}")
    return 0 if (o["fragen"] or o["anfragen"]) else 3


def befehl_kontext(a):
    k = netz.get("auskunft", "kontext", art=a.art, id=a.id or "")
    p = schreib(f"kontext/{a.art}-{a.id or 'allgemein'}.json", k)
    print(f"Kontext in {p}")
    return 0


def befehl_kurse(a):
    kursbild.holen("auskunft", a.symbole, ORDNER, a.tage)
    return 0


def befehl_suche(a):
    kursbild.suchen("auskunft", " ".join(a.begriff))
    return 0


def befehl_antwort(a):
    d = json.loads(Path(a.datei).read_text(encoding="utf-8"))
    if not str(d.get("antwort") or "").strip():
        print("antwort fehlt")
        return 1
    r = netz.post("auskunft", "antwort", {"id": a.id, "antwort": d["antwort"], "quellen": d.get("quellen") or [], "modell": d.get("modell") or MODELL})
    print(f"beantwortet: {r.get('id')}")
    return 0


def befehl_anfrage(a):
    d = json.loads(Path(a.datei).read_text(encoding="utf-8"))
    f = anfrage_pruefen(d)
    if f:
        print("Nicht eingereicht:\n- " + "\n- ".join(f))
        return 1
    r = netz.post("auskunft", "anfrage", {"id": a.id, "ergebnis": d["ergebnis"], "prognose": d["prognose"], "modell": d.get("modell") or MODELL})
    print(f"Anfrage fertig: {r.get('id')} um {r.get('beantwortet_at')}")
    return 0


def befehl_fehler(a):
    print(netz.post("auskunft", "fehler", {"id": a.id, "art": a.art, "grund": a.grund}))
    return 0


def befehl_lauf(a):
    print(netz.post("auskunft", "lauf", {"art": "auskunft", "status": a.status, "text": a.text, "modelle": {"auskunft": MODELL} if MODELL else {}}))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(prog="werk.auskunft")
    sub = p.add_subparsers(dest="befehl", required=True)
    sub.add_parser("offen")
    k = sub.add_parser("kontext")
    k.add_argument("art", choices=["ausgabe", "call", "allgemein"])
    k.add_argument("id", nargs="?")
    ku = sub.add_parser("kurse")
    ku.add_argument("symbole", nargs="+")
    ku.add_argument("--tage", type=int, default=400)
    su = sub.add_parser("suche")
    su.add_argument("begriff", nargs="+")
    an = sub.add_parser("antwort")
    an.add_argument("id")
    an.add_argument("datei")
    af = sub.add_parser("anfrage")
    af.add_argument("id")
    af.add_argument("datei")
    fe = sub.add_parser("fehler")
    fe.add_argument("art", choices=["frage", "anfrage"])
    fe.add_argument("id")
    fe.add_argument("grund")
    la = sub.add_parser("lauf")
    la.add_argument("status", choices=["ok", "teilweise", "fehler", "nichts"])
    la.add_argument("text")
    a = p.parse_args(argv)
    f = {"offen": befehl_offen, "kontext": befehl_kontext, "kurse": befehl_kurse, "suche": befehl_suche, "antwort": befehl_antwort, "anfrage": befehl_anfrage,
         "fehler": befehl_fehler, "lauf": befehl_lauf}[a.befehl]
    try:
        return f(a)
    except netz.Fehler as e:
        print(f"FEHLER: {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
