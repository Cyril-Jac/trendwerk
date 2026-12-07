"""Depot-Sicht ohne KI: Aufteilung und Gewichte wie bei einem Portfoliomanager, Schattendepots als Vergleich
und «du gegen den Autor». Dieses Modul sieht Cyrils Daten; seine Ergebnisse gehen nur in zt_stand (RLS: nur Cyril).
Im Protokoll eines Laufs stehen nur Zahlen ohne Bezug (Anzahl Positionen), nie Titel oder Beträge."""
from __future__ import annotations

import datetime as dt
import statistics

from . import boersen
from .bewertung import fx_am
from .kurse import KERN, WELT, index_am

REGION_NACH_ENDUNG = {"": "Nordamerika", ".TO": "Nordamerika", ".HK": "Asien-Pazifik", ".T": "Asien-Pazifik", ".SI": "Asien-Pazifik",
                      ".AX": "Asien-Pazifik"}


def _z(x, d=0.0):
    try:
        return float(x) if x is not None else d
    except (TypeError, ValueError):
        return d


def region_vorschlag(yahoo: str | None) -> str | None:
    e = boersen.endung(yahoo or "")
    if e is None:
        return None
    return REGION_NACH_ENDUNG.get(e, "Europa")


def instrument_karte(instrumente: list[dict]) -> dict:
    """zt_instrumente → {saxo: zeile} und {yahoo: zeile}."""
    k = {}
    for z in instrumente:
        if z.get("saxo"):
            k[z["saxo"]] = z
        k[z["symbol"]] = z
    return k


def aufteilung(positionen: list[dict], cash_chf: float, hebel: dict, instrumente: list[dict]) -> dict:
    """Gewichte nach wirtschaftlichem Engagement (CFD: Engagement statt Margin, gehebelte ETFs × Hebel) am Depotwert."""
    karte = instrument_karte(instrumente)
    depotwert = sum(_z(p.get("wert_chf")) for p in positionen) + cash_chf
    zeilen = []
    for p in positionen:
        saxo = p["symbol"]
        inst = karte.get(saxo) or karte.get(boersen.yahoo_aus_saxo(saxo) or "") or {}
        h = _z(hebel.get(saxo), 0) or _z(inst.get("hebel"), 1) or 1.0
        eng = _z(p.get("engagement_chf")) or _z(p.get("wert_chf"))
        if (p.get("art") or "").upper() != "CFD":
            eng = _z(p.get("wert_chf"))
        eng *= h
        yahoo = inst.get("symbol") or boersen.yahoo_aus_saxo(saxo)
        zeilen.append({
            "saxo": saxo, "yahoo": yahoo, "name": p.get("name"), "art": _art(p.get("art")), "topf": p.get("topf") or "–",
            "waehrung": p.get("waehrung"), "menge": _z(p.get("menge")), "kurs": _z(p.get("kurs")),
            "wert_chf": round(_z(p.get("wert_chf")), 2), "engagement_chf": round(eng, 2), "hebel": h,
            "gewicht": round(eng / depotwert, 5) if depotwert else None,
            "einstand_chf": round(_z(p.get("einstand_chf")), 2), "gv_chf": round(_z(p.get("gv_chf")), 2),
            "gv_pct": _z(p.get("gv_pct"), None) if p.get("gv_pct") is not None else None,
            "thema": inst.get("thema") or "ohne Zuordnung", "region": inst.get("region") or region_vorschlag(yahoo) or "ohne Zuordnung",
            "benchmark": inst.get("benchmark")})
    zeilen.sort(key=lambda z: -abs(z["engagement_chf"]))

    def nach(feld):
        summe = {}
        for z in zeilen:
            summe[z[feld] or "–"] = summe.get(z[feld] or "–", 0.0) + z["engagement_chf"]
        aus = [{"name": k, "chf": round(v, 2), "gewicht": round(v / depotwert, 5) if depotwert else None} for k, v in summe.items()]
        return sorted(aus, key=lambda x: -x["chf"])

    waehrung = nach("waehrung")
    eng_summe = sum(z["engagement_chf"] for z in zeilen)
    return {"depotwert_chf": round(depotwert, 2), "cash_chf": round(cash_chf, 2),
            "cash_quote": round(cash_chf / depotwert, 5) if depotwert else None,
            "engagement_chf": round(eng_summe, 2), "hebel": round(eng_summe / depotwert, 4) if depotwert else None,
            "positionen": zeilen, "anzahl": len(zeilen),
            "top5_gewicht": round(sum(z["gewicht"] or 0 for z in zeilen[:5]), 5),
            "nach": {"thema": nach("thema"), "region": nach("region"), "waehrung": waehrung, "art": nach("art"), "topf": nach("topf")}}


def _art(a):
    a = (a or "").lower()
    return {"stock": "Aktie", "etf": "ETF", "etc": "ETP", "etn": "ETP", "cfd": "CFD"}.get(a, a.capitalize() or "–")


def schattendepot(verlauf: list[dict], reihen: dict, symbol: str, waehrung: str = "EUR") -> list[dict]:
    """Was wäre, wenn das Depot am ersten Tag ganz im Vergleichs-ETF gelegen hätte und dieselben Ein- und Auszahlungen
    erfahren hätte? Ein-/Auszahlungen: Veränderung der Spalte einzahlungen_chf (kumuliert; leer = keine)."""
    r = reihen.get(symbol)
    if not r or not r["d"] or not verlauf:
        return []
    v = sorted(verlauf, key=lambda x: str(x["datum"]))
    aus, wert, vorher_kurs, vorher_ein = [], None, None, None
    for z in v:
        d = str(z["datum"])[:10]
        i = index_am(r, d)
        if i < 0:
            continue
        kurs = r["c"][i] * (fx_am(reihen, waehrung, d) or 0)
        ein = _z(z.get("einzahlungen_chf"), None) if z.get("einzahlungen_chf") is not None else None
        fluss = (ein - vorher_ein) if (ein is not None and vorher_ein is not None) else 0.0
        if wert is None:
            wert = _z(z.get("wert_chf"))
        else:
            wert = wert * (kurs / vorher_kurs) + fluss
        aus.append({"datum": d, "wert": round(wert, 2)})
        vorher_kurs, vorher_ein = kurs, (ein if ein is not None else vorher_ein)
    return aus


def zeitgewichtet(verlauf: list[dict]) -> list[dict]:
    """Zeitgewichtete Rendite des Depots (Index 100 am ersten Tag), bereinigt um Ein- und Auszahlungen."""
    v = sorted(verlauf, key=lambda x: str(x["datum"]))
    aus, idx, vorher, vorher_ein = [], 100.0, None, None
    for z in v:
        w = _z(z.get("wert_chf"))
        ein = _z(z.get("einzahlungen_chf"), None) if z.get("einzahlungen_chf") is not None else None
        fluss = (ein - vorher_ein) if (ein is not None and vorher_ein is not None) else 0.0
        if vorher:
            idx *= (w - fluss) / vorher
        aus.append({"datum": str(z["datum"])[:10], "index": round(idx, 4), "wert": round(w, 2)})
        vorher, vorher_ein = w, (ein if ein is not None else vorher_ein)
    return aus


def verlauf_vergleich(verlauf: list[dict], reihen: dict) -> dict:
    depot = zeitgewichtet(verlauf)
    welt = schattendepot(verlauf, reihen, WELT, "EUR")
    kern = schattendepot(verlauf, reihen, KERN, "EUR")
    def rendite(reihe, feld):
        return round(reihe[-1][feld] / reihe[0][feld] - 1, 5) if len(reihe) >= 2 and reihe[0][feld] else None
    return {"depot": depot, "welt": welt, "kern": kern,
            "rendite": {"depot": round(depot[-1]["index"] / 100 - 1, 5) if len(depot) >= 2 else None,
                        "welt": rendite(welt, "wert") if welt else None, "kern": rendite(kern, "wert") if kern else None},
            "differenz_chf": {"welt": round(depot[-1]["wert"] - welt[-1]["wert"], 2) if depot and welt else None,
                              "kern": round(depot[-1]["wert"] - kern[-1]["wert"], 2) if depot and kern else None},
            "seit": depot[0]["datum"] if depot else None, "bis": depot[-1]["datum"] if depot else None}


# ------------------------------------------------------------------ du gegen den Autor

def lose(trades: list[dict], cfd: set[str]) -> list[dict]:
    """Käufe und Verkäufe je Titel nach FIFO zu Losen. Ein Los: Kauf (Datum, Menge, Kosten CHF) und seine Verkäufe."""
    nach = {}
    for t in sorted(trades, key=lambda t: (str(t["datum"]), str(t.get("id")))):
        s = t.get("symbol") or ""
        if "/" in s or s in cfd:
            continue
        nach.setdefault(s, []).append(t)
    alle = []
    for s, ts in nach.items():
        offen = []
        for t in ts:
            m = abs(_z(t.get("menge")))
            if m <= 0:
                continue
            if (t.get("richtung") or "").lower().startswith("k"):
                los = {"symbol": s, "name": t.get("name"), "trade_id": str(t.get("id")), "datum": str(t["datum"])[:10], "menge": m,
                       "rest": m, "kosten_chf": abs(_z(t.get("betrag_chf"))), "verkaeufe": []}
                offen.append(los)
                alle.append(los)
            else:
                erloes, rest = abs(_z(t.get("betrag_chf"))), m
                while rest > 1e-9 and offen:
                    los = offen[0]
                    teil = min(rest, los["rest"])
                    los["verkaeufe"].append({"datum": str(t["datum"])[:10], "menge": teil, "erloes_chf": erloes * teil / m})
                    los["rest"] -= teil
                    rest -= teil
                    if los["rest"] <= 1e-9:
                        offen.pop(0)
    return alle


def los_bewerten(los: dict, positionen: dict, reihen: dict, heute: str) -> dict | None:
    """Rendite eines Loses in CHF (Verkaufserlöse + heutiger Wert des Rests) gegen ein Schattenlos im Welt-ETF,
    das zu denselben Tagen dieselben Anteile verkauft."""
    if los["kosten_chf"] <= 0:
        return None
    pos = positionen.get(los["symbol"])
    rest_wert = 0.0
    if los["rest"] > 1e-9:
        if not pos or not _z(pos.get("menge")):
            return None
        rest_wert = _z(pos.get("wert_chf")) * los["rest"] / _z(pos.get("menge"))
    erloes = sum(v["erloes_chf"] for v in los["verkaeufe"])
    rendite = (erloes + rest_wert) / los["kosten_chf"] - 1
    r = reihen.get(WELT)
    if not r or not r["d"]:
        return {"rendite": rendite, "welt": None, "relativ_welt": None}

    def welt_chf(tag):
        i = index_am(r, tag)
        return r["c"][i] * (fx_am(reihen, "EUR", tag) or 0) if i >= 0 else None
    w0 = welt_chf(los["datum"])
    if not w0:
        return {"rendite": rendite, "welt": None, "relativ_welt": None}
    schatten = 0.0
    for v in los["verkaeufe"]:
        w = welt_chf(v["datum"])
        schatten += los["kosten_chf"] * (v["menge"] / los["menge"]) * (w / w0 if w else 1)
    if los["rest"] > 1e-9:
        w = welt_chf(heute)
        schatten += los["kosten_chf"] * (los["rest"] / los["menge"]) * (w / w0 if w else 1)
    welt = schatten / los["kosten_chf"] - 1
    return {"rendite": round(rendite, 5), "welt": round(welt, 5), "relativ_welt": round(rendite - welt, 5),
            "abgeschlossen": los["rest"] <= 1e-9}


def zuordnen(los: dict, calls: list[dict], zuordnung: dict, tage: int = 14) -> tuple[str, str | None]:
    """Gefolgt oder eigene Idee? Manuelle Zuordnung gilt; sonst: Kauf-Call auf dasselbe Instrument, veröffentlicht
    höchstens «tage» Kalendertage vor dem Kauf."""
    z = zuordnung.get(los["trade_id"])
    if z and z.get("art") in ("gefolgt", "eigene_idee"):
        return z["art"], z.get("call_id")
    yahoo = boersen.yahoo_aus_saxo(los["symbol"])
    kauf = dt.date.fromisoformat(los["datum"])
    beste = None
    for c in calls:
        if c.get("art") != "kauf" or c.get("symbol") != yahoo:
            continue
        v = dt.date.fromisoformat(str(c["veroeffentlicht_at"])[:10])
        if v <= kauf <= v + dt.timedelta(days=tage):
            if beste is None or v > dt.date.fromisoformat(str(beste["veroeffentlicht_at"])[:10]):
                beste = c
    return ("gefolgt", beste["id"]) if beste else ("eigene_idee", None)


def vergleich(trades, positionen_liste, cfd, calls_mit_stand, zuordnung_liste, reihen, start, heute) -> dict:
    """«Du gegen den Autor»: deine eigenen Ideen, die Calls, denen du gefolgt bist, und die, die du ignoriert hast."""
    positionen = {p["symbol"]: p for p in positionen_liste}
    zuordnung = {z["trade_id"]: z for z in zuordnung_liste}
    calls = [c for c in calls_mit_stand if str(c.get("veroeffentlicht_at") or "")[:10] >= (start or "0000")]
    eigene, gefolgt, belegte_calls = [], [], set()
    zeilen = []
    for los in lose(trades, cfd):
        if start and los["datum"] < start:
            continue
        b = los_bewerten(los, positionen, reihen, heute)
        if not b:
            continue
        art, cid = zuordnen(los, calls, zuordnung)
        z = {"trade_id": los["trade_id"], "symbol": los["symbol"], "name": los["name"], "datum": los["datum"], "art": art,
             "call_id": cid, **b}
        zeilen.append(z)
        if art == "gefolgt":
            gefolgt.append(z)
            if cid:
                belegte_calls.add(cid)
        else:
            eigene.append(z)
    ignoriert = []
    for c in calls:
        st = c.get("stand") or {}
        if c.get("art") != "kauf" or not st.get("einstieg") or c["id"] in belegte_calls:
            continue
        ignoriert.append({"call_id": c["id"], "symbol": c["symbol"], "name": c.get("name"),
                          "relativ_welt": (st.get("ergebnis") or {}).get("relativ_welt")})
    autor_gefolgt = [((next((c for c in calls if c["id"] == z["call_id"]), {}).get("stand") or {}).get("ergebnis") or {})
                     .get("relativ_welt") for z in gefolgt]

    def zus(xs):
        xs = [x for x in xs if x is not None]
        return {"n": len(xs), "mittel_relativ_welt": round(statistics.fmean(xs), 5) if xs else None,
                "trefferquote": round(sum(1 for x in xs if x > 0) / len(xs), 4) if xs else None}
    aus = {"seit": start, "stand": heute,
           "eigene_ideen": zus([z["relativ_welt"] for z in eigene]),
           "gefolgt": {**zus([z["relativ_welt"] for z in gefolgt]), "autor_dieselben_calls": zus(autor_gefolgt)},
           "ignoriert": zus([z["relativ_welt"] for z in ignoriert]),
           "autor_alle": zus([((c.get("stand") or {}).get("ergebnis") or {}).get("relativ_welt") for c in calls
                              if (c.get("stand") or {}).get("einstieg")]),
           "lose": zeilen, "ignorierte_calls": ignoriert}
    aus["text"] = vergleich_text(aus)
    return aus


def _pct(x):
    return "–" if x is None else f"{x * 100:+.1f} %".replace(".", ",")


def vergleich_text(v: dict) -> str:
    e, g, i, a = v["eigene_ideen"], v["gefolgt"], v["ignoriert"], v["autor_alle"]
    if not (e["n"] or g["n"] or i["n"] or a["n"]):
        return "Noch nichts zu vergleichen: Der Vergleich beginnt mit deinem ersten Kauf oder dem ersten ausgeführten Call."
    return (f"Deine eigenen Ideen: {e['n']}, im Mittel {_pct(e['mittel_relativ_welt'])} gegen die Welt. "
            f"Gefolgte Calls: {g['n']} ({_pct(g['mittel_relativ_welt'])}). "
            f"Ignorierte Calls: {i['n']} ({_pct(i['mittel_relativ_welt'])}). "
            f"Alle Calls des Autors: {a['n']} ({_pct(a['mittel_relativ_welt'])}).")
