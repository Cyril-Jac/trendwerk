"""Börsen: Handelszeiten, Zeitzonen, Saxo-Erreichbarkeit und die Umrechnung zwischen Saxo- und Yahoo-Symbolen.

Messbar und handelbar ist nur, was an einer dieser Börsen gelistet ist (alle über Saxo handelbar) und genug Umsatz hat.
Indizes (^…), Devisen (…=X) und Futures (…=F) dienen nur als Vergleich oder Kontext, nie als Call."""
from __future__ import annotations

import datetime as dt
from zoneinfo import ZoneInfo

# Yahoo-Endung → (Name, MIC, Zeitzone, Eröffnung lokal, Saxo-Kürzel)
BOERSEN: dict[str, tuple[str, str, str, str, str]] = {
    "": ("NYSE / Nasdaq", "XNYS", "America/New_York", "09:30", "xnas"),
    ".DE": ("Xetra", "XETR", "Europe/Berlin", "09:00", "xetr"),
    ".SW": ("SIX Swiss Exchange", "XSWX", "Europe/Zurich", "09:00", "xswx"),
    ".AS": ("Euronext Amsterdam", "XAMS", "Europe/Amsterdam", "09:00", "xams"),
    ".PA": ("Euronext Paris", "XPAR", "Europe/Paris", "09:00", "xpar"),
    ".BR": ("Euronext Brüssel", "XBRU", "Europe/Brussels", "09:00", "xbru"),
    ".LS": ("Euronext Lissabon", "XLIS", "Europe/Lisbon", "08:00", "xlis"),
    ".MI": ("Borsa Italiana", "XMIL", "Europe/Rome", "09:00", "xmil"),
    ".MC": ("Bolsa de Madrid", "XMAD", "Europe/Madrid", "09:00", "xmce"),
    ".L": ("London Stock Exchange", "XLON", "Europe/London", "08:00", "xlon"),
    ".CO": ("Nasdaq Kopenhagen", "XCSE", "Europe/Copenhagen", "09:00", "xcse"),
    ".ST": ("Nasdaq Stockholm", "XSTO", "Europe/Stockholm", "09:00", "xsto"),
    ".HE": ("Nasdaq Helsinki", "XHEL", "Europe/Helsinki", "10:00", "xhel"),
    ".OL": ("Oslo Børs", "XOSL", "Europe/Oslo", "09:00", "xosl"),
    ".VI": ("Wiener Börse", "XWBO", "Europe/Vienna", "09:00", "xwbo"),
    ".TO": ("Toronto Stock Exchange", "XTSE", "America/Toronto", "09:30", "xtse"),
    ".HK": ("Hong Kong Exchange", "XHKG", "Asia/Hong_Kong", "09:30", "xhkg"),
    ".T": ("Tokyo Stock Exchange", "XTKS", "Asia/Tokyo", "09:00", "xtks"),
    ".AX": ("ASX", "XASX", "Australia/Sydney", "10:00", "xasx"),
    ".SI": ("Singapore Exchange", "XSES", "Asia/Singapore", "09:00", "xses"),
}
# Saxo-Kürzel → Yahoo-Endung (mehrere Saxo-Kürzel für die US-Börsen)
SAXO_ZU_YAHOO = {v[4]: k for k, v in BOERSEN.items()}
SAXO_ZU_YAHOO.update({"xnys": "", "arcx": "", "bats": "", "xase": "", "xvtx": ".SW", "xmad": ".MC"})
# Bekannte Abweichungen zwischen Saxo- und Yahoo-Tickern (weitere stehen in zt_instrumente.saxo)
SAXO_AUSNAHMEN: dict[str, str] = {}   # Abweichungen stehen in zt_instrumente.saxo (nicht im öffentlichen Code)

MIN_UMSATZ_CHF = 1_000_000  # Median-Tagesumsatz über 20 Handelstage, darunter gilt ein Titel als nicht ehrlich handelbar


def endung(symbol: str) -> str | None:
    """Yahoo-Endung eines Symbols ('' für US) oder None, wenn keine handelbare Börse."""
    s = (symbol or "").strip().upper()
    if not s or s.startswith("^") or s.endswith("=X") or s.endswith("=F") or " " in s:
        return None
    if "." in s:
        e = "." + s.rsplit(".", 1)[1]
        return e if e in BOERSEN else None
    return ""


def boerse(symbol: str) -> dict | None:
    e = endung(symbol)
    if e is None:
        return None
    name, mic, tz, auf, saxo = BOERSEN[e]
    return {"name": name, "mic": mic, "tz": tz, "eroeffnung": auf, "saxo": saxo, "endung": e}


def zeitzone(symbol: str) -> str:
    """Zeitzone für Tagesdaten: Börse des Symbols, für Devisen/Indizes/Futures New York (Yahoo-Tageskerzen)."""
    b = boerse(symbol)
    if b:
        return b["tz"]
    s = (symbol or "").upper()
    if s.endswith("=X"):
        return "Europe/London"
    return "America/New_York"


def eroeffnung_utc(symbol: str, tag: str) -> dt.datetime:
    """Eröffnungszeit der Börse an einem Tag als UTC-Zeitpunkt (Sommerzeit berücksichtigt)."""
    b = boerse(symbol) or {"tz": zeitzone(symbol), "eroeffnung": "09:30"}
    h, m = (int(x) for x in b["eroeffnung"].split(":"))
    d = dt.date.fromisoformat(str(tag)[:10])
    lokal = dt.datetime(d.year, d.month, d.day, h, m, tzinfo=ZoneInfo(b["tz"]))
    return lokal.astimezone(dt.timezone.utc)


def zeitpunkt(x) -> dt.datetime:
    """ISO-Zeitstempel (mit oder ohne Z) → UTC-datetime."""
    if isinstance(x, dt.datetime):
        return x if x.tzinfo else x.replace(tzinfo=dt.timezone.utc)
    s = str(x).strip().replace("Z", "+00:00")
    if " " in s and "T" not in s:
        s = s.replace(" ", "T", 1)
    t = dt.datetime.fromisoformat(s)
    return t if t.tzinfo else t.replace(tzinfo=dt.timezone.utc)


def naechste_sitzung(symbol: str, zeit, tage: list[str]) -> str | None:
    """Erster Handelstag, dessen Eröffnung nach dem Zeitpunkt liegt. Handelstage = Tage mit Kurs im Archiv.
    None: Diese Sitzung hat noch nicht stattgefunden (oder die Kurse fehlen noch)."""
    t = zeitpunkt(zeit)
    for d in tage:
        if eroeffnung_utc(symbol, d) > t:
            return d
    return None


def yahoo_aus_saxo(saxo: str, ausnahmen: dict | None = None) -> str | None:
    """«SAP:xetr» → «SAP.DE». Derivate (mit «/») und unbekannte Börsen → None."""
    if not saxo or ":" not in saxo or "/" in saxo:
        return None
    a = {**SAXO_AUSNAHMEN, **(ausnahmen or {})}
    if saxo in a:
        return a[saxo]
    kopf, b = saxo.rsplit(":", 1)
    e = SAXO_ZU_YAHOO.get(b.lower())
    if e is None:
        return None
    kopf = kopf.strip().upper()
    if e == ".HK" and kopf.isdigit():
        kopf = kopf.lstrip("0").zfill(4)
    return kopf + e


def handelbar(symbol: str, umsatz_chf: float | None) -> tuple[bool, str]:
    """Darf das Instrument Gegenstand eines Calls sein? (ja/nein, Grund)"""
    if boerse(symbol) is None:
        return False, "keine über Saxo handelbare Börse (oder Index, Devise, Future)"
    if umsatz_chf is None:
        return False, "Umsatz unbekannt (keine Kurse mit Volumen)"
    if umsatz_chf < MIN_UMSATZ_CHF:
        return False, f"zu wenig Umsatz (Median {umsatz_chf:,.0f} CHF pro Tag, verlangt {MIN_UMSATZ_CHF:,.0f})".replace(",", "'")
    return True, "ok"
