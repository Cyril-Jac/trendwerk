"""Kandidaten aus Treibern und Einreichungen bei der SEC als Gegenprobe (werk.redaktion)."""
import json

from werk import netz, quellen
from werk import redaktion as R

FAKTEN = [{"lokal": "F1"}, {"lokal": "F2"}]


def kandidat(**anders):
    k = {"symbol": "XYZ", "name": "Beispiel AG", "themen_etf": "ETF1",
         "treiber": {"art": "ereignis", "beschreibung": "Die Behörde entscheidet im zweiten Quartal über die Zulassung des Mittels.",
                     "bis": "2027-06-30", "fakten": ["F1"]},
         "wirkung": "Das Mittel macht nach eigener Angabe rund ein Drittel des geplanten Umsatzes aus.", "eingepreist": "nicht belegt",
         "fakten": ["F1", "F2"]}
    k.update(anders)
    return k


def test_kandidat_braucht_treiber_wirkung_und_belege():
    assert R.kandidaten_pruefen({"kandidaten": [kandidat()]}, FAKTEN) == []
    alt = {"symbol": "ABC", "name": "Alt AG", "themen_etf": "ETF1", "anlass": "Zahlen am Donnerstag", "fakten": ["F1"]}
    m = R.kandidaten_pruefen({"kandidaten": [alt]}, FAKTEN)
    assert any("treiber.art" in x for x in m) and any("wirkung" in x for x in m) and any("eingepreist" in x for x in m)
    falsch = kandidat(treiber={"art": "zahlen", "beschreibung": "kurz", "bis": "", "fakten": ["F9"]})
    m = R.kandidaten_pruefen({"kandidaten": [falsch]}, FAKTEN)
    assert len([x for x in m if "treiber" in x]) == 4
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
    assert "AVGO: 2 Einreichungen, 1 mit Text" in capsys.readouterr().out and aufrufe == ["AVGO,ROG.SW"]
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
