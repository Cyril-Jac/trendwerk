"""Reibungsloser Betrieb: keine Freigaben im Lauf, frischer Stand beim Start, genau eine Veröffentlichung."""
import argparse
import json
import re
from pathlib import Path

import pytest

from werk import frisch, netz, redaktion
from werk.kurse import KERN, WELT, leer
from werk.recherche import GESPERRT

REPO = Path(__file__).resolve().parents[2]
ERLAUBT = {"Read", "Write", "Edit", "Bash", "Glob", "Grep", "WebSearch", "WebFetch"}


def kopf(p):
    return dict(z.split(": ", 1) for z in p.read_text(encoding="utf-8").split("---")[1].strip().splitlines())


def test_rollen_werkzeuge_und_webregel():
    dateien = sorted((REPO / "redaktion/agenten").glob("*.md"))
    assert len(dateien) == 6
    for p in dateien:
        k = kopf(p)
        assert k["name"] == p.stem and k["model"] in ("opus", "sonnet")
        # Ohne «tools» erbt eine Rolle alles, auch Browser und Konnektoren. Die Websuche liefert Unteragenten nur Titel:
        # Wer sucht, darf darum abrufen, aber nur Adressen aus den eigenen Treffern (alle anderen verlangen eine Freigabe).
        w = set(k["tools"].split(", "))
        assert w <= ERLAUBT and ("WebSearch" in w) == ("WebFetch" in w), p.name
        assert "WebSearch" not in w or "Zeichen für Zeichen in einem deiner eigenen Suchtreffer" in p.read_text(encoding="utf-8"), p.name
        ziel = re.search(r"/tmp/tw/(redaktion/\S+\.md)", p.read_text(encoding="utf-8")).group(1)
        assert (REPO / ziel).exists()


def test_ablaeufe_nennen_nur_vorhandene_typen():
    da = {p.stem for p in (REPO / "redaktion/agenten").glob("*.md")}
    alle = ""
    for p in (REPO / "redaktion/ablauf").glob("*.md"):
        t = p.read_text(encoding="utf-8")
        alle += t
        assert set(re.findall(r'subagent_type: "(tw-[a-z]+)"', t)) <= da, p.name
        assert "Webseiten darum nur über Treffer" not in t and "schon abgerufenen Seite" not in t, p.name
    assert set(re.findall(r'subagent_type: "(tw-[a-z]+)"', alle)) == da
    # Ein Lauf legt selbst nie Agententypen an: Der Auto-Modus blockiert das und damit den ganzen Befehl (Probe 21.12.2026)
    assert ".claude/agents" not in alle


def test_sperrliste_der_quellen_ist_in_beiden_sprachen_gleich():
    ts = (REPO / "supabase/functions/zeitung/quellen.ts").read_text(encoding="utf-8")
    assert set(re.findall(r'"([^"]+)"', re.search(r"GESPERRT = \[(.*?)\];", ts, re.S).group(1))) == set(GESPERRT)


def reihe(s, schluss, waehrung="CHF"):
    r = leer(s)
    r["waehrung"] = waehrung
    for i, c in enumerate(schluss):
        for k, v in (("d", f"2026-11-{i + 1:02d}"), ("o", c), ("h", c), ("l", c), ("c", float(c)), ("v", 1), ("div", 0.0)):
            r[k].append(v)
    return r


CALL = {"id": "C-0001", "symbol": "ABBN.SW", "art": "kauf", "waehrung": "CHF", "veroeffentlicht_at": "2026-11-02T04:00:00+00:00",
        "ausfuehrung": {"typ": "markt"}, "ausstieg": {"stopp": 90, "kursziel": 140}, "horizont_bis": "2027-06-30", "einsatz": "normal",
        "fahrplan": [], "ereignisse": [], "benchmark_welt": WELT, "benchmark_thema": KERN, "stand": {"zustand": "laufend", "alt": True}}


def test_start_sieht_den_stopp_auch_wenn_das_werk_noch_nicht_lief():
    l = {"offene_calls": [json.loads(json.dumps(CALL))], "anlaesse": {"liste": [], "_aktualisiert_at": "2026-11-27T09:00:00"}}
    def holen(symbole):
        return {s: reihe(s, [100] * 26 + [91.5] if s == "ABBN.SW" else [100] * 27) for s in symbole}
    t = frisch.auffrischen(l, "2026-11-27", holen)
    assert t.startswith("Frisch gerechnet: 1 offene Calls")
    assert "alt" not in l["offene_calls"][0]["stand"]
    assert "stopp_nah" in [a["art"] for a in l["anlaesse"]["liste"]] and redaktion.anlaesse(l)


def test_auffrischen_haelt_den_lauf_nie_an():
    l = {"offene_calls": [json.loads(json.dumps(CALL))], "markt": {"werte": [1], "stand": "2026-11-26"}, "anlaesse": {"liste": [{"call": "C-0001", "art": "x"}]}}
    def kaputt(_):
        raise netz.Fehler("keine Antwort")
    assert "gescheitert" in frisch.auffrischen(l, "2026-11-27", kaputt)
    assert l["offene_calls"][0]["stand"]["alt"] and l["anlaesse"]["liste"] and l["markt"]["werte"] == [1]
    assert "ohne Kurse, alter Stand: C-0001" in frisch.auffrischen(l, "2026-11-27", lambda s: {})
    assert l["anlaesse"]["liste"] and l["markt"]["werte"] == [1]


E_ = {"art": "ausgabe", "titel": "Erfundener Titel", "fakten": []}


def test_nach_abbruch_nie_doppelt_veroeffentlichen(monkeypatch):
    n = []
    def post(*a, **k):
        assert k.get("versuche") == 1
        n.append(1)
        raise netz.Fehler("POST /redaktion/veroeffentlichen: keine Antwort (timeout)")
    monkeypatch.setattr(netz, "post", post)
    da = {"id": "A-2026-12-21", "art": "ausgabe", "titel": "Erfundener Titel", "veroeffentlicht_at": "2026-12-21T04:32:09+00:00"}
    monkeypatch.setattr(netz, "get", lambda *a, **k: {"letzte_ausgaben": [da]})
    assert redaktion.veroeffentlichen(E_, "2026-12-21T03:51:00+00:00")["id"] == "A-2026-12-21" and len(n) == 1
    # Gleicher Titel, aber vor diesem Lauf: nicht dieselbe Ausgabe, darum ein zweiter Versuch
    with pytest.raises(netz.Fehler):
        redaktion.veroeffentlichen(E_, "2026-12-21T05:00:00+00:00")
    assert len(n) == 3


def test_ablehnung_wird_nicht_wiederholt(monkeypatch):
    n = []
    def post(*a, **k):
        n.append(1)
        raise netz.Fehler("POST /redaktion/veroeffentlichen: 422 Pflicht zur Haltung")
    monkeypatch.setattr(netz, "post", post)
    with pytest.raises(netz.Fehler):
        redaktion.veroeffentlichen(E_, "2026-12-21T05:00:00+00:00")
    assert len(n) == 1


def test_zweites_einreichen_im_selben_lauf_und_vermerk(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(redaktion, "ORDNER", tmp_path)
    monkeypatch.setattr(netz, "post", lambda *a, **k: pytest.fail("darf nicht senden"))
    redaktion.schreib("lauf.json", {"id": 7})
    redaktion.schreib("ergebnis.json", {"id": "A-1", "lauf": 7})
    assert redaktion.befehl_einreichen(argparse.Namespace(endgueltig=True)) == 0
    assert "schon veröffentlicht: A-1" in capsys.readouterr().out
    redaktion.main(["vermerk", "Agententyp unbekannt"])
    assert redaktion.mit_vermerken("ok").endswith("Vermerk: Agententyp unbekannt")


def test_werk_rechnet_je_us_handelstag_einmal(monkeypatch):
    import datetime as dt
    from werk import lauf
    z = lambda s: dt.datetime.fromisoformat(s + "+00:00")
    assert lauf.letzter_us_schluss(z("2026-12-21T21:29")) == z("2026-12-18T21:30")
    assert lauf.letzter_us_schluss(z("2026-12-21T21:31")) == z("2026-12-21T21:30")
    assert lauf.letzter_us_schluss(z("2026-12-20T12:00")) == z("2026-12-18T21:30")   # Sonntag
    assert lauf.letzter_us_schluss(z("2026-07-15T23:00")) == z("2026-07-15T20:30")   # Sommerzeit
    assert lauf.noetig("2026-12-21T09:08:08.166+00:00", z("2026-12-21T22:00")) and lauf.noetig(None, z("2026-12-21T22:00"))
    assert not lauf.noetig("2026-12-21T21:45:00+00:00", z("2026-12-22T02:00"))
    assert not lauf.noetig("2026-12-19T00:22:39+00:00", z("2026-12-21T18:00"))       # vor dem Schluss am Montag
    monkeypatch.setattr(netz, "get", lambda *a, **k: {"abdeckung": {"_aktualisiert_at": "2999-01-01T00:00:00+00:00"}})
    monkeypatch.setattr(netz, "post", lambda *a, **k: pytest.fail("darf keinen Lauf anlegen"))
    assert lauf.main(["alles", "--wenn-noetig"]) == 0
