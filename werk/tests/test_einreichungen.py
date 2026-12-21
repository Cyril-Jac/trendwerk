"""Kandidaten aus Treibern und Einreichungen bei der SEC als Gegenprobe (werk.redaktion)."""
import json

from werk import netz, quellen
from werk import redaktion as R

FAKTEN = [{"lokal": f"F{i}"} for i in range(1, 11)]
LAGE = {"fakten": [{"id": "F-A-2026-12-01-1"}], "treiber": [{"id": "T-0001", "titel": "Zollentscheid", "bis": "2027-03-31"}]}


def treiber(**anders):
    x = {"lokal": "T1", "titel": "Zulassung Mittel X", "art": "ereignis",
         "beschreibung": "Die Behörde entscheidet im zweiten Quartal über die Zulassung des Mittels.",
         "bis": "2027-06-30", "firmen": [{"symbol": "XYZ", "rolle": "profiteur"}], "fakten": ["F1"]}
    x.update(anders)
    return x


def kandidat(**anders):
    k = {"symbol": "XYZ", "name": "Beispiel AG", "themen_etf": "ETF1", "treiber": "T1", "rolle": "profiteur",
         "wirkung": "Das Mittel macht nach eigener Angabe rund ein Drittel des geplanten Umsatzes aus.", "fakten": ["F1", "F2"],
         "ordnung": 1, "herkunft": "etf:XBI"}
    k.update(anders)
    return k


def grob():
    return {"kandidaten": [kandidat(), kandidat(symbol="ABC", name="Zulieferer AG", rolle="zweite_reihe", treiber="T-0001"),
                           kandidat(symbol="DEF", name="Dritte AG", fakten=["F-A-2026-12-01-1"]),
                           kandidat(symbol="GHI", name="Vierte AG"), kandidat(symbol="JKL", name="Fünfte AG")]}


def test_kandidat_braucht_ordnung_und_herkunft():
    k = {"kandidaten": [kandidat(ordnung=4, herkunft="Schlagzeile") if i == 0 else c for i, c in enumerate(grob()["kandidaten"])]}
    m = R.kandidaten_pruefen(k, FAKTEN, {"neu": [treiber()]}, LAGE)
    assert any("ordnung 1, 2 oder 3" in x for x in m) and any("herkunft" in x for x in m)
    k2 = {"kandidaten": [kandidat(herkunft="treiber") if i == 0 else c for i, c in enumerate(grob()["kandidaten"])]}
    assert R.kandidaten_pruefen(k2, FAKTEN, {"neu": [treiber()]}, LAGE) == []


def test_grobauswahl_an_treibern():
    tj = {"neu": [treiber()]}
    assert R.kandidaten_pruefen(grob(), FAKTEN, tj, LAGE) == []
    # ohne zweite Reihe, mit Kandidat ohne Treiber, Rolle, Wirkung und mit unbekanntem Beleg
    k = grob()
    for c in k["kandidaten"]:
        c["rolle"] = "profiteur"
    k["kandidaten"][0].update(treiber="Zahlen am Donnerstag", rolle="", wirkung="kurz", fakten=["F99"])
    m = R.kandidaten_pruefen(k, FAKTEN, tj, LAGE)
    assert any("zweiten Reihe" in x for x in m) and any("treiber muss" in x for x in m)
    assert any("rolle" in x for x in m) and any("wirkung" in x for x in m) and any("fakten müssen" in x for x in m)
    # neuer Treiber: zu weit weg ohne Zwischenschritte, keine Belege
    m = R.kandidaten_pruefen(grob(), FAKTEN, {"neu": [treiber(bis="2029-12-31", fakten=[])]}, LAGE)
    assert any("Zwischenschritte" in x or "zwischenschritte" in x for x in m) and any("treiber.json T1: fakten" in x for x in m)
    # Tiefe: mindestens acht Fakten
    assert any("Tiefe XYZ" in x for x in R.kandidaten_pruefen(grob(), FAKTEN, tj, LAGE, ["XYZ"]))
    k = grob()
    k["kandidaten"][0]["fakten"] = [f"F{i}" for i in range(1, 9)]
    assert R.kandidaten_pruefen(k, FAKTEN, tj, LAGE, ["XYZ"]) == []
    assert R.kandidaten_pruefen({}, FAKTEN) == ["kandidaten.json: keine Kandidaten"]


def test_einreichungen_als_text_und_ohne_kontakt(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(R, "ORDNER", tmp_path)
    antwort = {"abgerufen": "2026-12-14T05:00:00Z", "titel": {
        "AVGO": {"cik": "0001730168", "name": "Broadcom Inc.", "einreichungen": [
            {"form": "8-K", "datum": "2026-10-27", "items": [{"nr": "2.03", "was": "Direkte Finanzverpflichtung"}], "url": "https://www.sec.gov/a.htm",
             "text": "Item 2.03 … maximum exposure of approximately $43 billion"},
            {"form": "10-K", "datum": "2026-12-18", "items": [], "beschreibung": "Jahresbericht", "url": "https://www.sec.gov/b.htm"}]},
        "ROG.SW": {"hinweis": "Keine US-Kotierung"}}}
    aufrufe = []
    monkeypatch.setattr(netz, "get", lambda rolle, pfad, **p: aufrufe.append(p["symbole"]) or antwort)
    assert R.main(["einreichungen", "AVGO", "ROG.SW"]) == 0
    md = (tmp_path / "einreichungen.md").read_text(encoding="utf-8")
    assert "2026-10-27 8-K – Item 2.03 Direkte Finanzverpflichtung · https://www.sec.gov/a.htm" in md
    assert "### 8-K vom 2026-10-27" in md and "$43 billion" in md and "Gegenprobe" in md and "Keine US-Kotierung" in md
    assert "AVGO: 0 Kennzahlen, 2 Einreichungen, 1 mit Text" in capsys.readouterr().out and aufrufe == ["AVGO,ROG.SW"]
    # Kennzahlen aus den Quartals- und Jahresberichten, Text nur auf Abruf
    antwort["titel"]["AVGO"]["kennzahlen"] = [{"begriff": "LongTermDebt", "name": "Langfristige Schulden", "wert": 6.6e10, "einheit": "USD",
                                               "stichtag": "2026-08-03", "form": "10-Q", "eingereicht": "2026-09-11", "url": "https://www.sec.gov/c",
                                               "vorjahr": {"wert": 6.7e10}}]
    monkeypatch.setattr(netz, "get", lambda rolle, pfad, **p: aufrufe.append(p) or antwort)
    assert R.main(["einreichungen", "--text", "AVGO"]) == 0 and aufrufe[-1].get("text") == "1"
    md = (tmp_path / "einreichungen.md").read_text(encoding="utf-8")
    assert "| Langfristige Schulden (LongTermDebt) | 66.00 Mrd. USD | 2026-08-03 | 67.00 Mrd. |" in md
    # ohne Kontaktadresse oder ohne Antwort geht der Lauf weiter
    monkeypatch.setattr(netz, "get", lambda rolle, pfad, **p: {"titel": {}, "hinweis": "SEC-Zugang nicht eingerichtet"})
    assert R.main(["einreichungen", "NVDA"]) == 0
    assert json.loads((tmp_path / "einreichungen.json").read_text())["hinweis"] == "SEC-Zugang nicht eingerichtet"

    def fehler(*a, **k):
        raise netz.Fehler("502 SEC antwortet mit 403")
    monkeypatch.setattr(netz, "get", fehler)
    assert R.main(["einreichungen", "NVDA"]) == 0
    assert "nicht erreichbar" in (tmp_path / "einreichungen.md").read_text(encoding="utf-8")


def test_sec_kopf_nur_mit_erklaertem_absender(monkeypatch):
    monkeypatch.delenv("SEC_USER_AGENT", raising=False)
    assert quellen.sec_kopf(None) is None and quellen.sec_kopf("") is None
    assert quellen.sec_kopf("kontakt@beispiel.ch") == {"User-Agent": "Trendwerk-Zeitung kontakt@beispiel.ch"}
    monkeypatch.setenv("SEC_USER_AGENT", "Firma kontakt@firma.ch")
    assert quellen.sec_kopf(None) == {"User-Agent": "Firma kontakt@firma.ch"}
