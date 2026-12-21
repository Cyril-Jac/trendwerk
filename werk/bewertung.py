"""Bewertung von Prognosen in Franken – gegen den Welt-ETF und den Themen-ETF, mit denselben Saxo-Kosten und Wechselkursen.

Zwei Blickwinkel, beide werden gerechnet:
  * Ergebnis: Was die Umsetzung des Calls mit seinen Ausstiegsregeln gebracht hat (oder bis heute bringt), nach Kosten,
    gegen die Vergleichs-ETFs über genau dasselbe Zeitfenster (ebenfalls nach Kosten).
  * Prognosegüte: Kaufen und halten ab Einstieg über feste Horizonte (1, 3, 6, 12 Monate), vor Kosten, gegen dieselben ETFs.
Warnungen sind richtig, wenn das Instrument hinter der Welt zurückbleibt (relativ = Welt − Instrument).
Verzichte (bester Kandidat ohne Kauf, Chat 17.12.2026) werden gleich gemessen: richtig, wenn der Titel hinter der Welt bleibt;
sie zählen nie ins Zeugnis des Autors, sondern in ein eigenes (zeugnis_verzichte).
Vierfeld: Kurs (besser als die Welt?) × Begründung (ist der Fahrplan eingetreten? geurteilt vom Faktenprüfer)."""
from __future__ import annotations

import datetime as dt
import statistics

from . import kosten as K
from .kurse import devisen_symbol, eroeffnung_oder_schluss, index_ab, index_am

HORIZONTE = (("1M", 1), ("3M", 3), ("6M", 6), ("12M", 12))
FAHRPLAN_PUNKTE = {"eingetreten": 1.0, "teilweise": 0.5, "nicht_eingetreten": 0.0}


def plus_monate(tag: str, n: int) -> str:
    d = dt.date.fromisoformat(tag[:10])
    m = d.month - 1 + n
    j, m = d.year + m // 12, m % 12 + 1
    for t in (d.day, 30, 29, 28):
        try:
            return dt.date(j, m, t).isoformat()
        except ValueError:
            continue
    return dt.date(j, m, 28).isoformat()


def fx_am(reihen: dict, waehrung: str | None, tag: str) -> float | None:
    s = devisen_symbol(waehrung)
    if s is None:
        return 1.0
    r = reihen.get(s)
    if not r or not r["d"]:
        return None
    i = index_am(r, tag)
    if i < 0:
        i = 0
    return r["c"][i]


def _wert(reihe, i, art):
    return eroeffnung_oder_schluss(reihe, i) if art == "eroeffnung" else reihe["c"][i]


def fenster_rendite(reihen: dict, symbol: str, waehrung: str | None, von: str, von_art: str, bis: str, bis_art: str) -> dict | None:
    """Rendite in CHF (mit Dividenden) von «von» bis «bis». Art «eroeffnung»: erste Sitzung am/ab dem Tag zur Eröffnung,
    «schluss»: letzter Schluss am/vor dem Tag. Für Vergleichs-ETFs und Kaufen-und-halten."""
    r = reihen.get(symbol)
    if not r or not r["d"]:
        return None
    i = index_ab(r, von) if von_art == "eroeffnung" else index_am(r, von)
    j = index_ab(r, bis) if bis_art == "eroeffnung" else index_am(r, bis)
    if i < 0 or j < 0 or j < i:
        return None
    k0, k1 = _wert(r, i, von_art), _wert(r, j, bis_art)
    div = sum(x or 0.0 for x in r["div"][i + 1:j + 1])
    w = waehrung or r.get("waehrung")
    f0, f1 = fx_am(reihen, w, r["d"][i]), fx_am(reihen, w, r["d"][j])
    if not (k0 and k1 and f0 and f1):
        return None
    return {"von": r["d"][i], "bis": r["d"][j], "rendite": (k1 + div) * f1 / (k0 * f0) - 1, "fx0": f0, "fx1": f1, "waehrung": w}


def _rund(x, n=5):
    return None if x is None else round(x, n)


def bewerten(p: dict, ausf: dict, reihen: dict, heute: str, waehrungen: dict | None = None) -> dict:
    """p: Prognose (Call oder Anfrage) mit symbol, art, einsatz, benchmark_welt, benchmark_thema, waehrung, fahrplan.
    ausf: Ergebnis von ausfuehrung.ausfuehren. reihen: {symbol: Reihe} inkl. Vergleichs-ETFs und Devisen.
    waehrungen: {symbol: Währung} für Reihen ohne Währungsangabe."""
    waehrungen = waehrungen or {}
    sym, art = p["symbol"], p.get("art", "kauf")
    w_sym = p.get("waehrung") or (reihen.get(sym) or {}).get("waehrung") or waehrungen.get(sym)
    betrag = K.MODELL["messbetrag"].get(p.get("einsatz") or "normal", 5000.0)
    zeichen = -1 if art in ("warnung", "verzicht") else 1
    d = {"zustand": ausf["zustand"], "einstieg": ausf.get("einstieg"), "ausstieg": ausf.get("ausstieg"),
         "letzter": ausf.get("letzter"), "hypothese": ausf.get("hypothese"), "waehrung": w_sym, "messbetrag_chf": betrag,
         "ergebnis": None, "horizonte": [], "verpasst": None, "vierfeld": None, "hinweise": list(ausf.get("hinweise") or []),
         "stopp": ausf.get("stopp"), "ziel": ausf.get("ziel"), "horizont_bis": ausf.get("horizont_bis") or p.get("horizont_bis"),
         "ausstieg_beschlossen": ausf.get("ausstieg_beschlossen", False)}
    r = reihen.get(sym)
    e = ausf.get("einstieg")

    def vergleich(von, von_art, bis, bis_art, netto):
        aus = {}
        for name, b in (("welt", p.get("benchmark_welt")), ("thema", p.get("benchmark_thema"))):
            if not b:
                continue
            fr = fenster_rendite(reihen, b, waehrungen.get(b), von, von_art, bis, bis_art)
            if fr is None:
                aus[name] = None
                continue
            x = fr["rendite"]
            if netto:
                x = K.netto_rendite(x, betrag, fr["waehrung"], fr["fx0"], fr["fx1"])
            aus[name] = x
        return aus

    if e and r:
        ei = r["d"].index(e["datum"])
        a = ausf.get("ausstieg")
        if a:
            bis, bis_kurs, bis_art, realisiert = a["datum"], a["kurs"], ("eroeffnung" if a.get("zur_eroeffnung") else "schluss"), True
        else:
            bis, bis_kurs, bis_art, realisiert = r["d"][-1], r["c"][-1], "schluss", False
        f0, f1 = fx_am(reihen, w_sym, e["datum"]), fx_am(reihen, w_sym, bis)
        if f0 and f1:
            brutto = (bis_kurs + ausf.get("dividenden", 0.0)) * f1 / (e["kurs"] * f0) - 1
            netto = K.netto_rendite(brutto, betrag, w_sym, f0, f1)
            von_art = "eroeffnung" if e.get("art") != "grenze" else "schluss"
            v = vergleich(e["datum"], von_art, bis, bis_art, True)
            erg = {"art": "realisiert" if realisiert else "laufend", "von": e["datum"], "bis": bis,
                   "tage": (dt.date.fromisoformat(bis) - dt.date.fromisoformat(e["datum"])).days,
                   "brutto_chf": _rund(brutto), "netto_chf": _rund(netto),
                   "welt_netto_chf": _rund(v.get("welt")), "thema_netto_chf": _rund(v.get("thema"))}
            for name in ("welt", "thema"):
                if v.get(name) is not None:
                    erg[f"relativ_{name}"] = _rund(zeichen * (netto - v[name]) if art not in ("warnung", "verzicht") else (v[name] - netto))
            if art in ("warnung", "verzicht"):   # Warnung und Verzicht: brutto ohne Kosten gegen die Welt ohne Kosten (keine Position)
                vb = vergleich(e["datum"], von_art, bis, bis_art, False)
                for name in ("welt", "thema"):
                    if vb.get(name) is not None:
                        erg[f"relativ_{name}"] = _rund(vb[name] - brutto)
                erg["netto_chf"] = None
            d["ergebnis"] = erg
        else:
            d["hinweise"].append("Wechselkurs fehlt")
        # Prognosegüte über feste Horizonte (kaufen und halten ab Einstieg, vor Kosten)
        for name, m in HORIZONTE:
            bis_h = plus_monate(e["datum"], m)
            if r["d"][-1] < bis_h:
                d["horizonte"].append({"h": name, "bis": bis_h, "offen": True})
                continue
            von_art = "eroeffnung" if e.get("art") != "grenze" else "schluss"
            j = index_am(r, bis_h)
            fx0, fx1 = fx_am(reihen, w_sym, e["datum"]), fx_am(reihen, w_sym, r["d"][j])
            if not (fx0 and fx1):
                continue
            div = sum(x or 0.0 for x in r["div"][ei + 1:j + 1])
            inst = (r["c"][j] + div) * fx1 / (e["kurs"] * fx0) - 1
            v = vergleich(e["datum"], von_art, bis_h, "schluss", False)
            z = {"h": name, "bis": r["d"][j], "offen": False, "instrument": _rund(inst),
                 "welt": _rund(v.get("welt")), "thema": _rund(v.get("thema"))}
            for n2 in ("welt", "thema"):
                if v.get(n2) is not None:
                    z[f"relativ_{n2}"] = _rund((inst - v[n2]) * zeichen)
            d["horizonte"].append(z)
    elif ausf.get("hypothese") and r and ausf["zustand"] in ("nicht_ausgefuehrt", "zurueckgezogen", "order_offen"):
        h = ausf["hypothese"]
        f0, f1 = fx_am(reihen, w_sym, h["datum"]), fx_am(reihen, w_sym, r["d"][-1])
        if f0 and f1 and h.get("kurs"):
            i = r["d"].index(h["datum"])
            div = sum(x or 0.0 for x in r["div"][i + 1:])
            inst = (r["c"][-1] + div) * f1 / (h["kurs"] * f0) - 1
            v = vergleich(h["datum"], "eroeffnung", r["d"][-1], "schluss", False)
            d["verpasst"] = {"von": h["datum"], "bis": r["d"][-1], "instrument": _rund(inst), "welt": _rund(v.get("welt")),
                             "relativ_welt": _rund((inst - v["welt"]) * zeichen) if v.get("welt") is not None else None}

    d["fahrplan"] = fahrplan_stand(p, heute)
    d["vierfeld"] = vierfeld(d, p, heute)
    return d


def fahrplan_stand(p: dict, heute: str) -> list[dict]:
    """Fahrplan mit dem jeweils letzten Urteil des Faktenprüfers (Ereignisse art=fahrplan, daten.punkt = Index)."""
    urteile = {}
    for u in sorted(p.get("fahrplan_urteile") or [], key=lambda x: str(x.get("zeit") or "")):
        urteile[int(u.get("punkt", -1))] = u
    aus = []
    for i, f in enumerate(p.get("fahrplan") or []):
        u = urteile.get(i) or {}
        aus.append({"punkt": i, "ereignis": f.get("ereignis"), "erwartet_bis": f.get("erwartet_bis"),
                    "urteil": u.get("urteil") or ("faellig" if (f.get("erwartet_bis") or "9999") < heute else "offen"),
                    "begruendung": u.get("begruendung"), "ausgabe": u.get("ausgabe")})
    return aus


def vierfeld(d: dict, p: dict, heute: str) -> dict | None:
    """Nur für abgeschlossene Prognosen: Kurs richtig/falsch × Begründung richtig/falsch."""
    erg = d.get("ergebnis")
    if not erg or erg["art"] != "realisiert" or erg.get("relativ_welt") is None:
        return None
    kurs = "richtig" if erg["relativ_welt"] > 0 else "falsch"
    punkte = [FAHRPLAN_PUNKTE[f["urteil"]] for f in d.get("fahrplan") or [] if f["urteil"] in FAHRPLAN_PUNKTE]
    begr = None if not punkte else ("richtig" if sum(punkte) / len(punkte) >= 0.5 else "falsch")
    feld = None
    if begr:
        feld = {("richtig", "richtig"): "treffer", ("richtig", "falsch"): "glueck",
                ("falsch", "richtig"): "pech", ("falsch", "falsch"): "fehler"}[(kurs, begr)]
    return {"kurs": kurs, "begruendung": begr, "feld": feld, "fahrplan_quote": round(sum(punkte) / len(punkte), 3) if punkte else None}


# ------------------------------------------------------------------ Zeugnis

def _mittel(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.fmean(xs), 5) if xs else None


def _median(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.median(xs), 5) if xs else None


def _quote(xs):
    xs = [x for x in xs if x is not None]
    return round(sum(1 for x in xs if x > 0) / len(xs), 4) if xs else None


def aktuell_relativ(d: dict):
    """Bester verfügbarer Massstab: realisiertes oder laufendes Ergebnis gegen die Welt."""
    erg = d.get("ergebnis") or {}
    return erg.get("relativ_welt")


def zeugnis(eintraege: list[dict], ausgaben: list[dict] | None = None, heute: str | None = None,
            min_geschlossen: int = 10, min_tage: int = 90) -> dict:
    """eintraege: [{"call": Prognose, "stand": bewerten(...)}]. ausgaben: für Qualitätszahlen (Halluzination, Lähmung)."""
    heute = heute or dt.date.today().isoformat()
    calls = [x for x in eintraege]
    st = [x["stand"] for x in calls]
    zustand = {}
    for s in st:
        zustand[s["zustand"]] = zustand.get(s["zustand"], 0) + 1
    ausgefuehrt = [x for x in calls if x["stand"].get("einstieg")]
    geschlossen = [x for x in ausgefuehrt if (x["stand"].get("ergebnis") or {}).get("art") == "realisiert"]
    laufend = [x for x in ausgefuehrt if (x["stand"].get("ergebnis") or {}).get("art") == "laufend"]
    gew = K.MODELL["gewicht"]

    def block(liste):
        rel = [aktuell_relativ(x["stand"]) for x in liste]
        w = [(aktuell_relativ(x["stand"]), gew.get(x["call"].get("einsatz") or "normal", 2)) for x in liste]
        w = [(r, g) for r, g in w if r is not None]
        return {"n": len(liste), "trefferquote": _quote(rel), "mittel_relativ_welt": _mittel(rel), "median_relativ_welt": _median(rel),
                "mittel_relativ_thema": _mittel([(x["stand"].get("ergebnis") or {}).get("relativ_thema") for x in liste]),
                "einsatzgewichtet_relativ_welt": round(sum(r * g for r, g in w) / sum(g for _, g in w), 5) if w else None}

    horizonte = {}
    for name, _ in HORIZONTE:
        werte = [h for x in ausgefuehrt for h in x["stand"].get("horizonte") or [] if h["h"] == name and not h.get("offen")]
        horizonte[name] = {"n": len(werte), "trefferquote": _quote([h.get("relativ_welt") for h in werte]),
                           "mittel_relativ_welt": _mittel([h.get("relativ_welt") for h in werte]),
                           "mittel_relativ_thema": _mittel([h.get("relativ_thema") for h in werte])}

    def kalibrierung(feld, werte):
        aus = {}
        for v in werte:
            liste = [x for x in ausgefuehrt if x["call"].get(feld) == v]
            aus[v] = block(liste)
        return aus

    vf = {"treffer": 0, "glueck": 0, "pech": 0, "fehler": 0, "ohne_urteil": 0}
    for x in geschlossen:
        f = (x["stand"].get("vierfeld") or {}).get("feld")
        vf[f or "ohne_urteil"] += 1
    nicht = [x for x in calls if x["stand"]["zustand"] in ("nicht_ausgefuehrt", "zurueckgezogen")]
    verpasst = [(x["stand"].get("verpasst") or {}).get("relativ_welt") for x in nicht]

    erste = min((str(x["call"].get("veroeffentlicht_at") or "")[:10] for x in calls), default=None)
    tage = (dt.date.fromisoformat(heute) - dt.date.fromisoformat(erste)).days if erste else 0
    zwischenstand = len(geschlossen) < min_geschlossen or tage < min_tage

    q = qualitaet(ausgaben or [])
    z = {"stand": heute, "n_calls": len(calls), "zustaende": zustand, "ausgefuehrt": len(ausgefuehrt),
         "geschlossen": block(geschlossen), "laufend": block(laufend), "alle": block(ausgefuehrt),
         "horizonte": horizonte, "nach_ueberzeugung": kalibrierung("ueberzeugung", ["hoch", "mittel", "niedrig"]),
         "nach_faktenlage": kalibrierung("faktenlage", ["belegt", "teilweise", "spekulation"]),
         "nach_art": kalibrierung("art", ["kauf", "warnung"]),
         "vierfeld": vf, "nicht_ausgefuehrt": {"n": len(nicht), "mittel_verpasst_relativ_welt": _mittel(verpasst)},
         "qualitaet": q, "zwischenstand": zwischenstand, "seit": erste, "tage": tage,
         "schwelle": {"geschlossen": min_geschlossen, "tage": min_tage}}
    z["text"] = zeugnis_text(z)
    return z


def qualitaet(ausgaben: list[dict]) -> dict:
    """Halluzinationsrate (gestrichene Aussagen / geprüfte) und Lähmungsrate (fehlende Haltungen / nötige) über alle Ausgaben."""
    gepr = gestr = noetig = fehlend = klar = kandidat = nichts = 0
    for a in ausgaben:
        k = a.get("kennzahlen") or {}
        gepr += int(k.get("aussagen_geprueft") or 0)
        gestr += int(k.get("aussagen_gestrichen") or 0)
        noetig += int(k.get("haltungen_noetig") or 0)
        fehlend += int(k.get("haltungen_fehlend") or 0)
        if a.get("art") == "ausgabe":
            kandidat += 1
            klar += 1 if k.get("kandidat_klar") else 0
            nichts += 1 if a.get("diesmal_nichts") else 0
    return {"ausgaben": len(ausgaben), "aussagen_geprueft": gepr, "aussagen_gestrichen": gestr,
            "halluzinationsrate": round(gestr / gepr, 4) if gepr else None,
            "haltungen_noetig": noetig, "haltungen_fehlend": fehlend,
            "laehmungsrate": round(fehlend / noetig, 4) if noetig else None,
            "kandidat_klar_quote": round(klar / kandidat, 4) if kandidat else None,
            "diesmal_nichts_quote": round(nichts / kandidat, 4) if kandidat else None}


def _pct(x):
    return "–" if x is None else f"{x * 100:+.1f} %".replace(".", ",")


def verzicht_text(z: dict) -> str:
    """Bilanz der Verzichte aus Sicht der Aktie (wie in der App): Läuft der verzichtete Titel der Welt davon, war der
    Verzicht zu vorsichtig. Intern bleibt relativ_welt = Welt − Titel (positiv = Verzicht richtig)."""
    if z["n_calls"] == 0:
        return "Noch keine Verzichte gemessen."
    a = z["alle"]
    n = z["ausgefuehrt"]
    if not n or a["mittel_relativ_welt"] is None:
        return f"{z['n_calls']} Verzichte seit {z['seit']}, gemessen wird ab der nächsten Eröffnung."
    richtig = round((a["trefferquote"] or 0) * n)
    t = (f"{n} {'Verzicht' if n == 1 else 'Verzichte'} seit {z['seit']}. Die verzichteten Titel liegen im Mittel "
         f"{_pct(-a['mittel_relativ_welt'])} gegenüber der Welt; richtig war der Verzicht in {richtig} von {n} Fällen.")
    # Ein Schluss über die Vorsicht der Redaktion braucht genug abgelaufene Verzichte; vorher wäre es Rauschen, das ihr Urteil verzerrt
    g = z["geschlossen"]
    if g["n"] < z["schwelle"]["geschlossen"]:
        t += f" Zwischenstand: Ein Schluss daraus ist erst ab {z['schwelle']['geschlossen']} abgelaufenen Verzichten möglich ({g['n']} bisher)."
    elif (g["mittel_relativ_welt"] or 0) < 0:
        t += " Bisher war die Redaktion zu vorsichtig."
    return t


def zeugnis_text(z: dict) -> str:
    if z["n_calls"] == 0:
        return "Noch keine Calls. Das Zeugnis beginnt mit dem ersten Kauf oder der ersten Warnung."
    g, a = z["geschlossen"], z["alle"]
    t = (f"{z['n_calls']} Calls seit {z['seit']}, {z['ausgefuehrt']} ausgeführt, {g['n']} abgeschlossen. "
         f"Gegen die Welt (nach Kosten): im Mittel {_pct(a['mittel_relativ_welt'])}, Trefferquote "
         f"{'–' if a['trefferquote'] is None else str(round(a['trefferquote'] * 100)) + ' %'}.")
    if z["zwischenstand"]:
        t += (f" Zwischenstand: Für ein Urteil braucht es mindestens {z['schwelle']['geschlossen']} abgeschlossene Calls "
              f"und {z['schwelle']['tage']} Tage.")
    return t
