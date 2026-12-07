"""Saxo-Kostenmodell – dasselbe für den Autor, die Anfrage-Analysen, die Vergleichs-ETFs und Cyrils Ordermaske.
Kommission mit Mindestgebühr je Handelswährung, Umsatzabgabe (Stempel) und Währungswechsel.
Die App liest dieses Modell aus zt_stand «kostenmodell», damit die Ordermaske genau gleich rechnet."""
from __future__ import annotations

MODELL = {
    "version": "saxo-ch-2026-12",
    "kommission": 0.0008,                         # Anteil am Handelsbetrag
    "min": {"CHF": 3.0, "EUR": 3.0, "USD": 1.0},  # Mindestgebühr in Handelswährung
    "min_sonst_chf": 5.0,                         # übrige Währungen, in CHF
    "stempel_inland": 0.00075,                    # Umsatzabgabe CH-Titel (in CHF gehandelt)
    "stempel_ausland": 0.0015,                    # Umsatzabgabe ausländische Titel
    "fx": 0.0025,                                 # Währungswechsel bei Nicht-CHF
    # Messgrösse für den Autor (er weiss nichts über Cyril): Einsatz in Worten → Messbetrag in CHF
    "messbetrag": {"klein": 2500.0, "normal": 5000.0, "gross": 10000.0},
    "gewicht": {"klein": 1, "normal": 2, "gross": 3},
}


def waehrung(cur: str | None) -> str:
    c = (cur or "CHF").upper()
    return "GBP" if c in ("GBP", "GBX") else c


def mindestgebuehr_chf(cur: str | None, fx_chf: float = 1.0, m: dict = MODELL) -> float:
    c = waehrung(cur)
    if c in m["min"]:
        return m["min"][c] * (1.0 if c == "CHF" else fx_chf)
    return m["min_sonst_chf"]


def handel_chf(betrag_chf: float, cur: str | None, fx_chf: float = 1.0, m: dict = MODELL) -> float:
    """Kosten eines Kaufs oder Verkaufs über betrag_chf in CHF."""
    if betrag_chf <= 0:
        return 0.0
    c = waehrung(cur)
    inland = c == "CHF"
    kommission = max(betrag_chf * m["kommission"], mindestgebuehr_chf(c, fx_chf, m))
    stempel = m["stempel_inland"] if inland else m["stempel_ausland"]
    wechsel = 0.0 if inland else m["fx"]
    return kommission + betrag_chf * (stempel + wechsel)


def netto_rendite(brutto: float, betrag_chf: float, cur: str | None, fx_kauf: float = 1.0, fx_verkauf: float = 1.0,
                  m: dict = MODELL) -> float:
    """Rendite nach Kauf- und Verkaufskosten: (Wert − Verkaufskosten) / (Betrag + Kaufkosten) − 1."""
    kauf = handel_chf(betrag_chf, cur, fx_kauf, m)
    wert = betrag_chf * (1 + brutto)
    verkauf = handel_chf(wert, cur, fx_verkauf, m)
    return (wert - verkauf) / (betrag_chf + kauf) - 1
