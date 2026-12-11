"""Zweitquellen für die Gegenprüfung der Yahoo-Schlusskurse.

Ohne Konto (offizielle Tagesdateien, öffentlich abrufbar):
    SIX     Schweizer Aktien und ETF (.SW)        Tagesdatei je Segment, offizieller Schlusskurs
    Cboe    S&P 500, VIX, US-Zins 10 Jahre        Verlaufsdateien der Indizes (TNX = Rendite × 10)
    STOXX   Euro Stoxx 50                          Verlaufsdatei der letzten drei Monate
    FRED    Nasdaq-100                             Zeitreihe NASDAQ100 der Federal Reserve Bank of St. Louis
Mit Gratis-Schlüssel (GitHub-Secret; ohne Schlüssel wird gar nicht gefragt):
    Massive (MASSIVE_APIKEY)   US-Aktien und -ETF, alle Titel eines Tages in einem Aufruf
    EODHD   (EODHD_APIKEY)     Xetra, Euronext, Toronto, SMI – 20 Aufrufe pro Tag, darum höchstens EODHD_JE_LAUF je Lauf
    Stooq   (STOOQ_APIKEY)     wie bisher, falls je ein Schlüssel vorliegt

Jede Quelle wird je Lauf höchstens einmal geladen (Zwischenspeicher) und liefert eine Reihe wie werk.kurse
(nur Datum und Schluss), die gegenpruefen() mit der Yahoo-Reihe vergleicht. Fehler einer Quelle halten den Lauf nie an."""
from __future__ import annotations

import csv
import datetime as dt
import io
import json
import os

from .kurse import KOPF, _zahl, leer, stooq

SIX_LISTE = "https://www.six-group.com/sheldon/historical_prices/v1/matrix.json"
SIX_DATEI = "https://www.six-group.com/sheldon/historical_prices/v1/download/{datei}"
SIX_SEGMENTE = ("SwissBlueChipShares", "MidAndSmallCapsSwissShares", "ExchangeTradedFunds")
CBOE_URL = "https://cdn.cboe.com/api/global/us_indices/daily_prices/{n}_History.csv"
CBOE = {"^GSPC": ("SPX", 1.0), "^VIX": ("VIX", 1.0), "^TNX": ("TNX", 0.1)}
STOXX = {"^STOXX50E": "https://www.stoxx.com/document/Indices/Current/HistoricalData/h_3msx5e.txt"}
FRED_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv?id={id}&cosd={seit}"   # cosd: nur die letzten Wochen, nicht 40 Jahre
FRED = {"^NDX": "NASDAQ100"}
MASSIVE_URL = "https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/{tag}"
MASSIVE_REIHE = "https://api.massive.com/v2/aggs/ticker/{s}/range/1/day/{von}/{bis}"
MASSIVE_INDEX = {"^NDX": "I:NDX"}   # Indices Basic (gratis); FRED antwortet GitHub-Läufern nicht zuverlässig
EODHD_URL = "https://eodhd.com/api/eod/{s}"
EODHD_BOERSE = {"DE": "XETRA", "AS": "AS", "PA": "PA", "TO": "TO", "BR": "BR", "MI": "MI", "MC": "MC", "L": "LSE", "CO": "CO"}
EODHD_INDEX = {"^SSMI": "SSMI.INDX", "^GDAXI": "GDAXI.INDX"}
EODHD_JE_LAUF = 9
TAGE = 6   # so viele letzte Handelstage werden verglichen

QUELLEN = ("six", "cboe", "stoxx", "fred", "massive", "eodhd", "stooq")


def _reihe(symbol: str, punkte: dict[str, float]) -> dict:
    r = leer(symbol)
    for d in sorted(punkte):
        r["d"].append(d)
        r["c"].append(punkte[d])
        for k in ("o", "h", "l", "v"):
            r[k].append(None)
        r["div"].append(0.0)
    return r


# ------------------------------------------------------------------ Zerleger (rein, getestet)
def aus_six(text: str) -> dict[str, tuple[str, float]]:
    """SIX-Tagesdatei (Semikolon, Kopfzeile mit ValorSymbol, ClosingPrice, LastDate) → {Kürzel: (Datum, Schluss)}."""
    aus = {}
    for z in csv.DictReader(io.StringIO(text), delimiter=";"):
        s, c, d = (z.get("ValorSymbol") or "").strip(), _zahl(z.get("ClosingPrice")), (z.get("LastDate") or "").strip()
        if s and c and len(d) == 8:
            aus[s] = (f"{d[:4]}-{d[4:6]}-{d[6:]}", c)
    return aus


def six_dateien(liste: dict, tage: int = TAGE) -> list[str]:
    """Aus matrix.json die Dateinamen der letzten Handelstage (nur endgültige, keine vorläufigen)."""
    zeilen = {}
    for x in liste.get("itemList") or []:
        f = x.get("file") or {}
        if x.get("columnId") in SIX_SEGMENTE and str(x.get("rowId", "")).isdigit() and f.get("url") and not f.get("isPreliminary"):
            zeilen.setdefault(x["rowId"], []).append(f["url"].rsplit("/", 1)[-1])
    return [d for t in sorted(zeilen)[-tage:] for d in zeilen[t]]


def aus_cboe(text: str, faktor: float = 1.0) -> dict[str, float]:
    """Cboe-Verlauf: «DATE,OPEN,HIGH,LOW,CLOSE» oder «DATE,SPX» (Datum MM/TT/JJJJ) → {Datum: Schluss × Faktor}."""
    aus = {}
    for z in csv.reader(io.StringIO(text)):
        if len(z) < 2 or "/" not in z[0]:
            continue
        m, t, j = z[0].split("/")
        c = _zahl(z[-1])
        if c is not None:
            aus[f"{j}-{int(m):02d}-{int(t):02d}"] = round(c * faktor, 6)
    return aus


def aus_stoxx(text: str) -> dict[str, float]:
    """STOXX-Verlauf «Date;Symbol;Indexvalue;» (Datum TT.MM.JJJJ)."""
    aus = {}
    for z in text.splitlines():
        t = z.split(";")
        if len(t) >= 3 and t[0].count(".") == 2:
            d, m, j = t[0].split(".")
            c = _zahl(t[2])
            if c is not None:
                aus[f"{j}-{m}-{d}"] = c
    return aus


def aus_fred(text: str) -> dict[str, float]:
    """FRED fredgraph.csv: «observation_date,REIHE» oder «DATE,REIHE»; fehlende Werte als «.» oder leer."""
    aus = {}
    for z in csv.reader(io.StringIO(text)):
        if len(z) >= 2 and len(z[0]) == 10 and z[0][4] == "-":
            c = _zahl(z[1]) if z[1] not in (".", "") else None
            if c is not None:
                aus[z[0]] = c
    return aus


def aus_massive(j: dict) -> dict[str, float]:
    """Massive grouped daily: {"results": [{"T": Ticker, "c": Schluss, ...}]} → {Ticker: Schluss}."""
    return {str(x["T"]): float(x["c"]) for x in (j.get("results") or []) if x.get("T") and _zahl(x.get("c"))}


def aus_massive_reihe(j: dict) -> dict[str, float]:
    """Massive aggs range: {"results": [{"t": ms (Mitternacht New York), "c": Schluss}]} → {Datum: Schluss}."""
    aus = {}
    for x in j.get("results") or []:
        if _zahl(x.get("c")) and x.get("t"):
            aus[dt.datetime.fromtimestamp(int(x["t"]) / 1000 - 5 * 3600, dt.timezone.utc).date().isoformat()] = float(x["c"])
    return aus


def aus_eodhd(j) -> dict[str, float]:
    """EODHD /api/eod (fmt=json): [{"date", "close", "adjusted_close", ...}] → {Datum: close (roh)}."""
    return {str(x["date"])[:10]: float(x["close"]) for x in (j if isinstance(j, list) else []) if _zahl(x.get("close"))}


def eodhd_symbol(symbol: str) -> str | None:
    if symbol in EODHD_INDEX:
        return EODHD_INDEX[symbol]
    if "." in symbol and not symbol.startswith("^"):
        kopf, e = symbol.rsplit(".", 1)
        if e in EODHD_BOERSE:
            return f"{kopf}.{EODHD_BOERSE[e]}"
    return None


def us_titel(symbol: str) -> bool:
    return "." not in symbol.replace("-", "") and not symbol.startswith("^") and "=" not in symbol


# ------------------------------------------------------------------ Abruf
class Zweitquellen:
    def __init__(self, sitzung=None, umgebung: dict | None = None, heute: dt.date | None = None):
        import requests
        self.s = sitzung or requests.Session()
        env = os.environ if umgebung is None else umgebung
        self.massive_schluessel = env.get("MASSIVE_APIKEY") or None
        self.eodhd_schluessel = env.get("EODHD_APIKEY") or None
        self.stooq_schluessel = env.get("STOOQ_APIKEY") or None
        self.heute = heute or dt.date.today()
        self.cache: dict = {}
        self.eodhd_aufrufe = 0
        self.stand = {q: {"geprueft": 0, "status": "nicht_gebraucht"} for q in QUELLEN}
        for q, k in (("massive", self.massive_schluessel), ("eodhd", self.eodhd_schluessel), ("stooq", self.stooq_schluessel)):
            if not k:
                self.stand[q]["status"] = "schluessel_fehlt"

    def _get(self, url: str, **params):
        letzter = None
        for i in range(2):   # ein zweiter Versuch: ein erster Fehler ist oft nur ein Zeitüberschreiten
            try:
                r = self.s.get(url, params=params or None, headers=KOPF, timeout=60)
                r.raise_for_status()
                return r
            except Exception as e:
                letzter = e
        raise letzter

    def _einmal(self, schluessel: str, laden):
        """Quelle einmal je Lauf laden; ein Fehler wird gemerkt und nicht wiederholt."""
        if schluessel not in self.cache:
            try:
                self.cache[schluessel] = laden()
            except Exception as e:   # Netz, Format, Limit: Quelle fällt aus, der Lauf geht weiter
                self.cache[schluessel] = e
                q = schluessel.split(":")[0]
                if q in self.stand:
                    self.stand[q]["grund"] = f"{type(e).__name__}: {str(e)[:160]}"
        v = self.cache[schluessel]
        return None if isinstance(v, Exception) else v

    def _six(self) -> dict | None:
        def laden():
            dateien = six_dateien(self._get(SIX_LISTE).json())
            alle: dict[str, dict[str, float]] = {}
            for f in dateien:
                for s, (d, c) in aus_six(self._get(SIX_DATEI.format(datei=f)).text).items():
                    alle.setdefault(s, {})[d] = c
            return alle
        return self._einmal("six", laden)

    def _massive(self) -> dict | None:
        def laden():
            alle: dict[str, dict[str, float]] = {}
            tag, n = self.heute, 0
            while n < 3:   # die letzten drei Wochentage (Feiertage liefern einfach nichts)
                tag -= dt.timedelta(days=1)
                if tag.weekday() >= 5:
                    continue
                n += 1
                j = self._get(MASSIVE_URL.format(tag=tag.isoformat()), adjusted="true", apiKey=self.massive_schluessel).json()
                for t, c in aus_massive(j).items():
                    alle.setdefault(t, {})[tag.isoformat()] = c
            return alle
        return self._einmal("massive", laden)

    def reihe(self, symbol: str, wichtig: bool = False) -> tuple[dict | None, str | None]:
        """Zweitreihe für ein Yahoo-Symbol und der Name der Quelle (None, None: keine Quelle zuständig).
        wichtig: Calls, Depot und Vergleichsgrössen – nur für sie werden knappe Abrufe (EODHD, Stooq) verbraucht."""
        q, z = None, None
        try:
            if symbol.endswith(".SW"):
                q = "six"
                d = self._six()
                z = _reihe(symbol, d.get(symbol[:-3], {})) if d is not None else None
            elif symbol in CBOE:
                q, (n, f) = "cboe", CBOE[symbol]
                p = self._einmal(f"cboe:{n}", lambda: aus_cboe(self._get(CBOE_URL.format(n=n)).text, f))
                z = _reihe(symbol, p) if p is not None else None
            elif symbol in STOXX:
                q = "stoxx"
                p = self._einmal(f"stoxx:{symbol}", lambda: aus_stoxx(self._get(STOXX[symbol]).text))
                z = _reihe(symbol, p) if p is not None else None
            elif symbol in MASSIVE_INDEX and self.massive_schluessel:
                q = "massive"
                von = (self.heute - dt.timedelta(days=14)).isoformat()
                p = self._einmal(f"massive:{symbol}", lambda: aus_massive_reihe(self._get(
                    MASSIVE_REIHE.format(s=MASSIVE_INDEX[symbol], von=von, bis=self.heute.isoformat()), apiKey=self.massive_schluessel).json()))
                z = _reihe(symbol, p) if p is not None else None
            elif symbol in FRED:
                q = "fred"
                seit = (self.heute - dt.timedelta(days=45)).isoformat()
                p = self._einmal(f"fred:{symbol}", lambda: aus_fred(self._get(FRED_URL.format(id=FRED[symbol], seit=seit)).text))
                z = _reihe(symbol, p) if p is not None else None
            elif us_titel(symbol) and self.massive_schluessel:
                q = "massive"
                d = self._massive()
                z = _reihe(symbol, d.get(symbol.replace("-", "."), {})) if d is not None else None
            elif eodhd_symbol(symbol) and self.eodhd_schluessel and wichtig:
                q = "eodhd"
                if self.eodhd_aufrufe >= EODHD_JE_LAUF:   # eigene Grenze je Lauf (Gratis-Limit 20 pro Tag), kein Fehler
                    self.stand[q]["begrenzt"] = True
                    return None, q
                self.eodhd_aufrufe += 1
                seit = (self.heute - dt.timedelta(days=14)).isoformat()
                p = self._einmal(f"eodhd:{symbol}", lambda: aus_eodhd(self._get(EODHD_URL.format(s=eodhd_symbol(symbol)), api_token=self.eodhd_schluessel,
                                                                                  fmt="json", **{"from": seit}).json()))
                z = _reihe(symbol, p) if p is not None else None
            elif self.stooq_schluessel and wichtig:
                q = "stooq"
                z, grund = stooq(symbol, sitzung=self.s, schluessel=self.stooq_schluessel)
                if grund != "ok":
                    self.stand[q]["status"] = grund
                    return None, q
        except Exception:
            z = None
        if q is None:
            return None, None
        if z is None:
            self.stand[q]["status"] = "keine_antwort"
            return None, q
        if not z["d"]:
            if self.stand[q]["status"] in ("nicht_gebraucht", "schluessel_fehlt"):
                self.stand[q]["status"] = "leer"
            return None, q
        self.stand[q]["status"] = "ok"
        return z, q

    def gezaehlt(self, quelle: str):
        self.stand[quelle]["geprueft"] += 1
