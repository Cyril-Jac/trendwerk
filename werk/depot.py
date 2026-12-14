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
            # als Bruch aus den Franken gerechnet: Saxo liefert mal Bruch, mal Prozent (Beispieldaten), das war der Fehler
            "gv_pct": round(_z(p.get("gv_chf")) / _z(p.get("einstand_chf")), 5) if _z(p.get("einstand_chf")) > 0 else None,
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

def buchung_chf(betrag, menge, preis, fx: float | None, kauf: bool) -> tuple[str, float]:
    """Saxo bucht einen Trade in CHF oder, wenn ein Fremdwährungskonto zahlt, in der Handelswährung; die Daten sagen
    nicht, welches (ASML und der Amundi-ETF kamen in EUR, die übrigen in CHF). Entschieden wird über die Gebühr: plausibel
    sind −1 % bis +5 % des Kurswerts. Ergibt (Buchung, Betrag in CHF zum Tageskurs)."""
    b, brutto = abs(_z(betrag)), abs(_z(menge)) * _z(preis)
    if not brutto or not fx or abs(fx - 1) < 0.03:
        return "chf", b

    def gebuehr(chf):
        return ((chf - brutto * fx) if kauf else (brutto * fx - chf)) / (brutto * fx)
    g_chf, g_lok = gebuehr(b), gebuehr(b * fx)
    ok = lambda g: -0.01 <= g <= 0.05
    if ok(g_lok) and (not ok(g_chf) or abs(g_lok) < abs(g_chf)):
        return "lokal", b * fx
    return "chf", b


def _umtausch(ts: list[dict]) -> dict:
    """Split als Verkauf und Kauf am selben Tag zum selben Betrag ohne Gebühr (Netflix 10:1): {Verkauf-ID: Kauf-Trade}."""
    paare = {}
    for v in ts:
        if not (v.get("richtung") or "").lower().startswith("v"):
            continue
        for k in ts:
            if (k.get("richtung") or "").lower().startswith("k") and str(k["datum"])[:10] == str(v["datum"])[:10] \
                    and abs(abs(_z(k.get("betrag_chf"))) - abs(_z(v.get("betrag_chf")))) < 0.01 \
                    and abs(_z(k.get("menge"))) != abs(_z(v.get("menge"))) \
                    and all(abs(abs(_z(x.get("betrag_chf"))) - abs(_z(x.get("menge"))) * _z(x.get("kurs"))) < 0.01 for x in (k, v)):
                paare[str(v.get("id"))] = k
    return paare


def lose(trades: list[dict], cfd: set[str], reihen: dict | None = None, waehrungen: dict | None = None,
         mit_cfd: bool = False) -> list[dict]:
    """Käufe und Verkäufe je Titel nach FIFO zu Losen. Ein Los: Kauf (Datum, Menge, Kosten CHF) und seine Verkäufe.
    Mit Kursreihen und Währungen: Beträge in Franken (auch wenn Saxo in Fremdwährung bucht), Wechselkurs am Kauftag und
    Gebühr je Los. Ein Split verändert Menge und Preis der offenen Lose statt sie zu verkaufen. CFD-Lose (mit_cfd) tragen
    nur die Courtage."""
    nach = {}
    for t in sorted(trades, key=lambda t: (str(t["datum"]), str(t.get("id")))):
        s = t.get("symbol") or ""
        if "/" in s or (s in cfd and not mit_cfd):
            continue
        nach.setdefault(s, []).append(t)
    alle = []
    for s, ts in nach.items():
        offen, ist_cfd, waehrung = [], s in cfd, (waehrungen or {}).get(s)
        paare = _umtausch(ts) if not ist_cfd else {}
        uebersprungen = {str(k.get("id")) for k in paare.values()}
        for t in ts:
            m = abs(_z(t.get("menge")))
            if m <= 0 or str(t.get("id")) in uebersprungen:
                continue
            datum, preis = str(t["datum"])[:10], _z(t.get("kurs"), None)
            fx = fx_am(reihen, waehrung, datum) if reihen is not None and waehrung else None
            kauf = (t.get("richtung") or "").lower().startswith("k")
            k = paare.get(str(t.get("id")))
            if k and abs(sum(x["rest"] for x in offen) - m) < 1e-6:
                f = abs(_z(k.get("menge"))) / m
                for los in offen:
                    los["menge"] *= f
                    los["rest"] *= f
                    los["preis"] = los["preis"] / f if los["preis"] else los["preis"]
                    for v in los["verkaeufe"]:
                        v["menge"] *= f
                continue
            if ist_cfd:
                buchung, chf = "chf", abs(_z(t.get("betrag_chf")))
            else:
                buchung, chf = buchung_chf(t.get("betrag_chf"), m, preis, fx, kauf)
            if kauf:
                gebuehr = (chf - m * preis * fx) if (fx and preis and not ist_cfd) else (chf if ist_cfd else None)
                los = {"symbol": s, "name": t.get("name"), "trade_id": str(t.get("id")), "datum": datum, "menge": m,
                       "rest": m, "kosten_chf": chf, "preis": preis, "fx": fx, "buchung": buchung, "gebuehr_chf": gebuehr,
                       "cfd": ist_cfd, "verkaeufe": []}
                offen.append(los)
                alle.append(los)
            else:
                erloes, rest = chf, m
                while rest > 1e-9 and offen:
                    los = offen[0]
                    teil = min(rest, los["rest"])
                    los["verkaeufe"].append({"datum": datum, "menge": teil, "erloes_chf": erloes * teil / m})
                    los["rest"] -= teil
                    rest -= teil
                    if los["rest"] <= 1e-9:
                        offen.pop(0)
    return alle


def einstandskurs(offen: list[dict], menge: float) -> float | None:
    """Durchschnittlicher Kaufkurs der offenen Lose in der Währung des Titels (FIFO, nach Splits angepasst), wie in der
    Abrechnung. Nur wenn die offenen Lose genau die gehaltene Menge ergeben und jeder Kauf einen Kurs hat."""
    rest = sum(x["rest"] for x in offen)
    if not offen or rest <= 0 or any(not x.get("preis") for x in offen) or abs(rest - abs(menge)) > 1e-6 * max(1.0, abs(menge)):
        return None
    return round(sum(x["rest"] * x["preis"] for x in offen) / rest, 4)


def zerlegung(p: dict, eigene_lose: list[dict]) -> dict:
    """Gewinn/Verlust seit Kauf in Franken, zerlegt wie in einer Depotabrechnung. Kurs: Kursveränderung zum Wechselkurs am
    Kauftag. Währung: was die Fremdwährung seither auf dem heutigen Wert ausmacht. Kosten: Courtage und Wechselgebühr beim
    Kauf. Total = heutiger Wert − bezahlte Franken. Saxos eigene G/V (gv_chf) enthält weder Währung noch Kosten.
    CFD: Saxos G/V minus Courtage; Finanzierung über Nacht steht nicht in den Saxo-Daten. Dividenden laufen übers Cash."""
    offen = [x for x in eigene_lose if x["rest"] > 1e-9]
    gv = round(_z(p.get("gv_chf")), 2)
    ek = einstandskurs(offen, _z(p.get("menge")))
    if (p.get("art") or "").upper() == "CFD":
        kosten = sum((x["kosten_chf"] or 0) * x["rest"] / x["menge"] for x in offen) if offen else None
        return {"art": "cfd", "kurs_chf": gv, "waehrung_chf": None, "kosten_chf": round(kosten, 2) if kosten is not None else None,
                "finanzierung_chf": None, "total_chf": round(gv - (kosten or 0), 2), "investiert_chf": None, "pct": None,
                "vollstaendig": bool(offen), "kauf_von": min((x["datum"] for x in offen), default=None), "einstandskurs": ek}
    q, preis_jetzt, wert = abs(_z(p.get("menge"))), _z(p.get("kurs")), _z(p.get("wert_chf"))
    ok = bool(offen) and q * preis_jetzt > 0 and abs(sum(x["rest"] for x in offen) - q) <= 1e-6 * max(1.0, q) \
        and all(x["fx"] and x["preis"] and x["gebuehr_chf"] is not None for x in offen)
    if ok:
        lokal = sum(x["rest"] * x["preis"] for x in offen)
        basis = sum(x["rest"] * x["preis"] * x["fx"] for x in offen)
        fx_jetzt, fx_kauf = wert / (q * preis_jetzt), basis / lokal
        ok = 0.7 <= fx_jetzt / fx_kauf <= 1.4          # sonst passen die Einheiten nicht (Pence gegen Pfund)
    if not ok:
        einstand = _z(p.get("einstand_chf"))
        return {"art": "kasse", "kurs_chf": gv, "waehrung_chf": None, "kosten_chf": None, "finanzierung_chf": None,
                "total_chf": gv, "investiert_chf": round(einstand, 2) if einstand > 0 else None,
                "pct": round(gv / einstand, 5) if einstand > 0 else None, "vollstaendig": False,
                "kauf_von": min((x["datum"] for x in offen), default=None) if ek else None, "einstandskurs": ek}
    kosten = sum(x["gebuehr_chf"] * x["rest"] / x["menge"] for x in offen)
    zum_kauf_fx = preis_jetzt * sum(x["rest"] * x["fx"] for x in offen)
    investiert = basis + kosten
    total = wert - investiert
    return {"art": "kasse", "kurs_chf": round(zum_kauf_fx - basis, 2), "waehrung_chf": round(wert - zum_kauf_fx, 2),
            "kosten_chf": round(kosten, 2), "finanzierung_chf": None, "total_chf": round(total, 2),
            "investiert_chf": round(investiert, 2), "pct": round(total / investiert, 5) if investiert > 0 else None,
            "vollstaendig": True, "kauf_von": min(x["datum"] for x in offen), "kauf_bis": max(x["datum"] for x in offen),
            "fx_kauf": round(fx_kauf, 5), "fx_jetzt": round(fx_jetzt, 5), "saxo_gv_chf": gv, "einstandskurs": ek}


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


def vergleich(trades, positionen_liste, cfd, calls_mit_stand, zuordnung_liste, reihen, start, heute, waehrungen=None) -> dict:
    """«Du gegen den Autor»: deine eigenen Ideen, die Calls, denen du gefolgt bist, und die, die du ignoriert hast."""
    positionen = {p["symbol"]: p for p in positionen_liste}
    zuordnung = {z["trade_id"]: z for z in zuordnung_liste}
    calls = [c for c in calls_mit_stand if str(c.get("veroeffentlicht_at") or "")[:10] >= (start or "0000")]
    eigene, gefolgt, belegte_calls = [], [], set()
    zeilen = []
    for los in lose(trades, cfd, reihen, waehrungen):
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
