"""Werkzeug der Redaktion (Befehlszeile). Läuft in der KI-Sitzung der Redaktion; kennt nur die Rolle «redaktion».

    TW_RK=<Schlüssel> python3 -m werk.redaktion start --art ausgabe      Lage holen, Arbeitsordner anlegen, Lauf melden
    TW_RK=<Schlüssel> python3 -m werk.redaktion kurse SYMBOL1 SYMBOL2 …   Kursbilder holen
    TW_RK=<Schlüssel> python3 -m werk.redaktion suche Firmenname        gültiges Yahoo-Symbol finden (Archiv, sonst Yahoo)
                      python3 -m werk.redaktion pruefen [--endgueltig]   Entwurf prüfen (ohne Schlüssel)
                      python3 -m werk.redaktion tokens autor claude-opus-5-5 123456
    TW_RK=<Schlüssel> python3 -m werk.redaktion einreichen               prüfen und veröffentlichen
    TW_RK=<Schlüssel> python3 -m werk.redaktion ende nichts "Grund"      Lauf ohne Veröffentlichung abschliessen
                      python3 -m werk.redaktion anlass                   Anlässe für eine Eilmeldung (Exit 3: keine)
    TW_RK=<Schlüssel> python3 -m werk.redaktion statut-vorschlag DATEI --version 1.0 --begruendung "…"

Arbeitsordner: $ARBEIT oder /tmp/redaktion. Darin: lage.json, lage.md, statut.md, entwurf.json, fakten.json, kurse/, kurse.md,
einwaende.json, faktenpruefung.json, tokens.json, prueflog.md, ergebnis.json."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

from . import kursbild, netz
from .kurse import zahl
from .pruefen import pruefen as pruefe_entwurf

ORDNER = Path(os.environ.get("ARBEIT", "/tmp/redaktion"))


def heute() -> str:
    return dt.datetime.now(ZoneInfo("Europe/Zurich")).date().isoformat()


def lies(name, standard=None):
    p = ORDNER / name
    if not p.exists():
        return standard
    return json.loads(p.read_text(encoding="utf-8"))


def schreib(name, daten):
    p = ORDNER / name
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(daten, str):
        p.write_text(daten, encoding="utf-8")
    else:
        p.write_text(json.dumps(daten, ensure_ascii=False, indent=2), encoding="utf-8")
    return p


def _p(x):
    return "–" if x is None else f"{x * 100:+.1f} %"


# ------------------------------------------------------------------ Lage als Text
def lage_text(l: dict) -> str:
    st = (l.get("statut") or {}).get("in_kraft") or {}
    z = l.get("zeugnis") or {}
    m = []
    m.append(f"# Lage der Redaktion – {l.get('heute_zuerich')}\n")
    m.append(f"Serverzeit {l.get('jetzt')}. Statut {st.get('version')}"
             f"{' (Probebetrieb: Calls zählen separat)' if str(st.get('version', '')).startswith('0.') else ''}. "
             f"Nächste Ausgabe Nr. {l.get('naechste_nummer')}.\n")
    m.append(f"**Eigene Bilanz:** {z.get('text') or 'noch keine'}\n")
    mk = l.get("markt") or {}
    if mk.get("werte"):
        m.append(f"## Markt (Stand {mk.get('stand')})\n")
        m.append("| Symbol | Name | Schluss | Datum | 1 Tag | 1 Woche | 1 Monat | seit Jahresbeginn |\n|---|---|---|---|---|---|---|---|")
        for w in mk["werte"]:
            m.append(f"| {w['symbol']} | {w.get('name') or ''} | {zahl(w.get('schluss'))} | {kursbild.iso_mit_tag(w.get('datum'))} | {_p(w.get('d1'))} | {_p(w.get('w1'))} | "
                     f"{_p(w.get('m1'))} | {_p(w.get('ytd'))} |")
        m.append("Beleg im Text: [D:KURS:SYMBOL:DATUM] mit Datum aus dieser Tabelle (JJJJ-MM-TT). "
                 "Alle Werte sind Schlusskurse abgeschlossener Handelstage.\n")
    an = (l.get("anlaesse") or {}).get("liste") or []
    if an:
        m.append("## Anlässe seit dem letzten Lauf\n")
        for a in an:
            m.append(f"- {a.get('call')} {a.get('art')}: {a.get('text')}")
        m.append("")
    offen = l.get("offene_calls") or []
    m.append(f"## Offene Calls ({len(offen)}) – zu jedem ist eine Haltung Pflicht (bleibt, ändert, raus)\n")
    if not offen:
        m.append("Keine offenen Calls.\n")
    for c in offen:
        s = c.get("stand") or {}
        e, erg = s.get("einstieg") or {}, s.get("ergebnis") or {}
        au = c.get("ausstieg") or {}
        m.append(f"### {c['id']} – {c.get('name')} ({c.get('symbol')}), {c.get('art')}, veröffentlicht {str(c.get('veroeffentlicht_at'))[:16]}")
        m.append(f"Zustand: {s.get('zustand') or 'noch nicht bewertet'}. Ausführung: {json.dumps(c.get('ausfuehrung'), ensure_ascii=False)}.")
        if e:
            m.append(f"Einstieg {e.get('datum')} zu {zahl(e.get('kurs'))} · letzter Schluss {zahl((s.get('letzter') or {}).get('kurs'))} "
                     f"am {(s.get('letzter') or {}).get('datum')} · Ergebnis nach Kosten {_p(erg.get('netto_chf'))} · gegen Welt "
                     f"{_p(erg.get('relativ_welt'))} · gegen Thema ({c.get('benchmark_thema')}) {_p(erg.get('relativ_thema'))}")
        m.append(f"Stopp {s.get('stopp', au.get('stopp'))} · Ziel {s.get('ziel', au.get('kursziel'))} · Horizont {s.get('horizont_bis') or c.get('horizont_bis')}"
                 f" · Einsatz {c.get('einsatz')} · Überzeugung {c.get('ueberzeugung')} · Faktenlage {c.get('faktenlage')}")
        m.append(f"These: {str(c.get('these') or '')[:900]}")
        m.append(f"Scheitern, wie vorab gedacht: {str(c.get('scheitern') or '')[:500]}")
        m.append(f"Ausstiegsplan: {au.get('plan')} · Signale: {'; '.join(au.get('signale') or [])}")
        for f in s.get("fahrplan") or [{"punkt": i, "ereignis": f.get("ereignis"), "erwartet_bis": f.get("erwartet_bis"), "urteil": "offen"}
                                       for i, f in enumerate(c.get("fahrplan") or [])]:
            m.append(f"- Fahrplan {f['punkt']}: {f.get('ereignis')} (bis {f.get('erwartet_bis')}) → {f.get('urteil')}")
        hs = [x for x in c.get("ereignisse") or [] if x.get("art") == "haltung"]
        if hs:
            h = hs[-1]
            m.append(f"Letzte Haltung ({str(h.get('zeit'))[:10]}): {h['daten'].get('haltung')} – {str(h['daten'].get('begruendung') or '')[:400]}")
        m.append("")
    zu = l.get("geschlossene_calls") or []
    if zu:
        m.append(f"## Abgeschlossene oder nicht ausgeführte Calls ({len(zu)})\n")
        for c in zu[-30:]:
            s = c.get("stand") or {}
            erg = s.get("ergebnis") or {}
            m.append(f"- {c['id']} {c.get('name')} ({c.get('symbol')}): {s.get('zustand')}, gegen Welt {_p(erg.get('relativ_welt'))}, "
                     f"Vierfeld {(s.get('vierfeld') or {}).get('feld') or '–'}")
        m.append("")
    aus = l.get("letzte_ausgaben") or []
    if aus:
        m.append("## Letzte Ausgaben (neueste zuerst)\n")
        for a in aus:
            bk = a.get("bester_kandidat") or {}
            m.append(f"### {a['id']} (Nr. {a.get('nummer')}, {a.get('art')}) – {a.get('titel')}")
            m.append(f"{a.get('lead') or ''}")
            if bk:
                m.append(f"Bester Kandidat: {bk.get('name')} ({bk.get('symbol')}) – kaufen: {bk.get('kaufen')}")
            if a.get("diesmal_nichts"):
                m.append("Diesmal nichts gekauft.")
            m.append("")
    fk = l.get("fakten") or []
    if fk:
        m.append(f"## Faktenbank (zitierbar mit ihrer Kennung, z. B. [{fk[0]['id']}])\n")
        for f in fk:
            m.append(f"- [{f['id']}] {f.get('aussage')} — {f.get('quelle_titel') or ''} {f.get('quelle_url')} ({f.get('quelle_datum')}, Stufe {f.get('stufe')})")
        m.append("")
    da = l.get("daten") or []
    if da:
        m.append("## Datenfakten aus Code (zitierbar als [D:QUELLE:SCHLÜSSEL:DATUM])\n")
        gesehen = set()
        for d in da:
            k = (d["quelle"], d["schluessel"])
            if k in gesehen:
                continue
            gesehen.add(k)
            m.append(f"- [D:{str(d['quelle']).upper()}:{d['schluessel']}:{d['datum']}] {json.dumps(d.get('wert'), ensure_ascii=False)[:300]}")
        m.append("")
    return "\n".join(m)


def entwurf_vorlage(art: str, l: dict) -> dict:
    return {
        "art": art, "titel": "", "dachzeile": "", "lead": "",
        "abschnitte": [{"titel": "", "text": ""}],
        "diesmal_nichts": False,
        "bester_kandidat": {"symbol": "", "name": "", "kaufen": None, "begruendung": ""} if art == "ausgabe" else None,
        "haltungen": [{"call": c["id"], "haltung": "", "begruendung": "", "aenderung": {}} for c in l.get("offene_calls") or []]
        if art == "ausgabe" else [],
        "calls": [], "fahrplan_pruefung": [], "gegenlesung": [],
    }


# ------------------------------------------------------------------ Befehle
def befehl_start(a):
    ORDNER.mkdir(parents=True, exist_ok=True)
    l = netz.get("redaktion", "lage")
    schreib("lage.json", l)
    schreib("lage.md", lage_text(l))
    st = (l.get("statut") or {}).get("in_kraft") or {}
    schreib("statut.md", st.get("text") or "")
    if not (ORDNER / "entwurf.json").exists() or a.neu:
        schreib("entwurf.json", entwurf_vorlage(a.art, l))
    for n, d in (("fakten.json", []), ("tokens.json", {"modelle": {}, "tokens": {}})):
        if not (ORDNER / n).exists():
            schreib(n, d)
    lauf = netz.post("redaktion", "lauf", {"art": a.art, "status": "laeuft", "text": f"Start {a.art}"})
    schreib("lauf.json", {"id": lauf.get("id"), "art": a.art, "start": dt.datetime.now(dt.timezone.utc).isoformat()})
    offen = l.get("offene_calls") or []
    print(f"Arbeitsordner {ORDNER} · Statut {st.get('version')} · {len(offen)} offene Calls · {len(l.get('fakten') or [])} Fakten in der Bank · "
          f"Lauf {lauf.get('id')}")
    if a.art == "eilmeldung":
        an = anlaesse(l)
        print(f"{len(an)} Anlässe für eine Eilmeldung")
        if not an:
            return 3
    return 0


def anlaesse(l: dict) -> list[dict]:
    offen = {c["id"] for c in l.get("offene_calls") or []}
    return [a for a in ((l.get("anlaesse") or {}).get("liste") or []) if a.get("call") in offen and a.get("eilig", True)]


def befehl_anlass(a):
    l = lies("lage.json") or netz.get("redaktion", "lage")
    an = anlaesse(l)
    for x in an:
        print(f"{x.get('call')} {x.get('art')}: {x.get('text')}")
    print(f"{len(an)} Anlässe")
    return 0 if an else 3


def befehl_kurse(a):
    kursbild.holen("redaktion", a.symbole, ORDNER, a.tage)
    return 0


def befehl_suche(a):
    kursbild.suchen("redaktion", " ".join(a.begriff))
    return 0


def kurse_laden() -> dict:
    aus = {}
    for p in (ORDNER / "kurse").glob("*.json") if (ORDNER / "kurse").exists() else []:
        b = json.loads(p.read_text(encoding="utf-8"))["bild"]
        aus[b["symbol"]] = b
    return aus


def befehl_pruefen(a, endgueltig=None):
    e = lies("entwurf.json")
    if e is None:
        print("entwurf.json fehlt")
        return 1
    fp = lies("faktenpruefung.json")
    if fp and fp.get("fahrplan_pruefung") and not e.get("fahrplan_pruefung"):
        e["fahrplan_pruefung"] = fp["fahrplan_pruefung"]
    r = pruefe_entwurf(e, lies("lage.json", {}), kurse_laden(), lies("fakten.json", []), heute(),
                       endgueltig=a.endgueltig if endgueltig is None else endgueltig, faktenpruefung=fp)
    zeilen = [f"# Prüfung {dt.datetime.now().strftime('%Y-%m-%d %H:%M')}", "", f"## Fehler ({len(r['fehler'])}) – blockieren", ""]
    zeilen += [f"- {x}" for x in r["fehler"]] or ["- keine"]
    zeilen += ["", f"## Hinweise ({len(r['hinweise'])}) – für den Faktenprüfer", ""] + ([f"- {x}" for x in r["hinweise"]] or ["- keine"])
    zeilen += ["", "## Kennzahlen", "", "```", json.dumps(r["kennzahlen"], ensure_ascii=False, indent=1), "```"]
    schreib("prueflog.md", "\n".join(zeilen))
    print("\n".join(zeilen))
    return 1 if r["fehler"] else 0


def befehl_tokens(a):
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    t["modelle"][a.rolle] = a.modell
    t["tokens"][a.rolle] = t["tokens"].get(a.rolle, 0) + int(a.anzahl)
    schreib("tokens.json", t)
    print(json.dumps(t, ensure_ascii=False))
    return 0


def befehl_einreichen(a):
    if befehl_pruefen(a, endgueltig=True):
        print("Nicht eingereicht: zuerst die Fehler beheben.")
        return 1
    e = lies("entwurf.json")
    fp = lies("faktenpruefung.json", {})
    if fp.get("fahrplan_pruefung") and not e.get("fahrplan_pruefung"):
        e["fahrplan_pruefung"] = fp["fahrplan_pruefung"]
    r = pruefe_entwurf(e, lies("lage.json", {}), kurse_laden(), lies("fakten.json", []), heute(), endgueltig=True, faktenpruefung=fp)
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    e["kennzahlen"] = {**(e.get("kennzahlen") or {}), **r["kennzahlen"]}
    for feld in ("kurz", "kandidaten"):   # Startseite der App: Briefing und Kandidatenliste
        if e.get(feld):
            e["kennzahlen"][feld] = e.pop(feld)
    e["faktenpruefung"] = {"geprueft": r["kennzahlen"].get("aussagen_geprueft", 0), "gestrichen": [
        {"satz": x.get("satz"), "grund": x.get("hinweis")} for x in (fp.get("aussagen") or []) if x.get("urteil") in ("nicht_gedeckt", "falsch")]}
    e["modelle"], e["tokens"] = t.get("modelle") or {}, t.get("tokens") or {}
    e["fakten"] = [{k: v for k, v in f.items()} for f in lies("fakten.json", [])]
    erg = netz.post("redaktion", "veroeffentlichen", e)
    schreib("ergebnis.json", erg)
    lauf = lies("lauf.json", {})
    if lauf.get("id"):
        netz.post("redaktion", "lauf", {"id": lauf["id"], "art": lauf.get("art"), "status": "ok", "modelle": e["modelle"], "tokens": e["tokens"],
                                        "kennzahlen": e["kennzahlen"], "text": f"veröffentlicht {erg.get('id')}"})
    calls = ", ".join(c["id"] for c in erg.get("calls") or []) or "keine neuen Calls"
    print(f"VERÖFFENTLICHT {erg.get('id')} (Nr. {erg.get('nummer')}) um {erg.get('veroeffentlicht_at')} · {calls} · "
          f"{erg.get('fakten')} Fakten{' · Probebetrieb' if erg.get('probe') else ''}")
    return 0


def befehl_ende(a):
    lauf = lies("lauf.json", {})
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    netz.post("redaktion", "lauf", {"id": lauf.get("id"), "art": lauf.get("art") or "redaktion", "status": a.status, "text": a.text,
                                    "modelle": t.get("modelle") or {}, "tokens": t.get("tokens") or {}})
    print(f"Lauf {lauf.get('id')} abgeschlossen: {a.status}")
    return 0


def befehl_statut(a):
    text = Path(a.datei).read_text(encoding="utf-8")
    print(json.dumps(netz.post("redaktion", "statut-vorschlag", {"version": a.version, "text": text, "begruendung": a.begruendung}),
                     ensure_ascii=False))
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(prog="werk.redaktion")
    sub = p.add_subparsers(dest="befehl", required=True)
    s = sub.add_parser("start")
    s.add_argument("--art", choices=["ausgabe", "eilmeldung", "these", "quartal"], default="ausgabe")
    s.add_argument("--neu", action="store_true", help="vorhandenen Entwurf durch eine leere Vorlage ersetzen")
    k = sub.add_parser("kurse")
    k.add_argument("symbole", nargs="+")
    k.add_argument("--tage", type=int, default=400)
    su = sub.add_parser("suche")
    su.add_argument("begriff", nargs="+")
    pr = sub.add_parser("pruefen")
    pr.add_argument("--endgueltig", action="store_true")
    t = sub.add_parser("tokens")
    t.add_argument("rolle")
    t.add_argument("modell")
    t.add_argument("anzahl")
    sub.add_parser("einreichen").add_argument("--endgueltig", action="store_true", default=True)
    en = sub.add_parser("ende")
    en.add_argument("status", choices=["ok", "teilweise", "fehler", "nichts"])
    en.add_argument("text")
    sub.add_parser("anlass")
    sv = sub.add_parser("statut-vorschlag")
    sv.add_argument("datei")
    sv.add_argument("--version", required=True)
    sv.add_argument("--begruendung", required=True)
    a = p.parse_args(argv)
    f = {"start": befehl_start, "kurse": befehl_kurse, "suche": befehl_suche, "pruefen": befehl_pruefen, "tokens": befehl_tokens, "einreichen": befehl_einreichen,
         "ende": befehl_ende, "anlass": befehl_anlass, "statut-vorschlag": befehl_statut}[a.befehl]
    try:
        return f(a)
    except netz.Fehler as e:
        print(f"FEHLER: {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
