"""Trend-Recherche: Themen-Landkarte mit Stärke, Reife, Treibern, Wertschöpfungskette und Belegen.
Quellen der Landkarte, in dieser Reihenfolge: Themen des Radars (data.json), Themenvorschläge des Scouts (scout.json),
der Katalog im Repo (trends.json: Kette, Treiber, erste Belege) und die Recherche des Laufs (radar_pro_recherche.json).
Stärke und Reife rechnet der Code aus Kursdaten und Kennzahlen; Texte und Belege liefert die Recherche."""
import json
import re
from pathlib import Path
from .basis import klemm, median, mittel, schluessel, kennung, zahl

KATALOG = Path(__file__).resolve().parent.parent / "trends.json"
REIFE = ("früh", "Aufbau", "reif", "überhitzt", "abkühlend")


def katalog_laden(pfad=KATALOG):
    try:
        return json.loads(Path(pfad).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {"trends": [], "methodik": []}


def titel_pool(data, trichter=None):
    """Alle Titel mit Kursdaten, die das Gedächtnis kennt: Radar-Themen, Trichter (beste und knapp), Entdecker, Depot."""
    pool = {}

    def rein(x, quelle, **mehr):
        if not isinstance(x, dict) or not x.get("sym"):
            return
        t = pool.setdefault(x["sym"], {"sym": x["sym"], "quellen": []})
        for k in ("name", "cur", "kurs", "mom", "r6m", "r1m", "rwoche", "vol", "vom_hoch", "sektor", "land", "punkte", "teile",
                  "gruende", "rev", "ueberraschung", "umsatz_wachstum", "kgv_erwartet", "zahlen_naechste", "spark"):
            if x.get(k) is not None and t.get(k) is None:
                t[k] = x[k]
        if quelle not in t["quellen"]:
            t["quellen"].append(quelle)
        t.update(mehr)

    for x in ((trichter or {}).get("top") or []):
        rein(x, "Trichter", trichter_stufe="beste zehn")
    for x in ((trichter or {}).get("knapp") or []):
        rein(x, "Trichter", trichter_stufe="knapp dahinter")
    for th in (data or {}).get("themen") or []:
        for x in th.get("titel") or []:
            rein(x, "Radar")
    for x in (((data or {}).get("entdecker") or {}).get("treffer") or []):
        rein(x, "Entdecker")
    for x in (((data or {}).get("depot") or {}).get("positionen") or []):
        rein(x, "Depot")
    return pool


def staerke(titel, markt_mom=0.0, kennzahlen=None):
    """Stärke 0 bis 100: Vorsprung zum Weltindex (40 %), Breite (30 %), letzter Monat (15 %), Gewinnrevisionen (15 %)."""
    kennzahlen = kennzahlen or {}
    mom = median([zahl(t.get("mom")) for t in titel])
    teile, gewichte = {}, {"vorsprung": 0.40, "breite": 0.30, "monat": 0.15, "revision": 0.15}
    if mom is not None:
        teile["vorsprung"] = klemm((mom - (markt_mom or 0.0)) / 0.6)
    gemessen = [t for t in titel if zahl(t.get("vom_hoch")) is not None]
    if gemessen:
        gut = [t for t in gemessen if t["vom_hoch"] >= -0.15 and (zahl(t.get("r6m")) is None or t["r6m"] > 0)]
        teile["breite"] = 2 * len(gut) / len(gemessen) - 1
    r1m = median([zahl(t.get("r1m")) for t in titel])
    if r1m is not None:
        teile["monat"] = klemm(r1m / 0.10)
    rev = mittel([zahl((kennzahlen.get(t["sym"]) or {}).get("rev90"), zahl(t.get("rev"))) for t in titel])
    if rev is not None:
        teile["revision"] = klemm(rev / 0.15)
    if not teile:
        return None, {}
    note = sum(gewichte[k] * v for k, v in teile.items()) / sum(gewichte[k] for k in teile)
    return round(50 + 50 * note), {k: round(v, 2) for k, v in teile.items()}


def reife(titel, markt_mom=0.0, hype=None):
    """Reife eines Trends aus dem Kursbild. Reihenfolge der Prüfung: abkühlend, überhitzt, reif, früh, sonst Aufbau."""
    mom, r6m = median([zahl(t.get("mom")) for t in titel]), median([zahl(t.get("r6m")) for t in titel])
    hoch, vol = median([zahl(t.get("vom_hoch")) for t in titel]), median([zahl(t.get("vol")) for t in titel])
    if mom is None:
        return {"stufe": None, "text": "keine Kursdaten"}
    rel = mom - (markt_mom or 0.0)
    if (hoch is not None and hoch < -0.20) or (mom > 0.20 and r6m is not None and r6m < 0):
        return {"stufe": "abkühlend", "text": f"Titel im Mittel {abs(hoch or 0) * 100:.0f} % unter dem Jahreshoch"
                + (", die letzten sechs Monate im Minus" if r6m is not None and r6m < 0 else "")}
    if mom > 1.0 or hype == "hoch" or (vol is not None and vol > 0.6 and mom > 0.6):
        return {"stufe": "überhitzt", "text": f"Kurse {mom * 100:+.0f} % in zwölf Monaten"
                + (", hohe Aufmerksamkeit" if hype == "hoch" else "") + ": viel ist eingepreist"}
    if rel > 0.40 and r6m is not None and r6m < 0.35 * mom:
        return {"stufe": "reif", "text": f"grosser Vorsprung ({rel * 100:+.0f} Punkte zum Weltindex), aber das Tempo lässt nach "
                f"({r6m * 100:+.0f} % in sechs Monaten)"}
    if rel <= 0.25 and r6m is not None and r6m > 0 and r6m >= 0.6 * max(mom, 0.01):
        return {"stufe": "früh", "text": f"der Anstieg ist jung: {r6m * 100:+.0f} % der {mom * 100:+.0f} % fielen in die letzten sechs Monate"}
    return {"stufe": "Aufbau", "text": f"Kurse {mom * 100:+.0f} % in zwölf Monaten, {rel * 100:+.0f} Punkte zum Weltindex"}


def _liste(x):
    if isinstance(x, list):
        return [str(v).strip() for v in x if str(v).strip()]
    return [s.strip() for s in str(x or "").replace(";", ",").split(",") if s.strip()]


def _beleg(b):
    """Ein Beleg zählt nur mit Quelle und Datum."""
    if not isinstance(b, dict) or not b.get("text") or not (b.get("quelle") or b.get("url")) or not b.get("datum"):
        return None
    return {"text": str(b["text"]), "quelle": str(b.get("quelle") or b.get("url")), "url": b.get("url"), "datum": str(b["datum"])}


def landkarte(data, scout=None, katalog=None, recherche=None, trichter=None, steckbriefe=None):
    """Baut die Themen-Landkarte. Rückgabe: (Liste der Trends, Titel-Pool)."""
    data, katalog, recherche = data or {}, katalog or {"trends": []}, recherche or {}
    pool = titel_pool(data, trichter)
    kz, markt = data.get("kennzahlen") or {}, zahl(data.get("markt_mom"), 0.0)
    depot = {p["sym"] for p in ((data.get("depot") or {}).get("positionen") or []) if p.get("sym") and not p.get("cfd")}
    trends = {}

    def trend(name, quelle):
        name = re.sub(r"\s*\([^)]*\)", "", str(name or "")).strip() or str(name or "")   # «Thema (Kürzel)» ist dasselbe Thema
        k = schluessel(name)
        for t in trends.values():
            gleich = min(len(k), len(t["_k"])) >= 12 and (k.startswith(t["_k"]) or t["_k"].startswith(k))
            if k == t["_k"] or k in t["_aliase"] or gleich:
                if quelle not in t["quellen"]:
                    t["quellen"].append(quelle)
                return t
        t = trends[k] = {"_k": k, "_aliase": set(), "id": kennung(name), "name": name, "quellen": [quelle], "treiber": [], "kette": [],
                         "belege": [], "aussenrisiken": [], "titel": {}, "hype": None, "sektoren": [], "schluesselfrage": None, "risiko": None}
        return t

    def titel(t, sym, name=None, rolle=None, zuordnung="Radar"):
        if not sym:
            return
        e = t["titel"].setdefault(sym, {"sym": sym, "name": name or (pool.get(sym) or {}).get("name") or sym, "rolle": None, "zuordnung": zuordnung})
        if rolle and not e["rolle"]:
            e["rolle"] = rolle
        if name and e["name"] == sym:
            e["name"] = name

    # 1) Katalog zuerst: er legt Namen, Aliase, Kette und Sektoren fest
    for k in katalog.get("trends") or []:
        t = trend(k["name"], "Katalog")
        t["id"] = k.get("id") or t["id"]
        t["_aliase"] |= {schluessel(a) for a in k.get("aliase") or []}
        t["treiber"] += _liste(k.get("treiber"))
        t["kette"] = [dict(s) for s in k.get("kette") or []]
        t["sektoren"] = list(k.get("sektoren") or [])
        t["belege"] += [b for b in map(_beleg, k.get("belege") or []) if b]
        t["aussenrisiken"] += [dict(r) for r in k.get("aussenrisiken") or []]
    # 2) Themen des Radars
    for th in data.get("themen") or []:
        t = trend(th.get("name"), "Radar")
        t["treiber"] += [x for x in _liste(th.get("treiber")) if x not in t["treiber"]]
        t["hype"] = th.get("hype") or t["hype"]
        t["rueckenwind"] = th.get("rueckenwind")
        for x in th.get("titel") or []:
            titel(t, x.get("sym"), x.get("name"))
    # 3) Vorschläge des Scouts: Rollen in der Kette, Schlüsselfrage, Quellen
    for s in scout or []:
        t = trend(str(s.get("thema") or "").split(":")[0], "Scout")
        t["treiber"] += [x for x in _liste(s.get("treiber")) if x not in t["treiber"]]
        t["hype"] = s.get("hype") or t["hype"]
        t["schluesselfrage"], t["risiko"] = s.get("schluesselfrage"), s.get("risiko")
        t["warum_jetzt"] = s.get("warum_jetzt")
        for x in s.get("titel") or []:
            titel(t, x.get("sym"), x.get("name"), x.get("rolle"), "Scout")
        for q in s.get("quellen") or []:   # Scout-Quellen tragen das Datum im Titel; ohne Datum sind sie nur Verweis, kein Beleg
            t.setdefault("verweise", []).append({"titel": q.get("titel"), "url": q.get("url")})
    # 4) Recherche des Laufs: Belege, Kette, Treiber, Aussenrisiken, Rollen
    for r in recherche.get("trends") or []:
        t = trend(r.get("name") or r.get("id"), "Recherche")
        t["treiber"] += [x for x in _liste(r.get("treiber")) if x not in t["treiber"]]
        if r.get("kette"):
            t["kette"] = [dict(s) for s in r["kette"]]
        t["belege"] = [b for b in map(_beleg, r.get("belege") or []) if b] + t["belege"]
        t["aussenrisiken"] = [dict(x) for x in r.get("aussenrisiken") or []] + t["aussenrisiken"]
        for x in r.get("titel") or []:
            titel(t, x.get("sym"), x.get("name"), x.get("rolle"), "Recherche")
    # 5) Steckbriefe: Thema eines Titels und seine Aussenrisiken gelten auch für den Trend
    for b in steckbriefe or []:
        if not b.get("sym") or not b.get("thema"):
            continue
        t = trend(b["thema"], "Steckbrief")
        titel(t, b["sym"], b.get("name"), None, "Steckbrief")
        for r in b.get("aussenrisiken") or []:
            if (r.get("pm") or {}).get("slug") and not any((x.get("pm") or {}).get("slug") == r["pm"]["slug"] for x in t["aussenrisiken"]):
                t["aussenrisiken"].append({**r, "aus_steckbrief": b["sym"]})
    # 6) Titel aus Trichter und Entdecker über ihren Sektor zuordnen (schwächste Zuordnung, wird angezeigt)
    for sym, x in pool.items():
        if any(sym in t["titel"] for t in trends.values()) or not x.get("sektor"):
            continue
        for t in trends.values():
            if x["sektor"] in t["sektoren"]:
                titel(t, sym, x.get("name"), None, "Sektor")

    out = []
    for t in trends.values():
        daten = [pool[s] for s in t["titel"] if s in pool]
        st, teile = staerke(daten, markt, kz)
        for s in t["kette"]:   # Titel mit Rolle der passenden Stufe zuordnen, wenn die Recherche die Stufe nennt
            s.setdefault("titel", [])
        gesehen, belege = set(), []
        for b in sorted(t["belege"], key=lambda b: b["datum"], reverse=True):
            if (b["text"], b["datum"]) not in gesehen:
                gesehen.add((b["text"], b["datum"]))
                belege.append(b)
        out.append({"id": t["id"], "name": t["name"], "quellen": t["quellen"], "staerke": st, "staerke_teile": teile,
                    "reife": reife(daten, markt, t["hype"]), "hype": t["hype"], "rueckenwind": t.get("rueckenwind"),
                    "mom": median([zahl(x.get("mom")) for x in daten]), "r6m": median([zahl(x.get("r6m")) for x in daten]),
                    "treiber": t["treiber"], "kette": t["kette"], "belege": belege[:12], "verweise": (t.get("verweise") or [])[:8],
                    "schluesselfrage": t["schluesselfrage"], "risiko": t["risiko"], "warum_jetzt": t.get("warum_jetzt"),
                    "aussenrisiken": t["aussenrisiken"], "titel": list(t["titel"].values()), "n_titel": len(t["titel"]),
                    "n_mit_daten": len(daten), "im_depot": sorted(s for s in t["titel"] if s in depot),
                    "beleg_stand": belege[0]["datum"] if belege else None})
    out.sort(key=lambda t: (-(t["staerke"] if t["staerke"] is not None else -1), t["name"]))
    return out, pool
