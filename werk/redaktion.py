"""Werkzeug der Redaktion (Befehlszeile). Läuft in der KI-Sitzung der Redaktion; kennt nur die Rolle «redaktion».

    TW_RK=<Schlüssel> python3 -m werk.redaktion start --art ausgabe      Lage holen, Arbeitsordner anlegen, Lauf melden
    TW_RK=<Schlüssel> python3 -m werk.redaktion kurse SYMBOL1 SYMBOL2 …   Kursbilder holen
    TW_RK=<Schlüssel> python3 -m werk.redaktion suche Firmenname        gültiges Yahoo-Symbol finden (Archiv, sonst Yahoo)
                      python3 -m werk.redaktion kandidaten [--tief A B]  treiber.json und kandidaten.json prüfen (Grobauswahl, Tiefe)
    TW_RK=<Schlüssel> python3 -m werk.redaktion einreichungen [--text] SYM1 …   SEC: Kennzahlen, Einreichungen, mit --text die Texte
    TW_RK=<Schlüssel> python3 -m werk.redaktion quellen ART [BEGRIFF …]  Quellen der Recherche (werk/recherche.py): lagebild, top, maerkte,
                                                                         news, edgar, etf, aufmerksamkeit, cot, notenbanken, termine
                      python3 -m werk.redaktion treiber [T-0001]         offene Treiber (Lage) oder einer mit ganzem Verlauf (Schlüssel)
                      python3 -m werk.redaktion pruefen [--endgueltig]   Entwurf prüfen (ohne Schlüssel)
                      python3 -m werk.redaktion faktencheck              Entwurf festhalten, wie ihn der Faktenprüfer bekommt
                      python3 -m werk.redaktion nachpruefung             danach geänderte Sätze für den Faktenprüfer auflisten
                      python3 -m werk.redaktion tokens autor claude-opus-5-5 123456
                      python3 -m werk.redaktion vermerk "Text"           technischer Vermerk, steht am Ende beim Lauf (Betrieb)
    TW_RK=<Schlüssel> python3 -m werk.redaktion einreichen               prüfen und veröffentlichen (je Lauf genau einmal)
    TW_RK=<Schlüssel> python3 -m werk.redaktion ende nichts "Grund"      Lauf ohne Veröffentlichung abschliessen
                      python3 -m werk.redaktion anlass                   Anlässe für eine Eilmeldung (Exit 3: keine)
    TW_RK=<Schlüssel> python3 -m werk.redaktion statut-vorschlag DATEI --version 1.0 --begruendung "…"

Arbeitsordner: $ARBEIT oder /tmp/redaktion. Darin: lage.json, lage.md, statut.md, entwurf.json, fakten.json, treiber.json, kandidaten.json,
kurse/, kurse.md, einreichungen.json, einreichungen.md, einwaende.json, faktenpruefung.json, tokens.json, prueflog.md, ergebnis.json."""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

from . import belege, frisch, kursbild, netz, recherche
from .kurse import zahl
from .pruefen import BELEG, pruefen as pruefe_entwurf, tatsachensaetze, ungeprueft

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
    v = l.get("verzichte") or {}
    if v.get("n_calls"):
        m.append(f"**Bilanz der Verzichte** (bester Kandidat mit «nein», gemessen wie eine Warnung): {v.get('text')}\n")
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
    gep = kandidaten_bisher(l)
    if gep:
        m.append("## Schon geprüfte Kandidaten (letzte Ausgaben) – nur wieder auf die Liste, wenn seither etwas Neues passiert ist\n")
        for s, x in gep.items():
            m.append(f"- {x['name']} ({s}): {x['anzahl']}-mal geprüft, zuletzt {x['ausgabe']} → {x['urteil']}. {x['grund']}")
        m.append("")
    tr = l.get("treiber") or []
    m.append(f"## Treiber der Zeitung ({len(tr)} offen, höchstens 20) – jede Ausgabe pflegt sie, fällige werden geschlossen\n")
    if not tr:
        m.append("Noch keine Treiber. Die Recherche legt die ersten an.\n")
    for x in tr:
        faellig = str(x.get("bis")) < str(l.get("heute_zuerich"))
        w = x.get("wahrscheinlichkeit")
        m.append(f"### {x['id']} – {x.get('titel')} ({x.get('art')}, bis {x.get('bis')}{', FÄLLIG' if faellig else ''})")
        m.append(f"{str(x.get('beschreibung') or '')[:500]}")
        m.append(f"Urteil Wahrscheinlichkeit: {'–' if w is None else f'{float(w) * 100:.0f} %'}"
                 + " · " + markt_satz(x))
        if x.get("zwischenschritte"):
            m.append("Zwischenschritte: " + "; ".join(f"{z.get('ereignis')} (bis {z.get('bis')})" for z in x["zwischenschritte"]))
        m.append("Firmen: " + "; ".join(f"{f.get('name') or f.get('symbol')} ({f.get('symbol')}, {f.get('rolle')}): {str(f.get('wirkung') or '')[:160]}"
                                         for f in x.get("firmen") or []))
        le = x.get("letzte") or {}
        if le:
            m.append(f"Zuletzt ({le.get('ausgabe_id')}, {le.get('eintrag')}): {str((le.get('daten') or {}).get('aenderung') or '')[:300]}")
        m.append(f"Belege: {' '.join('[' + f + ']' for f in x.get('fakten') or [])} · Bewegungen bisher: {x.get('bewegungen', 0)}\n")
    zu = l.get("treiber_geschlossen") or []
    if zu:
        m.append("Zuletzt geschlossen: " + "; ".join(f"{x['id']} {x.get('titel')} → {x.get('status')}" for x in zu) + "\n")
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


def kandidaten_bisher(l: dict) -> dict:
    """{Symbol: letztes Urteil} aus den letzten Ausgaben (neueste zuerst): das Gedächtnis der Recherche für verworfene Titel."""
    aus = {}
    for a in l.get("letzte_ausgaben") or []:
        for k in (a.get("kennzahlen") or {}).get("kandidaten") or []:
            s = k.get("symbol")
            if not s:
                continue
            if s in aus:
                aus[s]["anzahl"] += 1
            else:
                aus[s] = {"name": k.get("name") or s, "urteil": k.get("urteil"), "ausgabe": a["id"], "anzahl": 1,
                          "grund": re.sub(r"\s+", " ", BELEG.sub("", str(k.get("grund") or ""))).replace(" .", ".").strip()[:220]}
    return aus


def maerkte_zuordnen(l: dict) -> None:
    """Je Treiber der jüngste Wert seines Prognosemarkts und ob er noch läuft: markt_stand laufend, abgelaufen, ohne_wert oder keiner."""
    heute_ = str(l.get("heute_zuerich") or heute())
    for x in l.get("treiber") or []:
        mk = x.get("markt") if isinstance(x.get("markt"), dict) else None
        x["markt"] = mk
        if not mk:
            x["markt_stand"] = "keiner"
            continue
        z = next((d for d in l.get("daten") or [] if d.get("quelle") in ("polymarket", "kalshi")
                  and ((d.get("wert") or {}).get("treiber") == x["id"] or (mk.get("slug") and d.get("schluessel") == mk["slug"]))), None)
        w = (z or {}).get("wert") or {}
        x["markt_wert"] = {**w, "datum": z["datum"], "beleg": f"D:{z['quelle'].upper()}:{z['schluessel']}:{z['datum']}"} if z else None
        vorbei = w.get("geschlossen") or (w.get("ende") and str(w["ende"])[:10] < heute_)
        x["markt_stand"] = "ohne_wert" if not z else "abgelaufen" if vorbei else "laufend"


def markt_satz(x: dict) -> str:
    w, st = x.get("markt_wert") or {}, x.get("markt_stand")
    if st == "laufend":
        return f"Prognosemarkt «{w.get('frage')}»: {float(w.get('ja') or 0) * 100:.0f} % am {w.get('datum')}"
    if st == "abgelaufen":
        return f"**Prognosemarkt abgelaufen** («{w.get('frage')}», Ende {w.get('ende')}): neuen setzen oder null"
    if st == "ohne_wert":
        return "Prognosemarkt verknüpft, aber ohne Wert: url und auspraegung prüfen"
    return "kein Prognosemarkt verknüpft (gibt es einen zur selben Frage, setzen)"


def entwurf_vorlage(art: str, l: dict) -> dict:
    return {
        "art": art, "titel": "", "dachzeile": "", "lead": "",
        "abschnitte": [{"titel": "", "text": ""}],
        "diesmal_nichts": False,
        "bester_kandidat": {"symbol": "", "name": "", "kaufen": None, "begruendung": ""} if art == "ausgabe" else None,
        "haltungen": [{"call": c["id"], "haltung": "", "begruendung": "", "aenderung": {}} for c in l.get("offene_calls") or []]
        if art == "ausgabe" else [],
        "calls": [], "fahrplan_pruefung": [], "gegenlesung": [], "treiber": [],
    }


# ------------------------------------------------------------------ Befehle
def befehl_start(a):
    ORDNER.mkdir(parents=True, exist_ok=True)
    l = netz.get("redaktion", "lage")
    maerkte_zuordnen(l)
    if a.art in ("ausgabe", "eilmeldung"):   # der Quartalsrückblick stützt sich auf das Zeugnis des Werks
        print(frisch.auffrischen(l))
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


def befehl_quellen(a):
    return recherche.befehl(netz, ORDNER, a)


def befehl_suche(a):
    kursbild.suchen("redaktion", " ".join(a.begriff))
    return 0


# ------------------------------------------------------------------ Kandidaten: aus einem Treiber, nicht aus dem Terminkalender
def _plus_tage(tage: int) -> str:
    return (dt.date.fromisoformat(heute()) + dt.timedelta(days=tage)).isoformat()


def treiber_neu_pruefen(tj: dict, ids: set) -> list[str]:
    """Neue Treiber der Recherche: Ereignis oder Trend, bis spätestens in 12 Monaten (länger nur mit Zwischenschritten),
    Firmen mit Rolle, Belege. Die Wahrscheinlichkeit schätzt der Autor; ein Prognosemarkt ist dafür ein Beleg."""
    F = []
    in_jahr = _plus_tage(366)
    for x in (tj or {}).get("neu") or []:
        k = x.get("lokal") or x.get("titel") or "?"
        if not re.match(r"^T\d{1,3}$", str(x.get("lokal") or "")):
            F.append(f"treiber.json {k}: lokale Kennung T1, T2 … fehlt")
        if x.get("art") not in ("ereignis", "trend"):
            F.append(f"treiber.json {k}: art ereignis oder trend")
        if len(str(x.get("beschreibung") or "").strip()) < 40:
            F.append(f"treiber.json {k}: beschreibung (was eintreten kann, ein bis zwei Sätze)")
        b = str(x.get("bis") or "")
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", b) or b < heute():
            F.append(f"treiber.json {k}: bis als künftiges Datum")
        elif b > in_jahr and not x.get("zwischenschritte"):
            F.append(f"treiber.json {k}: über 12 Monate nur mit zwischenschritten, an denen sich die These zeigt")
        if not x.get("firmen") or not all(f.get("symbol") and f.get("rolle") in ("profiteur", "verlierer", "zweite_reihe") for f in x.get("firmen")):
            F.append(f"treiber.json {k}: firmen mit symbol und rolle (profiteur, verlierer, zweite_reihe)")
        tf = x.get("fakten") or []
        if not tf or any(str(f) not in ids for f in tf):
            F.append(f"treiber.json {k}: fakten müssen auf fakten.json oder die Faktenbank zeigen")
    return F


def kandidaten_pruefen(k: dict, fakten: list, tj: dict | None = None, lage: dict | None = None, tief: list | None = None) -> list[str]:
    """Grobauswahl: fünf bis acht Kandidaten, jeder an einem Treiber (offen in der Lage oder neu in treiber.json), mit Rolle,
    Wirkung und Beleg, mindestens einer aus der zweiten Reihe (Zulieferer, Engpass) oder ein Verlierer. Tiefe (--tief):
    die zwei gewählten Titel mit mindestens acht Fakten. Frische Quartalszahlen sind Beleg, nie Grund der Aufnahme."""
    F = []
    lage = lage or {}
    ids = {str(f.get("lokal")) for f in fakten or []} | {str(f.get("id")) for f in lage.get("fakten") or []}
    bekannte = {x["id"] for x in lage.get("treiber") or []} | {str(x.get("lokal")) for x in (tj or {}).get("neu") or []}
    F += treiber_neu_pruefen(tj or {}, ids)
    bisher = kandidaten_bisher(lage)
    nach_id = {str(f.get("lokal")): f for f in fakten or []}
    liste = (k or {}).get("kandidaten")
    if not isinstance(liste, list) or not liste:
        return F + ["kandidaten.json: keine Kandidaten"]
    if not 3 <= len(liste) <= 8:
        F.append(f"kandidaten.json: {len(liste)} Kandidaten, erwartet fünf bis acht (Grobauswahl)")
    for c in liste:
        n = c.get("name") or c.get("symbol") or "?"
        if str(c.get("treiber") or "") not in bekannte:
            F.append(f"{n}: treiber muss ein offener Treiber (T-0001) oder ein neuer aus treiber.json (T1) sein")
        if c.get("rolle") not in ("profiteur", "verlierer", "zweite_reihe"):
            F.append(f"{n}: rolle profiteur, verlierer oder zweite_reihe")
        if len(str(c.get("wirkung") or "").strip()) < 40:
            F.append(f"{n}: wirkung fehlt (warum gerade diese Firma am Treiber hängt, mit Grössenordnung)")
        cf = c.get("fakten") or []
        if not cf or any(str(f) not in ids for f in cf):
            F.append(f"{n}: fakten müssen auf fakten.json oder die Faktenbank zeigen")
        if not c.get("symbol") or not c.get("themen_etf"):
            F.append(f"{n}: symbol und themen_etf nötig")
        if c.get("ordnung") not in (1, 2, 3):
            F.append(f"{n}: ordnung 1, 2 oder 3 (wie direkt der Treiber wirkt, Statut 3a.1 Schritt 3)")
        if not str(c.get("herkunft") or "").startswith(("etf:", "treiber")):
            F.append(f"{n}: herkunft «etf:<Symbol>» (Universum aus quellen etf) oder «treiber» – nie eine Schlagzeile (Statut 3a.1 Schritt 5)")
        alt = bisher.get(c.get("symbol"))
        if alt and alt["urteil"] == "nein" and len(str(c.get("neu_seit") or "").strip()) < 40:
            F.append(f"{n}: schon {alt['anzahl']}-mal geprüft und zuletzt verworfen ({alt['ausgabe']}: {alt['grund'][:90]}); "
                     "neu_seit nennen (was sich seither geändert hat, mit Beleg) oder einen anderen Titel nehmen")
    if not any(c.get("rolle") in ("zweite_reihe", "verlierer") for c in liste):
        F.append("kandidaten.json: mindestens ein Kandidat aus der zweiten Reihe (Zulieferer, Engpass) oder ein Verlierer des Treibers")
    for s in tief or []:
        c = next((x for x in liste if x.get("symbol") == s), None)
        if not c:
            F.append(f"Tiefe {s}: nicht in kandidaten.json")
        elif len(c.get("fakten") or []) < 8:
            F.append(f"Tiefe {s}: {len(c.get('fakten') or [])} Fakten, für die Tiefenprüfung mindestens acht (Bewertung, Erwartungen, "
                     "Gegenargumente, Einreichungen)")
        for b in (c or {}).get("fakten") or []:
            f = nach_id.get(str(b)) or {}
            if f.get("nur_titel"):
                F.append(f"Tiefe {s}: {b} stützt sich nur auf eine Überschrift. Den Treffer abrufen und den Wortlaut in original eintragen, oder streichen")
            if belege.schwach(f) and not f.get("nachgesucht"):
                F.append(f"Tiefe {s}: {b} steht nur bei {belege.rechner(f.get('quelle_url'))} (unbekannte Seite). Einmal nachsuchen: bessere Quelle "
                         "eintragen oder zweitquelle_url und zweitquelle_stufe; findet sich keine, nachgesucht: true")
    return F


def befehl_kandidaten(a):
    F = kandidaten_pruefen(lies("kandidaten.json", {}), lies("fakten.json", []), lies("treiber.json", {}), lies("lage.json", {}), a.tief)
    for x in F:
        print(f"- {x}")
    print(f"{len(F)} Mängel" if F else "Kandidaten in Ordnung")
    return 1 if F else 0


# ------------------------------------------------------------------ Einreichungen bei der SEC (Gegenprobe)
def einreichungen_text(d: dict) -> str:
    m = ["# Einreichungen bei der US-Börsenaufsicht (SEC)", "",
         f"Abgerufen {d.get('abgerufen') or '–'}, die letzten 180 Tage, Text der 8-K und 6-K der letzten 120 Tage (ohne Beilagen).",
         "Stufe A. Als Fakt zitierbar mit der Adresse der Einreichung als quelle_url und ihrem Datum; die Adresse nicht abrufen, "
         "der Text steht hier. Einreichungen kommen oft spät und sind dann meist eingepreist: Sie sind Gegenprobe (steht dort "
         "etwas, das eine These bricht oder stützt?), keine Voraussetzung für ein Urteil.", ""]
    if d.get("hinweis"):
        m += [f"**Hinweis:** {d['hinweis']}", ""]
    for sym, t in (d.get("titel") or {}).items():
        m.append(f"## {sym}{' – ' + t['name'] if t.get('name') else ''}")
        if t.get("hinweis"):
            m += [str(t["hinweis"]), ""]
            continue
        kz = t.get("kennzahlen") or []
        if kz:
            m += ["", "| Kennzahl (Quartals- und Jahresbericht) | Wert | Stichtag | Vorjahr | Bericht |", "|---|---|---|---|---|"]
            for z in kz:
                vj = z.get("vorjahr") or {}
                m.append(f"| {z.get('name')} ({z.get('begriff')}) | {_gross(z.get('wert'))} {z.get('einheit')} | {z.get('stichtag')} | "
                         f"{_gross(vj.get('wert')) if vj else '–'} | {z.get('form')} vom {z.get('eingereicht')} · {z.get('url')} |")
            m.append("")
        ein = t.get("einreichungen") or []
        if not ein:
            m += ["Keine Einreichungen in den letzten 180 Tagen.", ""]
            continue
        for e in ein:
            items = "; ".join(f"Item {i.get('nr')}{' ' + i['was'] if i.get('was') else ''}" for i in e.get("items") or [])
            zusatz = items or (e.get("beschreibung") or "")
            m.append(f"- {e.get('datum')} {e.get('form')}{' – ' + zusatz if zusatz else ''} · {e.get('url')}")
        for e in ein:
            if e.get("text"):
                m += ["", f"### {e.get('form')} vom {e.get('datum')} · {e.get('url')}", "", str(e["text"])]
        m.append("")
    return "\n".join(m)


def _gross(x) -> str:
    try:
        v = float(x)
    except (TypeError, ValueError):
        return "–"
    for grenze, name in ((1e9, "Mrd."), (1e6, "Mio.")):
        if abs(v) >= grenze:
            return f"{v / grenze:,.2f} {name}".replace(",", "'")
    return f"{v:,.0f}".replace(",", "'")


def befehl_einreichungen(a):
    syms = list(dict.fromkeys(s.strip() for s in a.symbole if s.strip()))
    d = lies("einreichungen.json", {"titel": {}}) or {"titel": {}}
    d.pop("hinweis", None)
    for i in range(0, len(syms), 3):
        try:
            j = netz.get("redaktion", "einreichungen", symbole=",".join(syms[i:i + 3]), **({"text": "1"} if a.text else {}))
        except netz.Fehler as e:   # die SEC ist Gegenprobe, kein Muss: ohne Antwort geht der Lauf weiter
            print(f"SEC nicht erreichbar ({e}); weiter ohne, Lücke vermerken")
            d["hinweis"] = "SEC war in diesem Lauf nicht erreichbar."
            break
        d["titel"].update(j.get("titel") or {})
        d["abgerufen"] = j.get("abgerufen") or d.get("abgerufen")
        if j.get("hinweis"):
            d["hinweis"] = j["hinweis"]
            print(j["hinweis"])
            break
    schreib("einreichungen.json", d)
    schreib("einreichungen.md", einreichungen_text(d))
    for s in syms:
        t = (d["titel"].get(s) or {})
        ein = t.get("einreichungen") or []
        mit_text = sum(1 for e in ein if e.get("text"))
        n_kz = len(t.get("kennzahlen") or [])
        print(f"{s}: {t.get('hinweis') or f'{n_kz} Kennzahlen, {len(ein)} Einreichungen, {mit_text} mit Text'}")
    return 0


def befehl_treiber(a):
    if a.id:
        d = netz.get("redaktion", "treiber", id=a.id)
        schreib(f"treiber/{a.id}.json", d)
        x = d.get("treiber") or {}
        print(f"{x.get('id')} – {x.get('titel')} ({x.get('art')}, {x.get('status')}, bis {x.get('bis')})")
        print(x.get("beschreibung") or "")
        for v in d.get("verlauf") or []:
            print(f"- {v.get('ausgabe_id')} {v.get('eintrag')}: {(v.get('daten') or {}).get('aenderung')}")
        print(f"{len(d.get('fakten') or [])} Fakten in treiber/{a.id}.json")
        return 0
    for x in (lies("lage.json", {}) or {}).get("treiber") or []:
        print(f"{x['id']} {x.get('titel')} (bis {x.get('bis')}, {len(x.get('firmen') or [])} Firmen)")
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
                       endgueltig=a.endgueltig if endgueltig is None else endgueltig, faktenpruefung=fp, geprueft=lies("entwurf_geprueft.json"))
    zeilen = [f"# Prüfung {dt.datetime.now().strftime('%Y-%m-%d %H:%M')}", "", f"## Fehler ({len(r['fehler'])}) – blockieren", ""]
    zeilen += [f"- {x}" for x in r["fehler"]] or ["- keine"]
    zeilen += ["", f"## Hinweise ({len(r['hinweise'])}) – für den Faktenprüfer", ""] + ([f"- {x}" for x in r["hinweise"]] or ["- keine"])
    zeilen += ["", "## Kennzahlen", "", "```", json.dumps(r["kennzahlen"], ensure_ascii=False, indent=1), "```"]
    schreib("prueflog.md", "\n".join(zeilen))
    print("\n".join(zeilen))
    return 1 if r["fehler"] else 0


def befehl_faktencheck(a):
    """Den Entwurf festhalten, wie ihn der Faktenprüfer bekommt. Danach zählt jeder geänderte Tatsachensatz als ungeprüft."""
    e = lies("entwurf.json")
    if e is None:
        print("entwurf.json fehlt")
        return 1
    schreib("entwurf_geprueft.json", e)
    print(f"Festgehalten: {len(tatsachensaetze(e))} Sätze mit Beleg oder Zahl. Jetzt den Faktenprüfer starten.")
    return 0


def befehl_nachpruefung(a):
    """Sätze, die seit der Faktenprüfung neu oder geändert sind, für den Faktenprüfer auflisten (Exit 1, solange welche offen sind)."""
    e, g = lies("entwurf.json"), lies("entwurf_geprueft.json")
    if e is None or g is None:
        print("Zuerst «faktencheck» ausführen")
        return 2
    offen = ungeprueft(e, g, lies("faktenpruefung.json", {}))
    schreib("nachpruefung.json", [{"stelle": st, "satz": s} for st, s in offen])
    for st, s in offen:
        print(f"- {st}: {s[:160]}")
    print(f"{len(offen)} Sätze nachzuprüfen (nachpruefung.json)" if offen else "Alle geänderten Sätze sind geprüft")
    return 1 if offen else 0


def befehl_tokens(a):
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    t["modelle"][a.rolle] = a.modell
    t["tokens"][a.rolle] = t["tokens"].get(a.rolle, 0) + int(a.anzahl)
    schreib("tokens.json", t)
    print(json.dumps(t, ensure_ascii=False))
    return 0


def befehl_vermerk(a):
    """Kurzer technischer Vermerk (z. B. «Agententyp unbekannt»), der am Ende beim Lauf in der App unter Betrieb steht."""
    v = lies("vermerke.json", []) + [a.text[:200]]
    schreib("vermerke.json", v)
    print(f"{len(v)} Vermerke")
    return 0


def mit_vermerken(text: str) -> str:
    v = lies("vermerke.json", [])
    return text + (f" · Vermerk: {'; '.join(dict.fromkeys(v))}" if v else "")


def schon_erschienen(e: dict, seit: str) -> dict | None:
    """Nach einem Verbindungsabbruch: Steht die Ausgabe dieses Laufs (gleiche Art, gleicher Titel, seit dem Start) schon in der Zeitung?"""
    zeit = lambda x: dt.datetime.fromisoformat(str(x).replace("Z", "+00:00"))
    for x in netz.get("redaktion", "lage").get("letzte_ausgaben") or []:
        if x.get("art") == e.get("art") and x.get("titel") == e.get("titel") and zeit(x.get("veroeffentlicht_at")) >= zeit(seit):
            return {"id": x["id"], "nummer": x.get("nummer"), "veroeffentlicht_at": x.get("veroeffentlicht_at"), "calls": [],
                    "fakten": len(e.get("fakten") or []), "probe": x.get("probe")}
    return None


def veroeffentlichen(e: dict, seit: str) -> dict:
    """Genau einmal veröffentlichen: ein Versuch; antwortet der Server nicht oder mit 5xx, zuerst nachsehen, dann höchstens einmal wiederholen."""
    for versuch in (1, 2):
        try:
            return netz.post("redaktion", "veroeffentlichen", e, versuche=1)
        except netz.Fehler as x:
            if not re.search(r"keine Antwort|: 5\d\d ", str(x)):
                raise   # abgelehnt: Grund lesen und beheben
            da = schon_erschienen(e, seit)
            if da:
                return da
            if versuch == 2:
                raise


def befehl_einreichen(a):
    fertig = lies("ergebnis.json")
    if fertig and fertig.get("lauf") == (lies("lauf.json", {}) or {}).get("id"):
        print(f"Dieser Lauf hat schon veröffentlicht: {fertig.get('id')}. Nichts mehr zu tun.")
        return 0
    if befehl_pruefen(a, endgueltig=True):
        print("Nicht eingereicht: zuerst die Fehler beheben.")
        return 1
    e = lies("entwurf.json")
    fp = lies("faktenpruefung.json", {})
    if fp.get("fahrplan_pruefung") and not e.get("fahrplan_pruefung"):
        e["fahrplan_pruefung"] = fp["fahrplan_pruefung"]
    r = pruefe_entwurf(e, lies("lage.json", {}), kurse_laden(), lies("fakten.json", []), heute(), endgueltig=True, faktenpruefung=fp,
                       geprueft=lies("entwurf_geprueft.json"))
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    e["kennzahlen"] = {**(e.get("kennzahlen") or {}), **r["kennzahlen"]}
    for feld in ("kurz", "kandidaten"):   # Startseite der App: Briefing und Kandidatenliste
        if e.get(feld):
            e["kennzahlen"][feld] = e.pop(feld)
    e["faktenpruefung"] = {"geprueft": r["kennzahlen"].get("aussagen_geprueft", 0), "gestrichen": [
        {"satz": x.get("satz"), "grund": x.get("hinweis")} for x in (fp.get("aussagen") or []) if x.get("urteil") in ("nicht_gedeckt", "falsch")]}
    e["modelle"], e["tokens"] = t.get("modelle") or {}, t.get("tokens") or {}
    e["fakten"] = [{k: v for k, v in f.items()} for f in lies("fakten.json", [])]
    lauf = lies("lauf.json", {})
    erg = veroeffentlichen(e, lauf.get("start") or dt.datetime.now(dt.timezone.utc).isoformat())
    schreib("ergebnis.json", {**erg, "lauf": lauf.get("id")})
    if lauf.get("id"):
        netz.post("redaktion", "lauf", {"id": lauf["id"], "art": lauf.get("art"), "status": "ok", "modelle": e["modelle"], "tokens": e["tokens"],
                                        "kennzahlen": e["kennzahlen"], "text": mit_vermerken(f"veröffentlicht {erg.get('id')}")})
    calls = ", ".join(c["id"] for c in erg.get("calls") or []) or "keine neuen Calls"
    print(f"VERÖFFENTLICHT {erg.get('id')} (Nr. {erg.get('nummer')}) um {erg.get('veroeffentlicht_at')} · {calls} · "
          f"{erg.get('fakten')} Fakten{' · Probebetrieb' if erg.get('probe') else ''}")
    return 0


def befehl_ende(a):
    lauf = lies("lauf.json", {})
    t = lies("tokens.json", {"modelle": {}, "tokens": {}})
    netz.post("redaktion", "lauf", {"id": lauf.get("id"), "art": lauf.get("art") or "redaktion", "status": a.status, "text": mit_vermerken(a.text),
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
    ka = sub.add_parser("kandidaten")
    ka.add_argument("--tief", nargs="*", default=[])
    ei = sub.add_parser("einreichungen")
    ei.add_argument("--text", action="store_true", help="auch den Text der wichtigen 8-K und 6-K (Tiefenprüfung, offene Calls)")
    ei.add_argument("symbole", nargs="+")
    qu = sub.add_parser("quellen")
    qu.add_argument("art", choices=["lagebild", "top", "maerkte", "schlagzeilen", "news", "edgar", "etf", "aufmerksamkeit", "cot", "notenbanken", "termine"])
    qu.add_argument("begriff", nargs="*")
    qu.add_argument("--tage", type=int, default=0)
    qu.add_argument("--formen", default="")
    qu.add_argument("--sektor", default="")
    qu.add_argument("--sprache", default="en")
    qu.add_argument("--aenderungen", action="store_true", help="Lagebild Mittwoch/Freitag: nur Änderungen seit der letzten Ausgabe")
    tr = sub.add_parser("treiber")
    tr.add_argument("id", nargs="?")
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
    ve = sub.add_parser("vermerk")
    ve.add_argument("text")
    sub.add_parser("faktencheck")
    sub.add_parser("nachpruefung")
    sub.add_parser("anlass")
    sv = sub.add_parser("statut-vorschlag")
    sv.add_argument("datei")
    sv.add_argument("--version", required=True)
    sv.add_argument("--begruendung", required=True)
    a = p.parse_args(argv)
    f = {"start": befehl_start, "kurse": befehl_kurse, "suche": befehl_suche, "kandidaten": befehl_kandidaten, "einreichungen": befehl_einreichungen, "quellen": befehl_quellen, "treiber": befehl_treiber, "pruefen": befehl_pruefen, "tokens": befehl_tokens, "einreichen": befehl_einreichen,
         "ende": befehl_ende, "vermerk": befehl_vermerk, "faktencheck": befehl_faktencheck, "nachpruefung": befehl_nachpruefung, "anlass": befehl_anlass, "statut-vorschlag": befehl_statut}[a.befehl]
    try:
        return f(a)
    except netz.Fehler as e:
        print(f"FEHLER: {e}")
        return 2


if __name__ == "__main__":
    sys.exit(main())
