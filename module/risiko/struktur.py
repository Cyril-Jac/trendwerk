# -*- coding: utf-8 -*-
"""Struktur des Depots: Korrelations-Cluster, Faktor-Exposures über ETF-Proxies, Konzentrationsampel."""
import numpy as np
from .basis import ols

AMPEL = ("gruen", "gelb", "rot")


def korrelation(rw, min_n=26):
    """Paarweise Korrelation von Wochenrenditen (Zeit x Titel) auf gemeinsamen Beobachtungen."""
    n = rw.shape[1]
    c = np.eye(n)
    for i in range(n):
        for j in range(i + 1, n):
            ok = np.isfinite(rw[:, i]) & np.isfinite(rw[:, j])
            if ok.sum() >= min_n and rw[ok, i].std() > 0 and rw[ok, j].std() > 0:
                c[i, j] = c[j, i] = float(np.corrcoef(rw[ok, i], rw[ok, j])[0, 1])
            else:
                c[i, j] = c[j, i] = np.nan
    return c


def cluster(c, schwelle=0.5):
    """Hierarchisches Clustering (Average Linkage, Abstand 1 − Korrelation). Gruppen entstehen, solange die mittlere
    Korrelation zwischen zwei Gruppen über der Schwelle liegt. Rückgabe (Gruppe je Titel, Reihenfolge für die Matrix)."""
    n = len(c)
    d = 1.0 - np.nan_to_num(c, nan=0.0)
    gruppen = [[i] for i in range(n)]
    while len(gruppen) > 1:
        best, paar = None, None
        for a in range(len(gruppen)):
            for b in range(a + 1, len(gruppen)):
                m = float(np.mean([d[i, j] for i in gruppen[a] for j in gruppen[b]]))
                if best is None or m < best:
                    best, paar = m, (a, b)
        if best > 1.0 - schwelle:
            break
        a, b = paar
        gruppen[a] = gruppen[a] + gruppen[b]
        del gruppen[b]
    gruppen.sort(key=lambda g: (-len(g), g[0]))
    nummer = np.zeros(n, dtype=int)
    for k, g in enumerate(gruppen):
        nummer[g] = k
    return nummer, [i for g in gruppen for i in g]


def cluster_bericht(c, namen, gewichte, schwelle=0.5):
    nummer, ordnung = cluster(c, schwelle)
    gruppen = []
    for k in range(int(nummer.max()) + 1 if len(nummer) else 0):
        mitglieder = [i for i in range(len(namen)) if nummer[i] == k]
        paare = [c[i, j] for i in mitglieder for j in mitglieder if i < j and np.isfinite(c[i, j])]
        gruppen.append({"nr": k + 1, "titel": [namen[i] for i in mitglieder], "anteil": float(sum(gewichte[i] for i in mitglieder)),
                        "korrelation_mittel": float(np.mean(paare)) if paare else None})
    ober = c[np.triu_indices(len(c), 1)]
    return {"namen": [namen[i] for i in ordnung], "matrix": c[np.ix_(ordnung, ordnung)], "gruppe": [int(nummer[i]) + 1 for i in ordnung],
            "gruppen": gruppen, "korrelation_mittel": float(np.nanmean(ober)) if len(ober) else None, "schwelle": schwelle}


def faktor_matrix(px, cfg):
    """Faktorrenditen aus Proxy-Wochenrenditen (dict Symbol -> Reihe). Markt, Stil als Long-Short, Währungen gegen CHF."""
    namen, spalten = ["Markt"], [px[cfg["markt"]]]
    for name, (lang, kurz) in cfg["stil"].items():
        if lang in px and kurz in px:
            namen.append({"groesse": "Grösse", "value": "Value", "momentum": "Momentum", "qualitaet": "Qualität"}[name])
            spalten.append(px[lang] - px[kurz])
    for w in cfg["waehrungen"]:
        if w + "CHF" in px:
            namen.append(w + "/CHF")
            spalten.append(px[w + "CHF"])
    return namen, np.column_stack(spalten)


def faktoren(rw_chf, px, gewichte, namen, cfg, fcfg):
    """Exposures je Titel und fürs Depot. rw_chf: Wochenrenditen der Titel in CHF (NaN wo keine Daten)."""
    fn, f = faktor_matrix(px, cfg)
    je_titel, summe, sektor_summe = [], np.zeros(len(fn)), {}
    sek = [(s, n) for s, n in cfg["sektoren"].items() if s in px]
    for j, name in enumerate(namen):
        a, b, r2, n, t = ols(rw_chf[:, j], f)
        zeile = {"titel": name, "n": n, "r2": r2, "beta": dict(zip(fn, b)), "t": dict(zip(fn, t)), "belastbar": n >= fcfg["min_wochen"]}
        if n >= fcfg["min_wochen"]:
            summe += gewichte[j] * b
            ok = np.isfinite(rw_chf[:, j]) & np.all(np.isfinite(f), axis=1)
            rest = np.full(len(ok), np.nan)
            rest[ok] = rw_chf[ok, j] - a - f[ok] @ b
            best, bk = None, 0.0
            for s, sn in sek:
                ueber = px[s] - px[cfg["markt"]]
                o2 = ok & np.isfinite(ueber)
                if o2.sum() >= fcfg["min_wochen"] and ueber[o2].std() > 0:
                    k = float(np.corrcoef(rest[o2], ueber[o2])[0, 1])
                    if k > bk:
                        best, bk = sn, k
            zeile["sektor"], zeile["sektor_korrelation"] = (best, bk) if bk >= 0.2 else ("ohne klare Zuordnung", bk)
        else:
            zeile["sektor"], zeile["sektor_korrelation"] = "zu kurze Historie", None
        sektor_summe[zeile["sektor"]] = sektor_summe.get(zeile["sektor"], 0.0) + float(gewichte[j])
        je_titel.append(zeile)
    # Sektor-Neigung des ganzen Depots: Ridge-Regression der Depot-Wochenrendite (nach Markt) auf die Sektor-Überrenditen
    depot = np.nansum(np.where(np.isfinite(rw_chf), rw_chf, 0.0) * np.asarray(gewichte)[None, :], axis=1)
    neigung = {}
    if sek:
        x = np.column_stack([f[:, 0]] + [px[s] - px[cfg["markt"]] for s, _ in sek])
        _, b, _, n, _ = ols(depot, x, ridge=fcfg["ridge"])
        neigung = {sn: float(b[i + 1]) for i, (_, sn) in enumerate(sek)} if n >= fcfg["min_wochen"] else {}
    return {"faktoren": fn, "depot": dict(zip(fn, summe)), "je_titel": je_titel, "sektor_zuordnung": sektor_summe, "sektor_neigung": neigung,
            "lesehilfe": "Beta 1 bei «Markt» heisst: das Depot bewegt sich wie der US-Markt. Stil-Faktoren sind Long-Short-Proxies "
                         "(z. B. Value = IWD minus IWF); positive Werte zeigen eine Neigung zu diesem Stil. Währungsbetas messen, wie stark "
                         "der Frankenwert auf USD/CHF und EUR/CHF reagiert. Basis: Wochenrenditen."}


def waehrungen(positionen, depotwert):
    """Ökonomisches Währungs-Engagement in Anteilen des Depotwerts."""
    aus = {}
    for p in positionen:
        aus[p["waehrung_oek"]] = aus.get(p["waehrung_oek"], 0.0) + p["wert_chf"] * p.get("hebel", 1.0) / depotwert
    return dict(sorted(aus.items(), key=lambda kv: -kv[1]))


def stufe(wert, grenzen, hoeher_schlechter=True):
    gelb, rot = grenzen
    if hoeher_schlechter:
        return AMPEL[2] if wert >= rot else AMPEL[1] if wert >= gelb else AMPEL[0]
    return AMPEL[2] if wert <= rot else AMPEL[1] if wert <= gelb else AMPEL[0]


def konzentration(positionen, depotwert, gruppen, cfg):
    """Konzentrationsampel. Der breite Kern-ETF zählt bei Einzeltitel-Kennzahlen nicht mit, beim Hebel aber doppelt."""
    einzel = [p for p in positionen if p["art"] != "kern"]
    anteile = sorted((p["wert_chf"] / depotwert for p in einzel), reverse=True)
    brutto = sum(p["wert_chf"] * p.get("hebel", 1.0) for p in positionen) / depotwert
    themen, zahl = {}, {}
    for p in einzel:
        t = p.get("thema") or "ohne Thema"
        themen[t] = themen.get(t, 0.0) + p["wert_chf"] / depotwert
        zahl[t] = zahl.get(t, 0) + 1
    summe_einzel = sum(anteile) or 1.0
    eff_n = 1.0 / sum((a / summe_einzel) ** 2 for a in anteile) if anteile else 0.0
    cfd = sum(p["wert_chf"] for p in einzel if p["art"] == "cfd") / depotwert
    fremd = sum(p["wert_chf"] * p.get("hebel", 1.0) for p in positionen if p["waehrung_oek"] != "CHF") / depotwert
    groesster_cluster = max((g["anteil"] for g in gruppen if len(g["titel"]) > 1), default=0.0)
    thema_max = max(themen.items(), key=lambda kv: kv[1]) if themen else ("", 0.0)
    zahl_max = max((kv for kv in zahl.items() if kv[0] != "ohne Thema"), key=lambda kv: kv[1], default=("", 0))
    k = cfg
    punkte = [
        {"id": "groesste", "name": "Grösste Einzelposition", "wert": anteile[0] if anteile else 0.0, "einheit": "anteil", "grenzen": k["groesste"],
         "ampel": stufe(anteile[0] if anteile else 0.0, k["groesste"]), "text": max(einzel, key=lambda p: p["wert_chf"])["name"] if einzel else ""},
        {"id": "top3", "name": "Drei grösste Einzelpositionen", "wert": sum(anteile[:3]), "einheit": "anteil", "grenzen": k["top3"], "ampel": stufe(sum(anteile[:3]), k["top3"]), "text": ""},
        {"id": "eff_n", "name": "Wirksame Zahl Einzeltitel", "wert": eff_n, "einheit": "zahl", "grenzen": k["eff_n"], "ampel": stufe(eff_n, k["eff_n"], False) if anteile else AMPEL[0],
         "text": f"{len(einzel)} Titel gehalten"},
        {"id": "thema", "name": "Grösstes Thema", "wert": thema_max[1], "einheit": "anteil", "grenzen": k["thema"], "ampel": stufe(thema_max[1], k["thema"]), "text": thema_max[0]},
        {"id": "titel_je_thema", "name": "Titel im selben Trend", "wert": zahl_max[1], "einheit": "zahl", "grenzen": k["titel_je_thema"],
         "ampel": AMPEL[2] if zahl_max[1] > k["titel_je_thema"][1] else AMPEL[1] if zahl_max[1] > k["titel_je_thema"][0] else AMPEL[0],
         "text": f"{zahl_max[0]}: Regel höchstens {k['titel_je_thema'][0]} Titel pro Trend" if zahl_max[0] else ""},
        {"id": "cluster", "name": "Grösster Gleichlauf-Cluster", "wert": groesster_cluster, "einheit": "anteil", "grenzen": k["cluster"], "ampel": stufe(groesster_cluster, k["cluster"]),
         "text": "Titel, die sich im Schnitt stark gleich bewegen"},
        {"id": "hebel", "name": "Brutto-Engagement inkl. Hebel", "wert": brutto, "einheit": "faktor", "grenzen": k["hebel"], "ampel": stufe(brutto, k["hebel"]),
         "text": "Engagement im Verhältnis zum Depotwert; Hebel-ETF und CFDs voll gezählt"},
        {"id": "cfd", "name": "CFD-Engagement", "wert": cfd, "einheit": "anteil", "grenzen": k["cfd"], "ampel": stufe(cfd, k["cfd"]), "text": "soll auf null"},
        {"id": "fremdwaehrung", "name": "Fremdwährungs-Engagement", "wert": fremd, "einheit": "anteil", "grenzen": k["fremdwaehrung"], "ampel": stufe(fremd, k["fremdwaehrung"]), "text": ""},
    ]
    rang = max((AMPEL.index(p["ampel"]) for p in punkte), default=0)
    return {"ampel": AMPEL[rang], "punkte": punkte, "themen": dict(sorted(themen.items(), key=lambda kv: -kv[1])), "titel_je_thema": zahl,
            "rot": [p["name"] for p in punkte if p["ampel"] == "rot"], "gelb": [p["name"] for p in punkte if p["ampel"] == "gelb"]}
