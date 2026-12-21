"""Verzicht als Schatten-Signal (Chat 17.12.2026): welche Ausgaben einen Verzicht ergeben und wie er heisst."""
from werk.bewertung import verzicht_text, zeugnis
from werk.lauf import prognose_aus_verzicht


def ausgabe(**k):
    a = {"id": "A-2026-12-16", "art": "ausgabe", "veroeffentlicht_at": "2026-12-16T04:30:53+00:00", "diesmal_nichts": True,
         "probe": True, "bester_kandidat": {"symbol": "MU", "name": "Micron Technology, Inc.", "kaufen": False, "begruendung": "x"}}
    a.update(k)
    return a


def test_verzicht_aus_diesmal_nichts():
    p = prognose_aus_verzicht(ausgabe())
    assert p["id"] == "V-A-2026-12-16" and p["art"] == "verzicht" and p["symbol"] == "MU"
    assert p["horizont_bis"] == "2027-03-16"
    assert p["ausfuehrung"] == {"typ": "markt"} and p["benchmark_thema"] is None


def test_kein_verzicht_bei_kauf_eilmeldung_oder_ohne_kandidat():
    assert prognose_aus_verzicht(ausgabe(diesmal_nichts=False)) is None
    assert prognose_aus_verzicht(ausgabe(art="eilmeldung")) is None
    assert prognose_aus_verzicht(ausgabe(bester_kandidat=None)) is None
    assert prognose_aus_verzicht(ausgabe(bester_kandidat={"symbol": "MU", "name": "M", "kaufen": True})) is None
    assert prognose_aus_verzicht({k: v for k, v in ausgabe().items() if k != "bester_kandidat"}) is None   # ältere Edge Function


def test_verzicht_text_ohne_messung():
    z = zeugnis([], [], "2026-12-17")
    assert verzicht_text(z) == "Noch keine Verzichte gemessen."


def test_verzicht_text_aus_sicht_der_aktie():
    z = {"n_calls": 2, "ausgefuehrt": 2, "seit": "2026-12-09", "alle": {"mittel_relativ_welt": -0.039, "trefferquote": 0.5},
         "schwelle": {"geschlossen": 10}, "geschlossen": {"n": 0, "mittel_relativ_welt": None}}
    t = verzicht_text(z)
    assert "+3,9 %" in t and "1 von 2" in t
    # Aus zwei Verzichten nach wenigen Tagen folgt nichts über die Vorsicht der Redaktion
    assert "zu vorsichtig" not in t and "ab 10 abgelaufenen Verzichten" in t
    z["geschlossen"] = {"n": 12, "mittel_relativ_welt": -0.04}
    assert "zu vorsichtig" in verzicht_text(z)
