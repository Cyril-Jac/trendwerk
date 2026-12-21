"""Kursreihen (Kursmodell seit Statut 0.10, 21.12.2026): je Markt eine Quelle, keine Gegenprüfung mehr.
    US-Aktien und -ETF   Massive (konsolidierter US-Schluss, alle Titel eines Tages in einem Aufruf) für die jüngsten Tage,
                         Yahoo für den Verlauf davor und die Dividenden (Massive gratis: 5 Aufrufe pro Minute)
    Devisen → CHF        EZB-Referenzkurse (amtlich), Yahoo nur für Tage ohne EZB-Kurs
    übrige Börsen        Yahoo
Statt einer Zweitquelle prüft plausibel() jede Reihe in sich (Sprung ohne Split, Lücke, Hoch/Tief verkehrt); auffällige
Tage dürfen nicht als Beleg dienen. Dazu das eigene Archiv (zt_kurse), das sich bei jedem Abruf füllt.

Eine Reihe ist ein dict mit aufsteigenden Handelstagen:
    {"symbol", "waehrung", "name", "art", "boerse", "d": [JJJJ-MM-TT], "o", "h", "l", "c", "v", "div": [...]}
o/h/l/c sind um Splits bereinigt (wie Yahoo sie liefert), nicht um Dividenden; Dividenden stehen je Ex-Tag in «div».
Kurse in Pence (GBp) werden in Pfund umgerechnet, damit Währung und Kurs immer zusammenpassen."""
from __future__ import annotations

import bisect
import csv
import datetime as dt
import io
import statistics
import time

KOPF = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"}
FELDER = ("o", "h", "l", "c", "v", "div")

# Vergleichsgrössen, die jede Bewertung braucht
WELT = "IUSQ.DE"          # iShares MSCI ACWI UCITS ETF (thesaurierend, Xetra, EUR) – Welt in CHF mit Dividenden
KERN = "CL2.PA"           # Amundi MSCI USA Daily 2x Leveraged UCITS ETF (Paris, EUR) – Vergleich «Kern»
KONTEXT = ["^GSPC", "^NDX", "^STOXX50E", "^SSMI", "^VIX", "^TNX", "GC=F", "CL=F", "EURCHF=X", "USDCHF=X"]


# Nach dem offiziellen Sitzungsende warten wir noch so lange, bis Schlussauktion und Nachmeldungen durch sind.
NACHLAUF_S = 30 * 60


def leer(symbol: str) -> dict:
    return {"symbol": symbol, "waehrung": None, "name": None, "kurzname": None, "art": None, "boerse": None,
            "d": [], "o": [], "h": [], "l": [], "c": [], "v": [], "div": []}


def zahl(x) -> str:
    """Kurs für Menschen und für die Redaktion: ausgeschrieben, Tausender mit Apostroph, nie wissenschaftlich
    (7'046.57 statt 7047, 14'918.22 statt 1.492e+04). Unter 10 mit vier Nachkommastellen (Devisen, Renditen)."""
    f = _zahl(x)
    if f is None:
        return "–"
    return f"{f:,.{2 if abs(f) >= 10 else 4}f}".replace(",", "'")


def laufender_tag(meta: dict, jetzt: float | None = None) -> str | None:
    """Handelstag (Börsendatum), dessen Sitzung noch läuft oder eben erst geschlossen hat – sein Tagesbalken ist ein
    Zwischenstand und kein Schlusskurs. Yahoo liefert die Sitzung in jeder Antwort mit (meta.currentTradingPeriod).
    Massgeblich ist das Datum des Sitzungsendes in Börsenzeit; so stimmt es auch für Terminkontrakte, deren Sitzung
    am Vorabend beginnt. None: keine laufende Sitzung (alle gelieferten Tage sind abgeschlossen)."""
    reg = ((meta.get("currentTradingPeriod") or {}).get("regular") or {})
    ende = _zahl(reg.get("end"))
    if not ende:
        return None
    jetzt = time.time() if jetzt is None else jetzt
    if jetzt >= ende + NACHLAUF_S:
        return None
    off = int(reg.get("gmtoffset") if reg.get("gmtoffset") is not None else (meta.get("gmtoffset") or 0))
    return dt.datetime.fromtimestamp(int(ende) + off, dt.timezone.utc).date().isoformat()


def _zahl(x):
    try:
        f = float(x)
        return f if f == f and f not in (float("inf"), float("-inf")) else None
    except (TypeError, ValueError):
        return None


def aus_yahoo(res: dict, symbol: str | None = None, jetzt: float | None = None) -> dict:
    """Antwort von Yahoo chart (chart.result[0]) → Reihe. Lokales Datum über den Börsen-Offset (gmtoffset).
    Der Tag einer noch laufenden Sitzung fehlt absichtlich: Im Archiv stehen nur Schlusskurse abgeschlossener Tage."""
    meta = res.get("meta") or {}
    sym = symbol or meta.get("symbol")
    r = leer(sym)
    off = int(meta.get("gmtoffset") or 0)
    cur = meta.get("currency")
    teiler = 100.0 if cur in ("GBp", "GBX", "ZAc", "ILA") else 1.0
    r["waehrung"] = {"GBp": "GBP", "GBX": "GBP", "ZAc": "ZAR", "ILA": "ILS"}.get(cur, cur)
    r["name"] = meta.get("longName") or meta.get("shortName") or sym
    r["kurzname"] = meta.get("shortName")
    laufend = laufender_tag(meta, jetzt)
    r["art"] = meta.get("instrumentType")
    r["boerse"] = meta.get("fullExchangeName") or meta.get("exchangeName")
    q = ((res.get("indicators") or {}).get("quote") or [{}])[0]
    divs = {}
    for ts, ev in ((res.get("events") or {}).get("dividends") or {}).items():
        t = int(ev.get("date") or ts)
        tag = dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date().isoformat()
        divs[tag] = divs.get(tag, 0.0) + (_zahl(ev.get("amount")) or 0.0) / teiler
    r["splits"] = sorted({dt.datetime.fromtimestamp(int(ev.get("date") or ts) + off, dt.timezone.utc).date().isoformat()
                          for ts, ev in ((res.get("events") or {}).get("splits") or {}).items()})
    tage = {}
    for i, t in enumerate(res.get("timestamp") or []):
        c = _zahl((q.get("close") or [None])[i] if i < len(q.get("close") or []) else None)
        if c is None or c <= 0:
            continue
        tag = dt.datetime.fromtimestamp(int(t) + off, dt.timezone.utc).date().isoformat()
        if tag == laufend:
            continue

        def wert(k):
            arr = q.get(k) or []
            return _zahl(arr[i]) if i < len(arr) else None
        o, h, l = wert("open"), wert("high"), wert("low")
        tage[tag] = {"o": (o / teiler) if o else None, "h": (h / teiler) if h else None, "l": (l / teiler) if l else None,
                     "c": c / teiler, "v": wert("volume")}
    for tag in sorted(tage):
        z = tage[tag]
        r["d"].append(tag)
        for k in ("o", "h", "l", "c", "v"):
            r[k].append(z[k])
        r["div"].append(divs.get(tag, 0.0))
    return r


def yahoo(symbol: str, tage: int = 800, versuche: int = 4, sitzung=None) -> dict | None:
    """Tageskerzen mit Dividenden von Yahoo. None, wenn Yahoo das Symbol nicht kennt oder nicht antwortet."""
    import requests
    s = sitzung or requests
    jetzt = int(time.time())
    for i in range(versuche):
        try:
            r = s.get(f"https://query{1 + i % 2}.finance.yahoo.com/v8/finance/chart/{symbol}",
                      params={"period1": jetzt - tage * 86400, "period2": jetzt + 86400, "interval": "1d",
                              "events": "div,splits", "includePrePost": "false"}, headers=KOPF, timeout=30)
            if r.status_code == 404:
                return None
            if r.status_code == 429:
                time.sleep(3 * (i + 1))
                continue
            res = (r.json().get("chart") or {}).get("result")
            if not res:
                return None
            reihe = aus_yahoo(res[0], symbol)
            return reihe if reihe["d"] else None
        except Exception:
            time.sleep(1.5 * (i + 1))
    return None


EZB_URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.{w}.EUR.SP00.A"


def aus_ezb(text: str) -> dict[str, dict[str, float]]:
    """EZB-CSV (Referenzkurse, Einheiten Fremdwährung je 1 EUR) → {Währung: {Datum: Kurs}}."""
    aus: dict[str, dict[str, float]] = {}
    try:
        for z in csv.DictReader(io.StringIO(text)):
            w, d, v = z.get("CURRENCY"), (z.get("TIME_PERIOD") or "")[:10], _zahl(z.get("OBS_VALUE"))
            if w and v and len(d) == 10:
                aus.setdefault(w, {})[d] = v
    except csv.Error:
        return {}
    return aus


def ezb_chf(eur_kurse: dict[str, dict[str, float]], waehrung: str) -> dict:
    """Kurs Waehrung→CHF aus den EUR-Referenzkursen der EZB (Kreuzkurs CHF/EUR ÷ X/EUR) als Reihe nur mit Schlusskursen."""
    w = waehrung.upper()
    chf = eur_kurse.get("CHF") or {}
    r = leer(f"{w}CHF=X")
    for d in sorted(chf):
        x = 1.0 if w == "EUR" else (eur_kurse.get(w) or {}).get(d)
        if x:
            r["d"].append(d)
            r["c"].append(chf[d] / x)
            for k in ("o", "h", "l", "v"):
                r[k].append(None)
            r["div"].append(0.0)
    return r


EZB_XML = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml"


def aus_ezb_xml(text: str) -> dict[str, dict[str, float]]:
    """EZB-Referenzkurse als XML (eurofxref, letzte 90 Tage) → {Währung: {Datum: Kurs}}."""
    try:
        from defusedxml import ElementTree as ET
        wurzel = ET.fromstring(text)
    except Exception:
        return {}
    aus: dict[str, dict[str, float]] = {}
    for tag in wurzel.iter():
        d = tag.get("time")
        if not d:
            continue
        for k in tag:
            w, v = k.get("currency"), _zahl(k.get("rate"))
            if w and v:
                aus.setdefault(w, {})[d[:10]] = v
    return aus


def ezb(waehrungen, seit: str, sitzung=None) -> tuple[dict[str, dict[str, float]], str]:
    """EZB-Referenzkurse (frei, ohne Schlüssel) für CHF und die angefragten Währungen: zuerst die Daten-API,
    sonst die XML-Datei der letzten 90 Tage. Rückgabe: (Kurse, Grund)."""
    import requests
    s = sitzung or requests
    ws = sorted({w.upper() for w in waehrungen if w and w.upper() != "EUR"} | {"CHF"})
    gruende = []
    for i in range(2):
        try:
            r = s.get(EZB_URL.format(w="+".join(ws)), params={"format": "csvdata", "startPeriod": seit},
                      headers={**KOPF, "Accept": "text/csv"}, timeout=45)
            k = aus_ezb(r.text) if r.status_code == 200 else {}
            if k.get("CHF"):
                return k, "ok"
            gruende.append(f"api {r.status_code}")
        except Exception as e:
            gruende.append(f"api {type(e).__name__}")
        time.sleep(2 * (i + 1))
    try:
        r = s.get(EZB_XML, headers=KOPF, timeout=45)
        k = aus_ezb_xml(r.text) if r.status_code == 200 else {}
        if k.get("CHF"):
            return {w: {d: v for d, v in reihe.items() if d >= seit} for w, reihe in k.items() if w in ws}, "ok"
        gruende.append(f"xml {r.status_code}")
    except Exception as e:
        gruende.append(f"xml {type(e).__name__}")
    return {}, "keine_antwort (" + ", ".join(gruende) + ")"


MASSIVE_TAG = "https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/{tag}"


def us_titel(symbol: str) -> bool:
    """US-Aktie oder -ETF in Yahoo-Schreibweise (ohne Börsenendung, kein Index, keine Devise, kein Terminkontrakt)."""
    return "." not in symbol.replace("-", "") and not symbol.startswith("^") and "=" not in symbol


def aus_massive_tag(j: dict) -> dict[str, dict]:
    """Massive grouped daily (adjusted=true, um Splits bereinigt wie Yahoo): {"results": [{"T", "o", "h", "l", "c", "v"}]}
    → {Yahoo-Symbol: {"o", "h", "l", "c", "v"}}. Massive schreibt Klassen mit Punkt (BRK.B), Yahoo mit Strich (BRK-B)."""
    aus = {}
    for x in j.get("results") or []:
        c = _zahl(x.get("c"))
        if not x.get("T") or not c or c <= 0:
            continue
        aus[str(x["T"]).replace(".", "-")] = {"o": _zahl(x.get("o")), "h": _zahl(x.get("h")), "l": _zahl(x.get("l")), "c": c,
                                              "v": _zahl(x.get("v"))}
    return aus


def massive_tag(tag: str, schluessel: str, sitzung=None) -> tuple[dict[str, dict] | None, str]:
    """Alle US-Titel eines Handelstags in einem Aufruf. Rückgabe: (Kurse je Symbol oder None, Grund)."""
    import requests
    if not schluessel:
        return None, "schluessel_fehlt"
    try:
        r = (sitzung or requests).get(MASSIVE_TAG.format(tag=tag), params={"adjusted": "true", "apiKey": schluessel}, timeout=60)
        if r.status_code == 429:
            return None, "limit"
        if r.status_code in (401, 403):
            return None, f"abgelehnt {r.status_code}"
        if r.status_code != 200:
            return None, f"http {r.status_code}"
        k = aus_massive_tag(r.json())
        return (k, "ok") if k else (None, "leer")
    except Exception as e:
        return None, f"keine_antwort ({type(e).__name__})"


def massive_einsetzen(r: dict, tage: dict[str, dict[str, dict]]) -> list[str]:
    """Setzt die Massive-Kerzen der Tage «tage» ({Datum: {Symbol: Kerze}}) in die Yahoo-Reihe r ein (Massive gilt).
    Fehlt ein Tag bei Yahoo, kommt er dazu. Rückgabe: die Tage, die jetzt von Massive stammen."""
    sym = r["symbol"]
    quelle = r.setdefault("quelle", [None] * len(r["d"]))
    while len(quelle) < len(r["d"]):
        quelle.append(None)
    ersetzt = []
    for tag in sorted(tage):
        k = (tage[tag] or {}).get(sym)
        if not k:
            continue
        i = bisect.bisect_left(r["d"], tag)
        if i < len(r["d"]) and r["d"][i] == tag:
            for f in ("o", "h", "l", "c", "v"):
                if k.get(f) is not None:
                    r[f][i] = k[f]
            quelle[i] = "massive"
        else:
            r["d"].insert(i, tag)
            for f in ("o", "h", "l", "c", "v"):
                r[f].insert(i, k.get(f))
            r["div"].insert(i, 0.0)
            quelle.insert(i, "massive")
        ersetzt.append(tag)
    return ersetzt


def ezb_einsetzen(r: dict, ezb_reihe: dict | None) -> int:
    """Devisenreihe Waehrung→CHF: wo die EZB einen Referenzkurs hat, gilt er (Eröffnung, Hoch und Tief = Referenzkurs);
    Tage ohne EZB-Kurs (Feiertage im Euroraum) bleiben von Yahoo. Rückgabe: Zahl der EZB-Tage."""
    if not ezb_reihe or not ezb_reihe.get("d"):
        return 0
    karte = dict(zip(ezb_reihe["d"], ezb_reihe["c"]))
    quelle = r.setdefault("quelle", [None] * len(r["d"]))
    n = 0
    for i, d in enumerate(r["d"]):
        x = karte.get(d)
        if x:
            r["o"][i] = r["h"][i] = r["l"][i] = r["c"][i] = x
            quelle[i] = "ezb"
            n += 1
    return n


SPRUNG = 0.20          # Tagesbewegung über 20 % ohne Split ist auffällig (Kerze kann stimmen, wird aber nicht zitiert)
LUECKE_TAGE = 10       # mehr als 10 Kalendertage ohne Kurs (Feiertage über Weihnachten reichen nicht so weit)


def plausibel(r: dict) -> dict[str, str]:
    """Prüft eine Reihe in sich, ohne Zweitquelle. Rückgabe {Datum: Grund} nur für auffällige Tage:
    «sprung»  Schluss mehr als 20 % über oder unter dem Vortag, ohne Split an diesem Tag,
    «kerze»   Hoch unter Tief oder Schluss ausserhalb von Hoch und Tief (mehr als 0.5 %),
    «luecke»  mehr als zehn Kalendertage seit dem letzten Kurs (der erste Tag danach)."""
    aus: dict[str, str] = {}
    splits = set(r.get("splits") or [])
    d, c = r.get("d") or [], r.get("c") or []
    for i in range(len(d)):
        h, l = (r.get("h") or [None] * len(d))[i], (r.get("l") or [None] * len(d))[i]
        if h is not None and l is not None and (h < l * 0.995 or c[i] > h * 1.005 or c[i] < l * 0.995):
            aus[d[i]] = "kerze"
        if i == 0:
            continue
        luecke = (dt.date.fromisoformat(d[i]) - dt.date.fromisoformat(d[i - 1])).days
        if luecke > LUECKE_TAGE:
            aus[d[i]] = "luecke"
        if c[i - 1] and abs(c[i] / c[i - 1] - 1) > SPRUNG and d[i] not in splits:
            aus[d[i]] = "sprung"
    return aus


def zeilen(reihe: dict, pruefung: dict[str, str] | None = None, quelle: str = "yahoo") -> list[dict]:
    """Reihe → Zeilen für zt_kurse. Quelle je Tag (Massive, EZB oder Yahoo), «pruefung» nur bei auffälligen Tagen.
    geholt_at wird bei jedem Überschreiben nachgeführt (sonst bliebe die erste Abfrage stehen)."""
    pruefung = pruefung or {}
    q = reihe.get("quelle") or []
    jetzt = dt.datetime.now(dt.timezone.utc).isoformat()
    return [{"symbol": reihe["symbol"], "datum": d, "eroeffnung": reihe["o"][i], "hoch": reihe["h"][i], "tief": reihe["l"][i],
             "schluss": reihe["c"][i], "dividende": reihe["div"][i] or 0, "volumen": reihe["v"][i], "waehrung": reihe["waehrung"],
             "quelle": (q[i] if i < len(q) and q[i] else quelle), "pruefung": pruefung.get(d), "geholt_at": jetzt}
            for i, d in enumerate(reihe["d"])]


def aus_zeilen(symbol: str, z: list[dict]) -> dict:
    """Zeilen aus zt_kurse (beliebige Reihenfolge) → Reihe."""
    r = leer(symbol)
    for x in sorted(z, key=lambda x: str(x["datum"])):
        r["d"].append(str(x["datum"])[:10])
        r["o"].append(_zahl(x.get("eroeffnung")))
        r["h"].append(_zahl(x.get("hoch")))
        r["l"].append(_zahl(x.get("tief")))
        r["c"].append(_zahl(x.get("schluss")))
        r["v"].append(_zahl(x.get("volumen")))
        r["div"].append(_zahl(x.get("dividende")) or 0.0)
        r["waehrung"] = x.get("waehrung") or r["waehrung"]
    return r


def index_am(reihe: dict, tag: str) -> int:
    """Index des letzten Handelstags am oder vor «tag», sonst -1."""
    return bisect.bisect_right(reihe["d"], str(tag)[:10]) - 1


def index_ab(reihe: dict, tag: str) -> int:
    """Index des ersten Handelstags am oder nach «tag», sonst -1."""
    i = bisect.bisect_left(reihe["d"], str(tag)[:10])
    return i if i < len(reihe["d"]) else -1


def schluss_am(reihe: dict, tag: str):
    i = index_am(reihe, tag)
    return reihe["c"][i] if i >= 0 else None


def eroeffnung_oder_schluss(reihe: dict, i: int):
    o = reihe["o"][i]
    return o if o and o > 0 else reihe["c"][i]


def devisen_symbol(waehrung: str | None) -> str | None:
    """Yahoo-Symbol für den Kurs Waehrung→CHF (None für CHF)."""
    w = (waehrung or "CHF").upper()
    return None if w == "CHF" else f"{w}CHF=X"


def umsatz_median(reihe: dict, fx_chf: float = 1.0, tage: int = 20) -> float | None:
    """Median des Tagesumsatzes (Schluss × Volumen) der letzten Handelstage, in CHF."""
    w = [c * v for c, v in zip(reihe["c"][-tage:], reihe["v"][-tage:]) if c and v]
    return statistics.median(w) * fx_chf if len(w) >= 5 else None


def zusammenfuehren(alt: dict, neu: dict) -> dict:
    """Neue Kurse ersetzen alte am selben Tag; Tage nur im Archiv bleiben (Yahoo vergisst manchmal Tage)."""
    tage = {}
    for r in (alt, neu):
        for i, d in enumerate(r["d"]):
            tage[d] = {k: r[k][i] for k in FELDER}
    aus = leer(neu["symbol"] or alt["symbol"])
    for k in ("waehrung", "name", "kurzname", "art", "boerse"):
        aus[k] = neu.get(k) or alt.get(k)
    for d in sorted(tage):
        aus["d"].append(d)
        for k in FELDER:
            aus[k].append(tage[d][k])
    return aus
