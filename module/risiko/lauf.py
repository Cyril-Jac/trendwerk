# -*- coding: utf-8 -*-
"""Trendwerk-Modul «risiko»: ganzer Lauf.
Aufruf: python -m module.risiko.lauf            Depot aus Supabase lesen, Kurse holen, rechnen, risiko.json nach Supabase schreiben
        python -m module.risiko.lauf --trocken  rechnen ohne zu schreiben
        python -m module.risiko.lauf --demo <datei>   mit erfundenen Daten rechnen und das Ergebnis in eine Datei schreiben (für die Vorschau)
Die Ausgabe im Protokoll nennt nie Positionen oder Beträge (das Repo und seine Actions-Protokolle sind öffentlich)."""
import datetime as dt, json, os, sys, traceback
from pathlib import Path
import numpy as np
from . import VERSION, daten, simulation, struktur, stress, hebel, cfd, groesse
from .basis import reihe, kalender, auf_kalender, renditen, ols, luecken_fuellen, rund, TAGE_JAHR

KONFIG = json.loads((Path(__file__).parent / "konfig.json").read_text(encoding="utf-8"))
HALTEDAUER_TAGE = 183


def thema_von(p, cfg):
    t = p.get("treiber") or ""
    if not t:
        name = (p.get("name") or "").lower()
        t = next((v for k, v in cfg["themen_regeln"].items() if k in name), "")
    return cfg["themen_alias"].get(t, t)


def symbole(depot, cfg):
    """Alle Symbole, die der Lauf braucht: Depot, Proxies, Währungen, Heimatindizes."""
    px = cfg["proxies"]
    syms = [p.get("sym") for p in depot.get("kern", []) + depot.get("positionen", [])]
    syms += [daten.saxo_zu_yahoo(p.get("saxo")) for p in depot.get("nebenbei", [])]
    syms = [s for s in syms if s]
    proxies = [px["markt"], px["vola_index"], px["index_lang"], px["kurzzins"]] + list(px["sektoren"]) + [s for paar in px["stil"].values() for s in paar]
    regional = [v for k, v in px["regional"].items() if any(s.endswith(k) for s in syms)]
    return syms, proxies + regional


def positionen_bauen(depot, reihen, fx_heute, cfg):
    """Depot aus Supabase -> einheitliche Positionsliste mit Wert in CHF."""
    aus, fehlend = [], []
    def eine(p, art, sym):
        r = reihen.get(sym)
        cur = daten.waehrung_von(sym or "", r["cur"] if r else None)
        skala = 0.01 if cur == "GBp" else 1.0
        cur = "GBP" if cur == "GBp" else cur
        kurs = float(r["kurs"][-1]) if r else p.get("kurs_saxo")
        fx = fx_heute.get(cur)
        if p.get("stueck") and kurs and fx:
            wert = p["stueck"] * kurs * skala * fx
        else:
            wert = p.get("wert_chf") or 0.0
        if not r:
            fehlend.append(p.get("name") or sym or "?")
        if wert <= 0:
            return
        aus.append({"sym": sym or p.get("saxo") or p.get("name"), "name": p.get("name") or sym, "art": art, "stueck": p.get("stueck"), "kurs": kurs,
                    "waehrung": cur, "wert_chf": float(wert), "einstand": p.get("einstand"), "seit": p.get("seit"), "zuletzt_gekauft": p.get("zuletzt_gekauft") or p.get("seit"),
                    "thema": thema_von(p, cfg), "hebel": cfg["hebel"]["faktor"] if art == "kern" else 1.0,
                    "waehrung_oek": cfg["hebel"]["waehrung_oekonomisch"] if art == "kern" else cur, "gv_chf_depot": p.get("gv_chf"), "skala": skala})
    for p in depot.get("kern", []):
        eine(p, "kern", p.get("sym"))
    for p in depot.get("positionen", []):
        eine(p, "cfd" if p.get("cfd") else "aktie", p.get("sym"))
    for p in depot.get("nebenbei", []):
        eine(p, "nebenbei", daten.saxo_zu_yahoo(p.get("saxo")))
    return aus, fehlend


def gewinn(p, fx_heute):
    if p["art"] in ("aktie", "cfd") and p.get("einstand") and p.get("stueck") and p.get("kurs"):
        return (p["kurs"] - p["einstand"]) * p["stueck"] * p["skala"] * fx_heute.get(p["waehrung"], 1.0)
    return p.get("gv_chf_depot")


def abschnitt(ergebnis, name, fn):
    """Ein Rechenteil; ein Fehler stoppt die anderen nicht."""
    try:
        ergebnis[name] = fn()
        print(f"[{name}] ok")
    except Exception as e:
        ergebnis.setdefault("fehler", {})[name] = f"{type(e).__name__}: {str(e)[:200]}"
        print(f"[{name}] FEHLER: {type(e).__name__}")
        if os.environ.get("TW_DEBUG"):
            traceback.print_exc()


def rechne(ein, roh, heute=None, cfg=KONFIG):
    """ein: Depot, Signale, Termine, Werte. roh: Symbol -> {'cur','t','c'}. Rückgabe: Inhalt von risiko.json."""
    px = cfg["proxies"]
    reihen = {}
    for s, a in roh.items():
        t, k = reihe(a["t"], a["c"])
        if len(t) > 5:
            reihen[s] = {"tage": t, "kurs": k, "cur": a.get("cur")}
    if px["markt"] not in reihen:
        raise RuntimeError("Marktproxy fehlt: ohne Kurse keine Rechnung")
    heute = np.datetime64(heute) if heute else reihen[px["markt"]]["tage"][-1]
    fx_reihen = {w: (reihen[w + "CHF=X"]["tage"], reihen[w + "CHF=X"]["kurs"]) for w in ("USD", "EUR", "CAD", "HKD", "GBP", "DKK", "SEK", "NOK", "JPY") if w + "CHF=X" in reihen}
    fx_heute = {w: float(k[-1]) for w, (_, k) in fx_reihen.items()}
    fx_heute["CHF"] = 1.0
    depot = ein["depot"]
    pos, fehlend = positionen_bauen(depot, reihen, fx_heute, cfg)
    if not pos:
        raise RuntimeError("Depot leer oder nicht lesbar")
    for p in pos:
        p["gv_chf"] = gewinn(p, fx_heute)
    bar = float(depot.get("cash_chf") or 0.0)
    depotwert = bar + sum(p["wert_chf"] for p in pos if p["art"] != "cfd") + sum((p["gv_chf"] or 0.0) for p in pos if p["art"] == "cfd")
    if depotwert <= 0:
        depotwert = sum(p["wert_chf"] for p in pos)
    gewichte = np.array([p["wert_chf"] / depotwert for p in pos])

    # Kursmatrix in CHF auf dem Kalender des Marktproxys
    sc = cfg["simulation"]
    mt = reihen[px["markt"]]["tage"]
    kal = mt[mt >= heute - np.timedelta64(int(sc["jahre_historie"] * 365.25), "D")]
    def chf(sym, cur):
        if sym not in reihen:
            return np.full(len(kal), np.nan)
        p = auf_kalender(kal, reihen[sym]["tage"], reihen[sym]["kurs"])
        if cur == "CHF":
            return p
        return p * auf_kalender(kal, *fx_reihen[cur]) if cur in fx_reihen else np.full(len(kal), np.nan)
    p_chf = np.column_stack([chf(p["sym"], p["waehrung"]) for p in pos])
    p_lokal = np.column_stack([auf_kalender(kal, reihen[p["sym"]]["tage"], reihen[p["sym"]]["kurs"]) if p["sym"] in reihen else np.full(len(kal), np.nan) for p in pos])
    markt_usd = auf_kalender(kal, reihen[px["markt"]]["tage"], reihen[px["markt"]]["kurs"])
    r_tag = renditen(p_chf)
    usd_chf = renditen(auf_kalender(kal, *fx_reihen["USD"])[:, None])[:, 0] if "USD" in fx_reihen else np.zeros(len(kal) - 1)
    for j, p in enumerate(pos):                                 # Hebel-ETF ohne eigene Kursreihe: aus dem Markt nachbauen statt als 1x zu behandeln
        if p["art"] == "kern" and not np.isfinite(r_tag[:, j]).any():
            h = cfg["hebel"]
            lokal = p["hebel"] * np.nan_to_num(renditen(markt_usd[:, None])[:, 0]) - (h["ter"] + (p["hebel"] - 1) * h["kurzzins_ersatz"]) / TAGE_JAHR
            r_tag[:, j] = (1.0 + lokal) * (1.0 + np.nan_to_num(usd_chf)) - 1.0
            p_chf[:, j] = np.r_[1.0, np.cumprod(1.0 + r_tag[:, j])]
            p_lokal[:, j] = np.r_[1.0, np.cumprod(1.0 + lokal)]
            p["nachgebaut"] = True
    r_tag[np.abs(r_tag) > 0.6] = np.nan                         # Datenfehler (Splits, Ausreisser) nicht simulieren
    m_tag = np.nan_to_num(renditen(markt_usd[:, None])[:, 0])
    rng = np.random.default_rng(sc.get("saat"))
    r_voll, echt = luecken_fuellen(r_tag, m_tag, rng)

    # Wochenrenditen für Korrelation, Faktoren, Betas
    def woche(matrix, n):
        return renditen(matrix[-(n * 5 + 1):], 5)
    nw = max(cfg["korrelation"]["wochen"], cfg["faktoren"]["wochen"])
    rw_chf, rw_lokal = woche(p_chf, nw), woche(p_lokal, nw)
    proxy_w = {}
    for s in [px["markt"]] + list(px["sektoren"]) + [x for paar in px["stil"].values() for x in paar]:
        if s in reihen:
            proxy_w[s] = woche(auf_kalender(kal, reihen[s]["tage"], reihen[s]["kurs"])[:, None], nw)[:, 0]
    for w in px["waehrungen"]:
        if w in fx_reihen:
            proxy_w[w + "CHF"] = woche(auf_kalender(kal, *fx_reihen[w])[:, None], nw)[:, 0]
    betas, vols = {}, {}
    for j, p in enumerate(pos):
        _, b, _, n, _ = ols(rw_lokal[:, j], proxy_w[px["markt"]])
        betas[p["sym"]] = float(np.clip(b[0], 0.2, 3.0)) if n >= 26 else (p["hebel"] if p["art"] == "kern" else 1.0)
        x = rw_lokal[:, j][np.isfinite(rw_lokal[:, j])]
        vols[p["sym"]] = float(np.std(x) * np.sqrt(52)) if len(x) >= 26 else None
    namen = [p["name"] for p in pos]

    stand = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    aus = {"version": VERSION, "stand": stand, "kurse_bis": str(heute), "depot_stand": depot.get("stand")}
    aus["depot"] = {"wert_chf": depotwert, "bar_chf": bar, "brutto": float(sum(p["wert_chf"] * p["hebel"] for p in pos) / depotwert),
                    "positionen": [{"sym": p["sym"], "name": p["name"], "art": p["art"], "thema": p["thema"], "waehrung": p["waehrung"], "wert_chf": p["wert_chf"],
                                    "anteil": p["wert_chf"] / depotwert, "gv_chf": p["gv_chf"], "beta": betas[p["sym"]], "vol": vols[p["sym"]],
                                    "historie_anteil": float(echt[j]), **haltedauer(p, heute)} for j, p in enumerate(pos)]}
    aus["datenlage"] = {"ohne_kurse": fehlend, "kurze_historie": [p["name"] for j, p in enumerate(pos) if echt[j] < 0.5 and p["sym"] in reihen],
                        "nachgebaut": [p["name"] for p in pos if p.get("nachgebaut")],
                        "tage_historie": int(len(kal)), "von": str(kal[0])}

    abschnitt(aus, "monte_carlo", lambda: simulation.monte_carlo(r_voll, m_tag, gewichte, 1.0 - gewichte.sum(), depotwert, sc, kal[1:], rng))
    def korr():
        c = struktur.korrelation(woche(p_chf, cfg["korrelation"]["wochen"]), cfg["korrelation"]["min_wochen"])
        return struktur.cluster_bericht(c, namen, gewichte, cfg["korrelation"]["schwelle"])
    abschnitt(aus, "korrelation", korr)
    abschnitt(aus, "faktoren", lambda: struktur.faktoren(rw_chf, proxy_w, gewichte, namen, px, cfg["faktoren"]))
    abschnitt(aus, "waehrungen", lambda: struktur.waehrungen(pos, depotwert))
    abschnitt(aus, "konzentration", lambda: struktur.konzentration(pos, depotwert, (aus.get("korrelation") or {}).get("gruppen", []), cfg["konzentration"]))
    eig = {p["sym"]: (reihen[p["sym"]]["tage"], reihen[p["sym"]]["kurs"]) for p in pos if p["sym"] in reihen}
    abschnitt(aus, "stress", lambda: stress.szenarien(pos, eig, fx_reihen, (reihen[px["markt"]]["tage"], reihen[px["markt"]]["kurs"]), betas, depotwert, cfg["szenarien"], cfg["hebel"]))

    def hebel_teil():
        lang = reihen.get(px["index_lang"]) or reihen[px["markt"]]
        r = lang["kurs"][1:] / lang["kurs"][:-1] - 1.0
        zins = None
        if px["kurzzins"] in reihen:
            zins = auf_kalender(lang["tage"][1:], reihen[px["kurzzins"]]["tage"], reihen[px["kurzzins"]]["kurs"]) / 100.0
        etf = None
        kern = next((p for p in pos if p["art"] == "kern" and p["sym"] in reihen), None)
        if kern:
            j = pos.index(kern)
            basis = markt_usd * auf_kalender(kal, *fx_reihen["USD"]) if "USD" in fx_reihen else markt_usd
            ok = np.isfinite(p_chf[:, j]) & np.isfinite(basis)
            if ok.sum() > TAGE_JAHR:
                etf = (renditen(p_chf[ok, j][:, None])[:, 0], renditen(basis[ok][:, None])[:, 0])
        b = hebel.analyse(lang["tage"][1:], r, zins, cfg["hebel"], etf, np.random.default_rng(sc.get("saat")))
        b["produkt"] = kern["name"] if kern else None
        b["anteil"] = kern["wert_chf"] / depotwert if kern else None
        return b
    abschnitt(aus, "hebel", hebel_teil)

    def cfd_teil():
        werte = ein.get("werte") or {}
        satz = daten.prozent(werte.get("cfd_finanzierung"), cfg["cfd"]["satz_ersatz"])
        frist = werte.get("cfd_frist") or str(heute + np.timedelta64(cfg["cfd"]["frist_ersatz_tage"], "D"))
        makro = [{"datum": t["datum"], "text": t.get("text"), "art": "Makro"} for t in (ein.get("makro_termine") or {}).get("termine", []) if t.get("datum")]
        vola = reihen[px["vola_index"]]["kurs"] if px["vola_index"] in reihen else None
        plaene = []
        for p in pos:
            if p["art"] != "cfd" or p["sym"] not in reihen:
                continue
            t, k = reihen[p["sym"]]["tage"], reihen[p["sym"]]["kurs"] * p["skala"]
            fx = auf_kalender(t, *fx_reihen[p["waehrung"]]) if p["waehrung"] in fx_reihen else np.ones(len(t))
            fx = np.where(np.isfinite(fx), fx, fx_heute.get(p["waehrung"], 1.0))
            heim = next((v for e, v in px["regional"].items() if p["sym"].endswith(e)), px["markt"])
            heim = heim if heim in reihen else px["markt"]
            markt = auf_kalender(t, reihen[heim]["tage"], reihen[heim]["kurs"])
            markt = markt[np.isfinite(markt)]
            termine = list(makro)
            z = (ein.get("zahlen_termine") or {}).get(p["sym"])
            if z and z.get("naechste"):
                termine.append({"datum": z["naechste"], "text": "Quartalszahlen" + (" (geschätzt)" if z.get("geschaetzt") else ""), "art": "Zahlen"})
            termine.sort(key=lambda e: e["datum"])
            plaene.append(cfd.plan({**p, "einstand": p["einstand"] * p["skala"]}, t, k, fx, markt, vola, heute, satz, frist, termine, cfg["cfd"]))
        return {"plaene": plaene, "reihenfolge": cfd.reihenfolge(plaene), "satz": satz, "frist": frist,
                "summe": {"gv_chf": sum(x["gv_chf"] for x in plaene), "finanzierung_bisher_chf": sum(x["finanzierung_bisher_chf"] for x in plaene),
                          "finanzierung_woche_chf": sum(x["finanzierung_woche_chf"] for x in plaene), "nominal_chf": sum(x["nominal_chf"] for x in plaene),
                          "finanzierung_bis_frist_chf": sum(x["finanzierung_bis_frist_chf"] for x in plaene)},
                "regel": "Schliessen, sobald das Dezember-Fenster offen ist (grün), spätestens am Zeit-Stopp oder wenn das Stopp-Niveau reisst (rot). Keine neuen CFDs.",
                "annahme": f"Finanzierung mit konstantem Satz von {satz:.2%} pro Jahr auf dem Tageswert der Position, Tagesbasis {cfg['cfd']['tagesbasis']}."}
    abschnitt(aus, "cfd", cfd_teil)
    abschnitt(aus, "groesse", lambda: groesse.positionsgroessen(pos, depotwert, daten.signale(ein.get("signale_csv")), vols, betas, cfg["groesse"],
                                                                (ein.get("werte") or {}).get("min_position_chf")))
    return rund(aus, 5)


def haltedauer(p, heute):
    if not p.get("zuletzt_gekauft"):
        return {"haltedauer_tage": None, "haltefrist_bis": None, "haltefrist_erfuellt": None}
    kauf = np.datetime64(p["zuletzt_gekauft"])
    tage = int((heute - kauf) / np.timedelta64(1, "D"))
    return {"haltedauer_tage": tage, "haltefrist_bis": str(kauf + np.timedelta64(HALTEDAUER_TAGE, "D")), "haltefrist_erfuellt": tage >= HALTEDAUER_TAGE}


def main(argv=None):
    a = list(sys.argv[1:] if argv is None else argv)
    start = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    if "--demo" in a:
        from . import demo
        ein, roh = demo.eingabe()
        erg = rechne(ein, roh)
        erg["demo"] = True
        Path(a[a.index("--demo") + 1]).write_text(json.dumps(erg, ensure_ascii=False, allow_nan=False), encoding="utf-8")
        print("ERGEBNIS: Demo geschrieben")
        return 0
    schluessel = os.environ.get("TRENDWERK_KEY", "").strip()
    if not schluessel:
        print("ERGEBNIS: TRENDWERK_KEY fehlt (Actions-Secret setzen)")
        return 3
    ein = daten.eingabe_aus_supabase(schluessel)
    syms, proxies = symbole(ein["depot"], KONFIG)
    vorlaeufig = daten.kurse_holen(syms + proxies + ["USDCHF=X", "EURCHF=X"])
    waehr = {daten.waehrung_von(s, (vorlaeufig.get(s) or {}).get("cur")).replace("GBp", "GBP") for s in syms} - {"CHF", "USD", "EUR"}
    vorlaeufig.update(daten.kurse_holen([w + "CHF=X" for w in waehr]))
    print(f"Kurse: {len(vorlaeufig)} von {len(set(syms + proxies)) + 2 + len(waehr)} Reihen geladen")
    erg = rechne(ein, vorlaeufig)
    fehler = erg.get("fehler") or {}
    text = f"{9 - len(fehler)} von 9 Teilen gerechnet" + (f", Fehler in: {', '.join(fehler)}" if fehler else "")
    if "--trocken" in a:
        print("ERGEBNIS: trocken, " + text)
        return 0 if not fehler else 1
    ende = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    zeile = {"id": f"{start[:19]}-risiko", "lauf": "risiko", "start": start, "ende": ende, "ergebnis": "ok" if not fehler else "teilweise", "text": text,
             "schritte": [{"name": k, "ergebnis": "fehler" if k in fehler else "ok"} for k in ("monte_carlo", "korrelation", "faktoren", "waehrungen", "konzentration", "stress", "hebel", "cfd", "groesse")]}
    n = daten.schreiben(erg, zeile, schluessel)
    print(f"ERGEBNIS: gespeichert ({n // 1024} kB), " + text)
    return 0 if not fehler else 1


if __name__ == "__main__":
    sys.exit(main())
