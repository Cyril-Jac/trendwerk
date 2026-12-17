"""Ehrliche Ausführung einer Prognose (Call des Autors oder Anfrage-Analyse) – so, wie ein Mensch sie hätte umsetzen können.

Regeln (Statut, Abschnitt «Ehrliche Ausführung»):
  * Ein Call gilt ab dem Zeitstempel des Servers bei der Veröffentlichung. Massgebend ist die erste Börsensitzung,
    deren Eröffnung danach liegt (späte Veröffentlichung nach Börsenstart → nächste Eröffnung).
  * Markt: Eröffnungskurs dieser Sitzung (Lücken zählen).
  * Limit (Kauf): nur, wenn der Kurs das Limit innerhalb der Gültigkeit erreicht; Eröffnung unter dem Limit → Eröffnung.
    Sonst «nicht ausgeführt» – was ein Marktkauf gebracht hätte, wird getrennt mitgeführt.
  * Kursbedingung («ich kaufe, wenn der Kurs über/unter X»): Eröffnung jenseits von X → Eröffnung, sonst X.
  * Ereignisbedingung: erst, wenn eine spätere Ausgabe das Ereignis bestätigt; dann wie Markt ab jener Veröffentlichung.
  * Ausstieg: Stopp und Ziel gegen Tageshoch und -tief; beide am selben Tag → der schlechtere Fall (Stopp).
    Kurslücke durch den Stopp → Eröffnung. Am Tag eines Limit- oder Bedingungskaufs zählt nur der Stopp (schlechterer Fall).
    «Raus» in einer Ausgabe → Eröffnung der nächsten Sitzung nach deren Veröffentlichung.
  * Neue Stopps/Ziele aus einer Ausgabe gelten ab der nächsten Sitzung nach deren Veröffentlichung.
  * Dividenden mit Ex-Tag nach dem Einstiegstag bis und mit Ausstiegstag gehören dazu.
  * Warnungen: Bezugskurs ist die erste Eröffnung; Ende am Horizont (letzter Schluss am oder vor dem Datum) oder bei «raus».
  * Verzichte (bester Kandidat mit «nein»): wie eine Warnung, ab der ersten Eröffnung nach der Ausgabe bis zum Horizont."""
from __future__ import annotations

import datetime as dt

from . import boersen
from .kurse import eroeffnung_oder_schluss, index_am

ZUSTAENDE = ("wartet", "order_offen", "nicht_ausgefuehrt", "zurueckgezogen", "verfallen", "laufend", "faellig", "geschlossen")


def _sitzung_nach(symbol, zeit, reihe, ab_index=0):
    """Index der ersten Sitzung im Archiv, deren Eröffnung nach «zeit» liegt (ab ab_index), sonst None."""
    t = boersen.zeitpunkt(zeit)
    for i in range(ab_index, len(reihe["d"])):
        if boersen.eroeffnung_utc(symbol, reihe["d"][i]) > t:
            return i
    return None


def _haltungen(p):
    return sorted(p.get("haltungen") or [], key=lambda h: boersen.zeitpunkt(h["zeit"]))


def _datum(x):
    return str(x)[:10] if x else None


def ausfuehren(p: dict, reihe: dict, heute: str | None = None) -> dict:
    """p: {art, symbol, veroeffentlicht_at, ausfuehrung{typ, limit, richtung, kurs, gueltig_bis}, ausstieg{kursziel, stopp},
           horizont_bis, haltungen:[{zeit, haltung, aenderung{stopp, kursziel, horizont_bis}}]}
    reihe: Kursreihe des Instruments. heute: letzter bekannter Kalendertag (für Verfall), Standard = letzter Kurstag.
    Rückgabe: Zustand, Einstieg, Ausstieg, Dividenden, Hypothese (bei nicht ausgeführt) und letzter Kurs."""
    sym = p["symbol"]
    heute = heute or (reihe["d"][-1] if reihe["d"] else dt.date.today().isoformat())
    aus = {"zustand": "wartet", "einstieg": None, "ausstieg": None, "dividenden": 0.0, "hypothese": None,
           "letzter": ({"datum": reihe["d"][-1], "kurs": reihe["c"][-1]} if reihe["d"] else None), "hinweise": []}
    if not reihe["d"]:
        aus["hinweise"].append("keine Kurse im Archiv")
        return aus
    a = p.get("ausfuehrung") or {"typ": "markt"}
    typ = a.get("typ") or "markt"
    if p.get("art") in ("warnung", "verzicht"):
        typ = "markt"
    gueltig = _datum(a.get("gueltig_bis")) or _datum(p.get("horizont_bis"))
    haltungen = _haltungen(p)
    raus = next((h for h in haltungen if h.get("haltung") == "raus"), None)
    erfuellt = next((h for h in haltungen if h.get("haltung") == "bedingung_erfuellt"), None)
    faellt = next((h for h in haltungen if h.get("haltung") == "bedingung_faellt"), None)

    i0 = _sitzung_nach(sym, p["veroeffentlicht_at"], reihe)
    if i0 is None:
        return aus
    markt_i = i0
    aus["hypothese"] = {"datum": reihe["d"][i0], "kurs": eroeffnung_oder_schluss(reihe, i0)}

    # Abbruch vor dem Einstieg: «raus» oder «Bedingung fällt» vor der Ausführung
    abbruch = min((h for h in (raus, faellt) if h), key=lambda h: boersen.zeitpunkt(h["zeit"]), default=None)
    abbruch_i = _sitzung_nach(sym, abbruch["zeit"], reihe) if abbruch else None
    abbruch_zustand = None if not abbruch else ("zurueckgezogen" if abbruch.get("haltung") == "raus" else "verfallen")

    # ---------------- Einstieg
    ei, ek, eart = None, None, None
    if typ == "markt":
        ei, ek, eart = i0, eroeffnung_oder_schluss(reihe, i0), "eroeffnung"
    elif typ in ("limit", "kurs_bedingung"):
        grenze = _zahl(a.get("limit") if typ == "limit" else a.get("kurs"))
        if grenze is None:
            aus["hinweise"].append("Grenzkurs fehlt")
            return aus
        richtung = "unter" if typ == "limit" else (a.get("richtung") or "ueber")
        for i in range(i0, len(reihe["d"])):
            if gueltig and reihe["d"][i] > gueltig:
                break
            if abbruch_i is not None and i >= abbruch_i:
                break
            o, h, l = eroeffnung_oder_schluss(reihe, i), reihe["h"][i] or reihe["c"][i], reihe["l"][i] or reihe["c"][i]
            if richtung == "unter":
                if o <= grenze:
                    ei, ek, eart = i, o, "eroeffnung_jenseits_grenze"
                elif l <= grenze:
                    ei, ek, eart = i, grenze, "grenze"
            else:
                if o >= grenze:
                    ei, ek, eart = i, o, "eroeffnung_jenseits_grenze"
                elif h >= grenze:
                    ei, ek, eart = i, grenze, "grenze"
            if ei is not None:
                break
    elif typ == "ereignis_bedingung":
        if erfuellt and (not faellt or boersen.zeitpunkt(erfuellt["zeit"]) < boersen.zeitpunkt(faellt["zeit"])) \
                and (not gueltig or str(boersen.zeitpunkt(erfuellt["zeit"]).date()) <= gueltig):
            j = _sitzung_nach(sym, erfuellt["zeit"], reihe)
            if j is None:
                aus["zustand"] = "order_offen"
                aus["hypothese"] = None
                return aus
            ei, ek, eart = j, eroeffnung_oder_schluss(reihe, j), "eroeffnung"
            markt_i = j
            abbruch, abbruch_i, abbruch_zustand = None, None, None
    else:
        aus["hinweise"].append(f"unbekannte Ausführung «{typ}»")
        return aus

    if ei is None:
        if typ == "ereignis_bedingung":
            aus["hypothese"] = None
            if abbruch:
                aus["zustand"] = abbruch_zustand
            elif gueltig and heute > gueltig:
                aus["zustand"] = "verfallen"
            else:
                aus["zustand"] = "order_offen"
            return aus
        abgedeckt = bool(gueltig) and (reihe["d"][-1] >= gueltig or heute > _plus_tage(gueltig, 5))
        if abbruch:
            aus["zustand"] = abbruch_zustand
        elif abgedeckt:
            aus["zustand"] = "nicht_ausgefuehrt"
        else:
            aus["zustand"] = "order_offen"
        return aus

    if abbruch_i is not None and abbruch_i <= ei:
        aus["zustand"] = abbruch_zustand
        aus["hypothese"] = {"datum": reihe["d"][i0], "kurs": eroeffnung_oder_schluss(reihe, i0)}
        return aus

    aus["einstieg"] = {"datum": reihe["d"][ei], "kurs": round(ek, 6), "art": eart}
    aus["hypothese"] = None if typ in ("markt", "ereignis_bedingung") else \
        {"datum": reihe["d"][markt_i], "kurs": eroeffnung_oder_schluss(reihe, markt_i)}

    # ---------------- Ausstieg
    if p.get("art") in ("warnung", "verzicht"):
        return _warnung_ende(p, reihe, ei, raus, aus, sym)

    ausstieg = dict(p.get("ausstieg") or {})
    stopp, ziel = _zahl(ausstieg.get("stopp")), _zahl(ausstieg.get("kursziel"))
    horizont = _datum(p.get("horizont_bis"))
    # Änderungen: (ab Index, stopp, ziel, horizont)
    aenderungen = []
    for h in haltungen:
        if h.get("haltung") == "aendert" and h.get("aenderung"):
            j = _sitzung_nach(sym, h["zeit"], reihe)
            if j is not None:
                aenderungen.append((j, h["aenderung"]))
    raus_i = _sitzung_nach(sym, raus["zeit"], reihe) if raus else None

    div = 0.0
    for i in range(ei, len(reihe["d"])):
        for j, ae in aenderungen:
            if j == i:
                if "stopp" in ae:
                    stopp = _zahl(ae.get("stopp"))
                if "kursziel" in ae:
                    ziel = _zahl(ae.get("kursziel"))
                if ae.get("horizont_bis"):
                    horizont = _datum(ae["horizont_bis"])
        if i > ei:
            div += reihe["div"][i] or 0.0
        o = eroeffnung_oder_schluss(reihe, i)
        h, l = reihe["h"][i] or reihe["c"][i], reihe["l"][i] or reihe["c"][i]
        erster_tag = i == ei
        if raus_i is not None and i == raus_i and not erster_tag:
            return _schluss(aus, reihe, i, o, "redaktion", div)
        if not erster_tag:
            if stopp and o <= stopp:
                return _schluss(aus, reihe, i, o, "stopp_luecke", div)
            if ziel and o >= ziel:
                return _schluss(aus, reihe, i, o, "ziel_luecke", div)
        intraday_ziel_erlaubt = not erster_tag or eart != "grenze"
        if stopp and l <= stopp and (not erster_tag or ek > stopp):
            return _schluss(aus, reihe, i, stopp, "stopp" if not (ziel and h >= ziel) else "stopp_und_ziel_gleicher_tag", div)
        if ziel and h >= ziel and intraday_ziel_erlaubt and ek < ziel:
            return _schluss(aus, reihe, i, ziel, "ziel", div)
    aus["dividenden"] = round(div, 6)
    aus["zustand"] = "faellig" if horizont and heute > horizont else "laufend"
    aus["ausstieg_beschlossen"] = bool(raus) and raus_i is None
    aus["stopp"], aus["ziel"], aus["horizont_bis"] = stopp, ziel, horizont
    return aus


def _zahl(x):
    try:
        return float(x) if x not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _schluss(aus, reihe, i, kurs, grund, div):
    aus["ausstieg"] = {"datum": reihe["d"][i], "kurs": round(float(kurs), 6), "grund": grund,
                       "zur_eroeffnung": grund in ("redaktion", "stopp_luecke", "ziel_luecke")}
    aus["dividenden"] = round(div, 6)
    aus["zustand"] = "geschlossen"
    return aus


def _plus_tage(tag, n):
    return (dt.date.fromisoformat(tag) + dt.timedelta(days=n)).isoformat()


def _warnung_ende(p, reihe, ei, raus, aus, sym):
    """Warnung: Ende am Horizont (letzter Schluss am oder vor dem Datum, sobald Kurse bis dorthin da sind) oder bei «raus»."""
    horizont = _datum(p.get("horizont_bis"))
    raus_i = _sitzung_nach(sym, raus["zeit"], reihe, ei + 1) if raus else None
    h_i = max(index_am(reihe, horizont), ei) if horizont and reihe["d"][-1] >= horizont else None
    if raus_i is not None and (h_i is None or raus_i <= h_i):
        i, kurs, grund = raus_i, eroeffnung_oder_schluss(reihe, raus_i), "redaktion"
    elif h_i is not None:
        i, kurs, grund = h_i, reihe["c"][h_i], "horizont"
    else:
        aus["dividenden"] = round(sum(x or 0.0 for x in reihe["div"][ei + 1:]), 6)
        aus["zustand"] = "laufend"
        return aus
    return _schluss(aus, reihe, i, kurs, grund, sum(x or 0.0 for x in reihe["div"][ei + 1:i + 1]))
