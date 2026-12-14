"""Treiber-Liste im Entwurf (werk.pruefen): neu, aenderung, schluss, fällige, Höchstzahl."""
from werk.pruefen import treiber_pruefen

HEUTE = "2026-12-14"
LAGE = {"treiber": [{"id": "T-0001", "titel": "Zoll", "bis": "2026-12-01"}, {"id": "T-0002", "titel": "Zulassung", "bis": "2027-05-01"}]}
LOKALE = {"F1": {}}


def neu(**anders):
    x = {"eintrag": "neu", "lokal": "T1", "titel": "Exportregeln Chips", "art": "ereignis", "aenderung": "Neu: Entscheid angekündigt [F1].",
         "beschreibung": "Das Handelsministerium entscheidet bis Ende März über neue Exportregeln für KI-Chips.",
         "bis": "2027-03-31", "wahrscheinlichkeit": 0.4, "firmen": [{"symbol": "NVDA", "rolle": "verlierer", "wirkung": "China-Umsatz fällt weg"}],
         "fakten": ["F1"]}
    x.update(anders)
    return x


def lauf(liste, lage=LAGE, art="ausgabe"):
    F, H = [], []
    treiber_pruefen({"art": art, "treiber": liste}, lage, LOKALE, {}, HEUTE, F, H)
    return F, H


def test_faelliger_treiber_muss_geschlossen_werden():
    F, _ = lauf([neu()])
    assert any("T-0001" in f and "fällig" in f for f in F)
    F, _ = lauf([neu(), {"eintrag": "schluss", "id": "T-0001", "status": "eingetreten", "aenderung": "Zoll in Kraft seit 1.12. [F1]"}])
    assert F == []
    F, _ = lauf([{"eintrag": "aenderung", "id": "T-0001", "bis": "2027-02-01", "aenderung": "Entscheid verschoben [F1]"}])
    assert F == []
    # in einer Eilmeldung ist nichts Pflicht
    assert lauf([], art="eilmeldung") == ([], [])


def test_neuer_treiber_braucht_inhalt():
    F, _ = lauf([neu(titel="", beschreibung="kurz", bis="2026-01-01", firmen=[], fakten=["F9"]), LAGE["treiber"][0] | {"eintrag": "schluss",
                 "status": "abgelaufen", "aenderung": "nicht eingetreten"}])
    for teil in ("titel, art", "künftiges Datum", "mindestens eine Firma", "F9 fehlt"):
        assert any(teil in f for f in F), teil
    F, _ = lauf([neu(bis="2028-06-30"), {"eintrag": "schluss", "id": "T-0001", "status": "abgelaufen", "aenderung": "nichts"}])
    assert any("12 Monate" in f for f in F)
    F, _ = lauf([neu(bis="2028-06-30", zwischenschritte=[{"ereignis": "Anhörung", "bis": "2027-04-30"}]),
                 {"eintrag": "schluss", "id": "T-0001", "status": "abgelaufen", "aenderung": "nichts"}])
    assert F == []


def test_unbekannte_doppelte_und_zu_viele():
    zu = {"eintrag": "schluss", "id": "T-0001", "status": "verworfen", "aenderung": "trägt nicht"}
    F, _ = lauf([zu, zu, {"eintrag": "aenderung", "id": "T-0099", "aenderung": "x"}])
    assert any("doppelt" in f for f in F) and any("T-0099" in f for f in F)
    F, _ = lauf([zu, {"eintrag": "aenderung", "id": "T-0002", "status": "eingetreten", "aenderung": "x"}])
    assert any("nur ein schluss" in f for f in F)
    viele = {"treiber": [{"id": f"T-{i:04d}", "titel": "x", "bis": "2027-06-30"} for i in range(1, 21)]}
    F, _ = lauf([neu()], lage=viele)
    assert any("Höchstens 20" in f for f in F)


def test_markt_ueber_thema_und_treiber_nur_einmal():
    from werk.lauf import datenzeilen_eindeutig
    a = {"quelle": "polymarket", "schluessel": "m1", "datum": "2026-12-14", "wert": {"ja": 0.4, "thema": "KI"}}
    b = {"quelle": "polymarket", "schluessel": "m1", "datum": "2026-12-14", "wert": {"ja": 0.41, "treiber": "T-0001"}}
    d = datenzeilen_eindeutig([a, b, {**a, "schluessel": "m2"}])
    assert len(d) == 2 and d[("polymarket", "m1", "2026-12-14")]["wert"] == {"ja": 0.4, "thema": "KI", "treiber": "T-0001"}


def test_treiberkennung_nicht_im_text():
    from werk.pruefen import pruefen
    e = {"art": "eilmeldung", "titel": "T", "abschnitte": [{"titel": "a", "text": "Der Zollentscheid [T-0001] rückt näher."}]}
    r = pruefen(e, {}, {}, [], HEUTE)
    assert any("Treiber im Text" in f for f in r["fehler"])
