"""Frischer Stand beim Start eines Laufs der Redaktion.

Das Werk läuft in GitHub Actions, und GitHub startet geplante Läufe oft Stunden zu spät (Dezember 2026: bis sieben Stunden).
Damit Ausgabe und Eilmeldung nie auf dem Stand vor Börsenschluss urteilen, rechnet der Start die offenen Calls, ihre Anlässe und
die Markttabelle selbst neu: mit denselben Funktionen wie das Werk und mit Schlusskursen über die Edge Function. Geändert wird nur
die Lage dieses Laufs, nie die Datenbank; das Festhalten von Ein- und Ausstiegen bleibt Sache des Werks."""
from __future__ import annotations

import datetime as dt

from . import ausfuehrung, bewertung, lauf, netz
from .kurse import KERN, KONTEXT, WELT
from .kursbild import reihe_aus_antwort

JE_ABFRAGE = 6   # die Edge Function holt fehlende Reihen nacheinander: kleine Pakete bleiben sicher unter ihrer Frist


def reihen_holen(symbole, rolle: str = "redaktion", tage: int = 400) -> dict:
    syms = list(dict.fromkeys(s for s in symbole if s))
    aus = {}
    for i in range(0, len(syms), JE_ABFRAGE):
        for s, a in netz.get(rolle, "kurse", symbole=",".join(syms[i:i + JE_ABFRAGE]), tage=tage).items():
            r = reihe_aus_antwort(s, a)
            if r["d"]:
                aus[s] = r
    return aus


def calls_rechnen(calls: list[dict], reihen: dict, h: str) -> tuple[dict, list[dict]]:
    """{Call: Stand} und Anlässe, gerechnet wie in werk.lauf.teil_markt. Ohne Kursreihe bleibt der Call beim alten Stand."""
    stand, anl = {}, []
    for c in calls:
        p = lauf.prognose_aus_call(c)
        r = reihen.get(p["symbol"])
        if not r:
            continue
        ausf, neu = lauf.festhalten(c, ausfuehrung.ausfuehren(p, r, heute=h))
        lauf.dividenden_neu(ausf, r)
        st = bewertung.bewerten(p, ausf, reihen, h, {})
        stand[c["id"]] = st
        anl += lauf.anlaesse_fuer(c, st, r, neu, h)
    return stand, anl


def auffrischen(l: dict, h: str | None = None, holen=reihen_holen) -> str:
    """Stand der offenen Calls, Anlässe und Markttabelle in der Lage ersetzen. Rückgabe: ein Satz fürs Protokoll.
    Fehlt etwas, gilt der gespeicherte Stand, und der Satz sagt, wie alt er ist: kein Grund, den Lauf anzuhalten."""
    h = h or lauf.heute()
    gespeichert = str((l.get("anlaesse") or {}).get("_aktualisiert_at") or (l.get("markt") or {}).get("stand") or "unbekannt")[:16]
    calls = l.get("offene_calls") or []
    try:
        reihen = holen([WELT, KERN] + KONTEXT + [x for c in calls for x in (c.get("symbol"), c.get("benchmark_thema"), c.get("benchmark_welt"))])
        fehlend = [s for s in lauf.fx_symbole([r.get("waehrung") for r in reihen.values()] + [c.get("waehrung") for c in calls]) if s not in reihen]
        reihen.update(holen(fehlend) if fehlend else {})
        stand, anl = calls_rechnen(calls, reihen, h)
    except Exception as e:   # auch ein Rechenfehler darf keine Ausgabe verhindern
        return f"Achtung: Auffrischen gescheitert ({type(e).__name__}: {e}); es gilt der Werk-Stand vom {gespeichert} UTC"
    ohne = [c["id"] for c in calls if c["id"] not in stand]
    for c in calls:
        c["stand"] = stand.get(c["id"], c.get("stand"))
    alt = [a for a in (l.get("anlaesse") or {}).get("liste") or [] if a.get("call") in ohne]
    l["anlaesse"] = {"stand": h, "liste": alt + anl, "_aktualisiert_at": dt.datetime.now(dt.timezone.utc).isoformat()}
    markt = lauf.markt_bild(reihen, h)
    if len(markt["werte"]) >= max(1, len((l.get("markt") or {}).get("werte") or []) - 2) and markt["werte"][0]["symbol"] == WELT:   # nie eine volle Tabelle durch eine löchrige ersetzen
        l["markt"] = markt
    letzter = max((r["d"][-1] for r in reihen.values()), default="–")
    return (f"Frisch gerechnet: {len(stand)} offene Calls, {len(anl)} Anlässe, Markt mit Schlusskursen bis {letzter} (Werk-Stand war {gespeichert} UTC)"
            + (f"; ohne Kurse, alter Stand: {', '.join(ohne)}" if ohne else ""))
