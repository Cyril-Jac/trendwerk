"""Kleine Helfer und die Standardwerte des Moduls. Persönliche Werte (Kapital, Positionen, Mindestgrösse) stehen nie hier:
sie kommen zur Laufzeit aus Supabase und überschreiben diese Standardwerte."""
import datetime as dt
import statistics as st

# Standardwerte; überschreibbar über tw_doks ich/einstellungen → werte.radar_pro (Objekt) und werte.min_position_chf
PARAMETER = {
    "max_je_trend": 2,            # Cyrils Regel: höchstens 1 bis 2 Titel pro Trend
    "zweiter_titel_vorsprung": 2.0,  # der zweite Titel eines Trends braucht so viele Punkte Netto-Mehrertrag
    "haltedauer_tage": 183,       # Mindesthaltedauer 6 Monate
    "max_plaetze": 6,             # mehr Positionen lohnen sich bei kleinem Kapital wegen der Gebühren nicht
    "min_position_chf": None,     # None = aus den Saxo-Kosten hergeleitet
    "mindestgebuehr_aufschlag_pct": 0.5,  # Mindestgebühr darf Kauf und Verkauf zusammen höchstens so viele Punkte verteuern
    "kostenanteil_max": 0.5,      # Kosten dürfen höchstens die Hälfte des erwarteten Mehrertrags fressen
    "min_netto_pct": 1.0,         # Mehrertrag nach Kosten über 6 Monate, ab dem sich ein Titel lohnt
    "tausch_puffer_pct": 2.0,     # Vorsprung, den ein neuer Titel über die Tauschkosten hinaus braucht
    "min_staerke": 50,            # schwächere Trends liefern keine Kandidaten
    "lotterie_vol": 0.8,          # Jahresschwankung, ab der ein Titel als Lotterie-Aktie gilt
    "max_unter_hoch": -0.20,      # weiter unter dem 52-Wochen-Hoch: kein Einstieg
    "min_pm_liquiditaet_usd": 10000,
    "drift_pct": 3.5,             # Markterwartung für 6 Monate, falls das Grundmodell keine liefert
    "a_punkte": 3.4,              # Zuschlag des Grundmodells je Note, falls es keinen liefert
}
GEWICHTE = {"trend": 0.25, "revision": 0.30, "ueberraschung": 0.15, "wachstum": 0.15, "bewertung": 0.10}
ERSATZ = (("ae", "ä"), ("oe", "ö"), ("ue", "ü"))


def klemm(x, lo=-1.0, hi=1.0):
    return max(lo, min(hi, x))


def zahl(x, std=None):
    try:
        if x is None or x == "" or isinstance(x, bool):
            return std
        v = float(x)
        return v if v == v and abs(v) != float("inf") else std
    except (TypeError, ValueError):
        return std


def median(xs):
    xs = [x for x in xs if x is not None]
    return st.median(xs) if xs else None


def mittel(xs):
    xs = [x for x in xs if x is not None]
    return sum(xs) / len(xs) if xs else None


def schluessel(name):
    """Vergleichsform eines Themennamens: «Oel und Gas» und «Öl und Gas» sind dasselbe Thema."""
    s = str(name or "").strip().lower().replace("ß", "ss")
    for a, b in ERSATZ:
        s = s.replace(b, a)
    return " ".join("".join(c if c.isalnum() else " " for c in s).split())


def kennung(name):
    return schluessel(name).replace(" ", "-")[:60] or "trend"


def datum(x):
    try:
        return dt.date.fromisoformat(str(x)[:10])
    except (TypeError, ValueError):
        return None


def pct(x, n=1):
    return f"{x:+.{n}f} %".replace("-", "−")


def tag(x):
    """Datum für Texte: 02.09.2026."""
    d = datum(x)
    return d.strftime("%d.%m.%Y") if d else str(x or "–")


def chf(x):
    return "CHF " + f"{round(x):,}".replace(",", "'")


def parameter(einstellungen=None):
    """Standardwerte, überschrieben durch persönliche Werte aus der Datenbank (nur bekannte Schlüssel, nur Zahlen)."""
    p = dict(PARAMETER)
    werte = (einstellungen or {}).get("werte") or {}
    eigene = werte.get("radar_pro") if isinstance(werte.get("radar_pro"), dict) else {}
    for k, v in eigene.items():
        if k in p and zahl(v) is not None:
            p[k] = zahl(v)
    if zahl(werte.get("min_position_chf")) and "min_position_chf" not in eigene:
        p["min_position_chf"] = zahl(werte["min_position_chf"])
    p["max_je_trend"] = int(klemm(p["max_je_trend"], 1, 2))   # Cyrils Regel ist eine Obergrenze, kein Regler nach oben
    p["max_plaetze"] = int(max(1, p["max_plaetze"]))
    p["haltedauer_tage"] = int(max(183, p["haltedauer_tage"]))  # nie kürzer als 6 Monate
    return p
