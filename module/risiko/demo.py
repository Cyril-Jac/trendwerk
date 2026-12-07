# -*- coding: utf-8 -*-
"""Erfundene Daten für Tests und Vorschau: ein Fantasiedepot und künstliche Kurse mit Regimewechseln. Nichts davon ist echt."""
import numpy as np
from .lauf import KONFIG

ENDE = np.datetime64("2026-12-04")


def werktage(von, bis=ENDE):
    t = np.arange(np.datetime64(von), bis + np.timedelta64(1, "D"))
    return t[(t.astype("int64") + 3) % 7 < 5]


def markt_renditen(n, rng):
    """Zwei Regime: ruhig (Vol 12 %) und Stress (Vol 38 %), mit Verweildauer wie an echten Märkten."""
    zustand, r = 0, np.empty(n)
    for i in range(n):
        if rng.random() < (0.012 if zustand == 0 else 0.05):
            zustand = 1 - zustand
        vol, drift = (0.11, 0.17) if zustand == 0 else (0.34, -0.25)
        r[i] = drift / 252 + vol / np.sqrt(252) * rng.standard_t(5) / np.sqrt(5 / 3)
    return r


def eingabe(saat=7):
    rng = np.random.default_rng(saat)
    px = KONFIG["proxies"]
    lang = werktage("1960-01-04")
    m_lang = markt_renditen(len(lang), rng)
    tage = werktage("2004-01-05")
    for sz in KONFIG["szenarien"]:                      # die historischen Krisenfenster auch in den Kunstdaten abbilden
        if sz["typ"] == "historisch":
            f = (lang >= np.datetime64(sz["von"])) & (lang <= np.datetime64(sz["bis"]))
            m_lang[f] = np.log1p(sz["ersatz"]["markt"]) / f.sum() + 0.02 * rng.standard_normal(f.sum())
    m = m_lang[-len(tage):]
    sek = lambda t: t.astype("datetime64[s]").astype("int64").tolist()
    roh = {}

    def setze(sym, cur, r, t=tage, start=100.0):
        roh[sym] = {"cur": cur, "t": sek(t[-len(r):]), "c": (start * np.cumprod(1.0 + r)).tolist()}

    def titel(beta, vol_eigen, extra=0.0, n=len(tage)):
        return (beta * m + extra + vol_eigen / np.sqrt(252) * rng.standard_normal(len(tage)))[-n:]

    setze(px["index_lang"], "USD", m_lang, lang, 50.0)
    setze(px["markt"], "USD", m + 0.013 / 252)
    roh[px["kurzzins"]] = {"cur": "USD", "t": sek(lang), "c": (3.0 + 2.0 * np.sin(np.arange(len(lang)) / 1500.0)).tolist()}
    roh[px["vola_index"]] = {"cur": "USD", "t": sek(tage), "c": np.clip(17 + 600 * np.abs(m) + rng.normal(0, 1.5, len(tage)), 9, 80).tolist()}
    sektor = {}
    for s in px["sektoren"]:
        sektor[s] = 0.10 / np.sqrt(252) * rng.standard_normal(len(tage))
        setze(s, "USD", rng.uniform(0.8, 1.2) * m + sektor[s])
    for s in {x for paar in px["stil"].values() for x in paar} - {px["markt"]}:
        setze(s, "USD", rng.uniform(0.9, 1.15) * m + 0.05 / np.sqrt(252) * rng.standard_normal(len(tage)))
    for i, e in enumerate(px["regional"].values()):
        setze(e, "EUR", 0.9 * m + 0.08 / np.sqrt(252) * rng.standard_normal(len(tage)), start=5000.0 + i)
    fx = {"USD": 0.88, "EUR": 0.94, "CAD": 0.63, "HKD": 0.113}
    for w, niveau in fx.items():
        setze(w + "CHF=X", "CHF", -0.02 / 252 - 0.15 * m * (w != "EUR") + 0.07 / np.sqrt(252) * rng.standard_normal(len(tage)), start=niveau * 1.5)
    usd_eur = np.array(roh["USDCHF=X"]["c"]) / np.array(roh["EURCHF=X"]["c"])
    r_eur = (1 + m[1:]) * usd_eur[1:] / usd_eur[:-1] - 1
    setze("KERN2X.DE", "EUR", 2.0 * r_eur[-3800:] - 0.035 / 252, start=4.0)
    setze("ALFA", "USD", titel(1.4, 0.35) + 1.5 * sektor["XLK"], start=40.0)
    setze("BRAVO.AS", "EUR", titel(1.2, 0.30) + 1.2 * sektor["XLK"], start=300.0)
    setze("CHARLIE.DE", "EUR", titel(0.7, 0.40, n=1500) + 2.0 * sektor["ITA"][-1500:], start=20.0)
    setze("DELTA.DE", "EUR", titel(0.8, 0.38) + 2.0 * sektor["ITA"], start=150.0)
    setze("ECHO.TO", "CAD", titel(1.1, 0.42) + 1.5 * sektor["XLB"], start=30.0)
    setze("FOXTROT.DE", "EUR", titel(1.5, 0.45, n=1400) + 1.0 * sektor["XLI"][-1400:], start=25.0)
    setze("GOLF", "USD", titel(1.0, 0.33, n=900) + 1.5 * sektor["XLC"][-900:], start=80.0)
    setze("HOTEL.DE", "EUR", titel(0.5, 0.28) + 1.5 * sektor["XLV"], start=60.0)
    setze("9999.HK", "HKD", titel(0.6, 0.30, n=2500), start=12.0)
    k = lambda s: round(roh[s]["c"][-1], 2)
    stk = lambda s, chf, w: max(int(chf / (k(s) * roh[w + "CHF=X"]["c"][-1])), 1)
    alt = lambda s, n: round(roh[s]["c"][-n], 2)
    tag = lambda n: str(ENDE - np.timedelta64(n, "D"))
    depot = {
        "stand": str(ENDE), "cash_chf": 900.0, "quelle": "erfunden",
        "kern": [{"sym": "KERN2X.DE", "name": "Beispiel Hebel-ETF USA 2x", "stueck": stk("KERN2X.DE", 5200, "EUR"), "wert_chf": 5000.0, "gv_chf": 120.0, "kurs_saxo": k("KERN2X.DE")}],
        "nebenbei": [{"art": "Etf", "name": "Beispiel China ETF", "saxo": "09999:xhkg", "wert_chf": 400.0, "gv_chf": -30.0}],
        "positionen": [
            {"cfd": False, "sym": "ALFA", "name": "Alfa Chips", "stueck": stk("ALFA", 1100, "USD"), "einstand": alt("ALFA", 300), "seit": tag(430), "zuletzt_gekauft": tag(430), "treiber": "KI"},
            {"cfd": False, "sym": "BRAVO.AS", "name": "Bravo Litho", "stueck": stk("BRAVO.AS", 2300, "EUR"), "einstand": alt("BRAVO.AS", 200), "seit": tag(290), "zuletzt_gekauft": tag(60), "treiber": "KI"},
            {"cfd": True, "sym": "CHARLIE.DE", "name": "Charlie Sensorik", "stueck": stk("CHARLIE.DE", 1300, "EUR"), "einstand": alt("CHARLIE.DE", 280), "seit": tag(410), "zuletzt_gekauft": tag(410), "treiber": "Ruestung"},
            {"cfd": True, "sym": "DELTA.DE", "name": "Delta Wehrtechnik", "stueck": stk("DELTA.DE", 750, "EUR"), "einstand": alt("DELTA.DE", 400), "seit": tag(600), "zuletzt_gekauft": tag(600), "treiber": "Ruestung"},
            {"cfd": True, "sym": "ECHO.TO", "name": "Echo Uran", "stueck": stk("ECHO.TO", 950, "CAD"), "einstand": alt("ECHO.TO", 250), "seit": tag(440), "zuletzt_gekauft": tag(440), "treiber": "Rohstoffe"},
            {"cfd": True, "sym": "FOXTROT.DE", "name": "Foxtrot Netze", "stueck": stk("FOXTROT.DE", 1850, "EUR"), "einstand": alt("FOXTROT.DE", 260), "seit": tag(440), "zuletzt_gekauft": tag(440), "treiber": "KI"},
            {"cfd": False, "sym": "GOLF", "name": "Golf Streaming", "stueck": stk("GOLF", 500, "USD"), "einstand": alt("GOLF", 150), "seit": tag(400), "zuletzt_gekauft": tag(380), "treiber": "Medien"},
            {"cfd": False, "sym": "HOTEL.DE", "name": "Hotel Pharma", "stueck": stk("HOTEL.DE", 700, "EUR"), "einstand": alt("HOTEL.DE", 220), "seit": tag(340), "zuletzt_gekauft": tag(340), "treiber": "Gesundheit"},
            {"cfd": False, "sym": "OHNE.XX", "name": "Titel ohne Kurse", "stueck": 3, "einstand": 10.0, "kurs_saxo": 11.0, "wert_chf": 30.0, "seit": tag(100), "treiber": "KI"},
        ]}
    csv = "datum;quelle;sym;name;signal;erw;kurs;cur;p_gut;k_gut;p_mittel;k_mittel;p_schlecht;k_schlecht\n"
    for s in ("ALFA", "BRAVO.AS", "HOTEL.DE"):
        csv += f"2026-11-30;schwarm;{s};x;Halten;3;{k(s)};USD;30;{k(s) * 1.35:.2f};45;{k(s) * 1.05:.2f};25;{k(s) * 0.75:.2f}\n"
    csv += f"2026-11-30;schwarm;GOLF;x;These pruefen;-2;{k('GOLF')};USD;25;{k('GOLF') * 1.2:.2f};40;{k('GOLF'):.2f};35;{k('GOLF') * 0.6:.2f}\n"
    ein = {"depot": depot, "signale_csv": csv, "werte": {"cfd_finanzierung": "7.5 %", "cfd_frist": "2026-12-31", "min_position_chf": 1000},
           "zahlen_termine": {"CHARLIE.DE": {"naechste": "2027-01-20", "geschaetzt": True}, "ECHO.TO": {"naechste": "2027-02-10", "geschaetzt": False}},
           "makro_termine": {"termine": [{"art": "Makro", "text": "Beispiel: Zinsentscheid", "datum": "2026-12-09"}, {"art": "Makro", "text": "Beispiel: Inflationszahlen", "datum": "2026-12-17"}]}}
    return ein, roh
