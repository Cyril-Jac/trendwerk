# -*- coding: utf-8 -*-
"""Ein- und Ausgabe: Kurse von Yahoo (nur lesen), Depot und Einstellungen aus Supabase über die Edge Function «trendwerk».
Der Schlüssel kommt aus der Umgebungsvariable TRENDWERK_KEY und wird nie ausgegeben."""
import csv, io, json, os, time
from concurrent.futures import ThreadPoolExecutor

URL = os.environ.get("TW_URL") or "https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk"
KOPF = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"}
BOERSE = {"xetr": ".DE", "xams": ".AS", "xpar": ".PA", "xmil": ".MI", "xswx": ".SW", "xvtx": ".SW", "xlon": ".L", "xtse": ".TO", "xhkg": ".HK",
          "xnas": "", "xnys": "", "bats": "", "arcx": "", "xcse": ".CO", "xsto": ".ST", "xosl": ".OL", "xtks": ".T"}
ENDUNG_WAEHRUNG = {".DE": "EUR", ".AS": "EUR", ".PA": "EUR", ".MI": "EUR", ".SW": "CHF", ".L": "GBp", ".TO": "CAD", ".HK": "HKD", ".CO": "DKK",
                   ".ST": "SEK", ".OL": "NOK", ".T": "JPY"}


def saxo_zu_yahoo(saxo):
    """«ICHN:xswx» -> «ICHN.SW», «03069:xhkg» -> «3069.HK». None, wenn die Börse unbekannt ist."""
    if not saxo or ":" not in saxo:
        return None
    kuerzel, boerse = saxo.split(":", 1)
    if boerse.lower() not in BOERSE or "/" in kuerzel:
        return None
    end = BOERSE[boerse.lower()]
    if end == ".HK":
        kuerzel = kuerzel.lstrip("0").zfill(4)
    return kuerzel + end


def waehrung_von(sym, gemeldet=None):
    if gemeldet:
        return gemeldet
    for end, w in ENDUNG_WAEHRUNG.items():
        if sym.endswith(end):
            return w
    return "USD"


def yahoo(sym, versuche=4):
    """Ganze Tageshistorie eines Symbols: {'cur', 't', 'c'} oder None."""
    import requests
    for i in range(versuche):
        try:
            r = requests.get(f"https://query{1 + i % 2}.finance.yahoo.com/v8/finance/chart/{sym}",
                             params={"period1": -1500000000, "period2": int(time.time()) + 86400, "interval": "1d"}, headers=KOPF, timeout=40)
            if r.status_code == 404:
                return None
            res = r.json()["chart"]["result"][0]
            c = res["indicators"]["quote"][0]["close"]
            paare = [(t, x) for t, x in zip(res["timestamp"], c) if x is not None]
            return {"cur": res["meta"].get("currency"), "t": [p[0] for p in paare], "c": [p[1] for p in paare]}
        except Exception:
            time.sleep(2.0 * (i + 1))
    return None


def kurse_holen(symbole, holer=yahoo, gleichzeitig=4):
    symbole = sorted(set(s for s in symbole if s))
    with ThreadPoolExecutor(gleichzeitig) as pool:
        antworten = list(pool.map(holer, symbole))
    return {s: a for s, a in zip(symbole, antworten) if a and len(a.get("c") or []) > 5}


def anfrage(methode, pfad, schluessel, daten=None, zeit=90):
    import requests
    kopf = {"x-cockpit-key": schluessel, "Authorization": "Bearer " + schluessel, "Content-Type": "application/json"}
    r = requests.request(methode, URL + pfad, headers=kopf, timeout=zeit,
                         data=json.dumps(daten, ensure_ascii=False, allow_nan=False).encode("utf-8") if daten is not None else None)
    try:
        j = r.json()
    except Exception:
        j = {"fehler": "keine JSON-Antwort"}
    if r.status_code >= 300:
        raise RuntimeError(f"HTTP {r.status_code}: {str(j.get('fehler'))[:120]}")
    return j


def datei(name, schluessel, pflicht=False):
    try:
        inhalt = anfrage("GET", "/datei?name=" + name, schluessel)["inhalt"]
        return json.loads(inhalt) if isinstance(inhalt, str) and name.endswith(".json") else inhalt
    except Exception:
        if pflicht:
            raise
        return None


def eingabe_aus_supabase(schluessel):
    """Alles Persönliche zur Laufzeit: Depot, Signale, Termine, Einstellungen."""
    ein = {"depot": datei("depot.json", schluessel, pflicht=True), "signale_csv": datei("signal_verlauf.csv", schluessel) or "",
           "zahlen_termine": datei("zahlen_termine.json", schluessel) or {}, "makro_termine": datei("makro_termine.json", schluessel) or {}, "werte": {}}
    try:
        for d in anfrage("GET", "/doks?sammlung=ich", schluessel).get("doks", []):
            if d.get("id") == "einstellungen":
                ein["werte"] = (d.get("daten") or {}).get("werte") or {}
    except Exception:
        pass
    return ein


def schreiben(ergebnis, lauf_zeile, schluessel):
    roh = json.dumps(ergebnis, ensure_ascii=False, allow_nan=False)
    anfrage("POST", "/schreiben", schluessel, {"dateien": [{"name": "risiko.json", "inhalt": ergebnis, "groesse": len(roh.encode("utf-8")),
                                                            "lauf": "risiko", "stand": ergebnis.get("stand")}], "lauf": lauf_zeile})
    return len(roh)


def signale(text):
    """Jüngste Szenarien je Symbol aus signal_verlauf.csv: sym -> {kurs, szen: [(p, kursziel)]}."""
    aus, datum = {}, {}
    zahl = lambda x: float(str(x).replace("'", "").replace(",", ".")) if x not in (None, "") else None
    for r in csv.DictReader(io.StringIO(text or ""), delimiter=";"):
        try:
            sym, d = r.get("sym"), r.get("datum") or ""
            if not sym or d < datum.get(sym, ""):
                continue
            szen = [(zahl(r.get("p_" + k)), zahl(r.get("k_" + k))) for k in ("gut", "mittel", "schlecht")]
            if zahl(r.get("kurs")) and all(p is not None and k is not None for p, k in szen):
                aus[sym], datum[sym] = {"kurs": zahl(r["kurs"]), "szen": szen, "datum": d}, d
        except (ValueError, TypeError):
            continue
    return aus


def prozent(x, ersatz):
    """«8.1 %» -> 0.081; Zahl über 1 gilt als Prozent."""
    try:
        v = float(str(x).replace("%", "").replace(",", ".").strip())
        return v / 100.0 if "%" in str(x) or v > 1 else v
    except (ValueError, TypeError):
        return ersatz
