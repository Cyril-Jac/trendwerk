"""Prognosemärkte lesen (Polymarket gamma-api, nur lesen, keine Wetten, kein Konto).
Verknüpfte Märkte werden über ihren Slug geholt (eindeutig). Die Suche liefert nur Vorschläge für die Recherche, sie verknüpft nichts selbst."""
import json
import time

API = "https://gamma-api.polymarket.com"
KOPF = {"User-Agent": "trendwerk-radar (read-only)", "Accept": "application/json"}


def ja_preis(m):
    try:
        preise = json.loads(m.get("outcomePrices") or "[]")
        namen = [str(n).lower() for n in json.loads(m.get("outcomes") or '["Yes","No"]')]
        return round(float(preise[namen.index("yes") if "yes" in namen else 0]), 4)
    except (ValueError, TypeError, IndexError):
        return None


def _zahl(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def markt_form(m, stand):
    return {"frage": m.get("question"), "ja": ja_preis(m), "ende": str(m.get("endDate") or "")[:10], "geschlossen": bool(m.get("closed")),
            "liquiditaet_usd": round(_zahl(m.get("liquidityNum") or m.get("liquidity"))), "volumen_usd": round(_zahl(m.get("volumeNum") or m.get("volume"))),
            "stand": stand}


def slugs_aus(trends, steckbriefe=None):
    out = set()
    for quelle in [t.get("aussenrisiken") or [] for t in trends or []] + [b.get("aussenrisiken") or [] for b in steckbriefe or []]:
        for r in quelle:
            s = (r.get("pm") or {}).get("slug") or r.get("slug")
            if s:
                out.add(s)
    return sorted(out)


def holen(slugs, stand, hole=None, pause=0.4):
    """Märkte je Slug. hole(pfad, params) → JSON oder None; Standard ist requests. Fehler führen zu einem fehlenden Eintrag, nie zu einem Abbruch."""
    if hole is None:
        import requests

        def hole(pfad, params):
            for versuch in range(3):
                try:
                    r = requests.get(API + pfad, params=params, headers=KOPF, timeout=30)
                    if r.ok:
                        return r.json()
                except requests.RequestException:
                    pass
                time.sleep(2 * (versuch + 1))
            return None
    out, fehlt = {}, []
    for s in slugs:
        d = hole("/markets", {"slug": s})
        m = d[0] if isinstance(d, list) and d else None
        if m and ja_preis(m) is not None:
            out[s] = markt_form(m, stand)
        else:
            fehlt.append(s)
        if pause:
            time.sleep(pause)
    return out, fehlt


def aus_gedaechtnis(data):
    """Notlösung ohne Netz: letzter Marktstand aus data.json → pm_wirkung (vom Tageslauf geschrieben)."""
    out = {}
    for w in ((data or {}).get("pm_wirkung") or {}).values():
        for t in (w or {}).get("teile") or []:
            if t.get("slug") and t.get("markt_jetzt") is not None:
                out[t["slug"]] = {"frage": t.get("frage"), "ja": t["markt_jetzt"], "ende": t.get("ende"), "geschlossen": False,
                                  "liquiditaet_usd": None, "stand": (data or {}).get("stand")}
    return out


def vorschlaege(suchen, stand, hole, min_liq=10000, je=3):
    """Märkte zu Suchbegriffen als Vorschlag für die Recherche (wird nie automatisch mit einem Risiko verknüpft)."""
    out = []
    for q in suchen:
        d = hole("/public-search", {"q": q}) or {}
        kand = []
        for e in d.get("events") or []:
            for m in e.get("markets") or []:
                if e.get("closed") or m.get("closed") or m.get("active") is False or ja_preis(m) is None:
                    continue
                f = markt_form(m, stand)
                if f["liquiditaet_usd"] >= min_liq:
                    kand.append({"suche": q, "slug": m.get("slug"), **f})
        out += sorted(kand, key=lambda k: -k["volumen_usd"])[:je]
    return out
