"""Kursbild: die Zahlen zu einem Instrument, die die Redaktion zitieren darf – aus dem Archiv gerechnet, nie geschätzt.
Jede Zahl trägt einen Datenbeleg [D:KURS:SYMBOL:DATUM], den die Prüfung gegen dieselben Kurse nachrechnet."""
from __future__ import annotations

import datetime as dt

from . import boersen
from .kurse import index_am, leer, zahl

WOCHENTAG = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]


def reihe_aus_antwort(symbol: str, a: dict) -> dict:
    """Antwort von /kurse (Edge Function) → Reihe."""
    r = leer(symbol)
    r["waehrung"], r["name"], r["art"], r["boerse"] = a.get("waehrung"), a.get("name"), a.get("art"), a.get("boerse")
    r["kurzname"] = a.get("kurzname")
    for z in a.get("zeilen") or []:
        if z.get("c") is None:
            continue
        r["d"].append(str(z["d"])[:10])
        r["o"].append(z.get("o"))
        r["h"].append(z.get("h"))
        r["l"].append(z.get("l"))
        r["c"].append(float(z["c"]))
        r["v"].append(z.get("v"))
        r["div"].append(float(z.get("div") or 0))
    return r


def veraenderung(r: dict, tage: int):
    if not r["d"]:
        return None
    ziel = (dt.date.fromisoformat(r["d"][-1]) - dt.timedelta(days=tage)).isoformat()
    i = index_am(r, ziel)
    if i < 0:
        return None
    return r["c"][-1] / r["c"][i] - 1


def bild(r: dict, umsatz_chf=None, auffaellig=None) -> dict:
    if not r["d"]:
        return {"symbol": r["symbol"], "leer": True}
    letzte_252 = r["c"][-252:]
    h, t = max(letzte_252), min(letzte_252)
    ok, grund = boersen.handelbar(r["symbol"], umsatz_chf)
    jahr = r["d"][-1][:4]
    i_jahr = index_am(r, f"{int(jahr) - 1}-12-31")
    return {"symbol": r["symbol"], "name": r.get("name"), "kurzname": r.get("kurzname"), "art": r.get("art"),
            "waehrung": r.get("waehrung"), "boerse": r.get("boerse"),
            "datum": r["d"][-1], "schluss": r["c"][-1], "beleg": f"D:KURS:{r['symbol']}:{r['d'][-1]}",
            "w1": veraenderung(r, 7), "m1": veraenderung(r, 30), "m3": veraenderung(r, 91), "m12": veraenderung(r, 365),
            "seit_jahresbeginn": (r["c"][-1] / r["c"][i_jahr] - 1) if i_jahr >= 0 else None,
            "hoch_52w": h, "tief_52w": t, "abstand_hoch": r["c"][-1] / h - 1,
            "umsatz_chf": umsatz_chf, "handelbar": ok, "handelbar_grund": grund,
            "auffaellig": auffaellig or {}, "tage": len(r["d"])}


def _p(x):
    return "–" if x is None else f"{x * 100:+.1f} %"


def tag_text(datum: str) -> str:
    """2026-12-10 → «Do 10.12.2026»."""
    d = dt.date.fromisoformat(datum[:10])
    return f"{WOCHENTAG[d.weekday()]} {d.day:02d}.{d.month:02d}.{d.year}"


def iso_mit_tag(datum) -> str:
    """2026-12-10 → «2026-12-10 (Do)»: das Datum für den Beleg, der Wochentag für den Menschen."""
    if not datum:
        return "–"
    d = dt.date.fromisoformat(str(datum)[:10])
    return f"{d.isoformat()} ({WOCHENTAG[d.weekday()]})"


def papier(b: dict) -> str:
    """Welches Papier genau: Name, Kurzbezeichnung der Börse, Gattung, Börsenplatz, Währung.
    Bei Firmen mit mehreren Titeln (Roche: RO.SW «ROCHE I», ROP.SW «ROCHE PS») unterscheidet nur die Kurzbezeichnung."""
    teile = [b.get("name") or ""]
    kn = (b.get("kurzname") or "").strip()
    if kn and kn.lower() != (b.get("name") or "").strip().lower():
        teile.append(f"Kurzbezeichnung «{kn}»")
    teile += [x for x in (b.get("art"), b.get("boerse"), b.get("waehrung")) if x]
    return " · ".join(t for t in teile if t)


def text(b: dict) -> str:
    if b.get("leer"):
        return f"### {b['symbol']}\nKeine Kurse im Archiv und keine bei Yahoo. Nicht handelbar im Sinne des Statuts.\n"
    um = "unbekannt" if b["umsatz_chf"] is None else f"{b['umsatz_chf'] / 1e6:.1f} Mio CHF"
    af = b.get("auffaellig") or {}
    zq = ("plausibel" if not af else "auffällig, nicht als Beleg zitieren: "
          + ", ".join(f"{tag_text(d)} ({GRUND.get(g, g)})" for d, g in sorted(af.items())[-5:]))
    return (f"### {b['symbol']} – {papier(b)}\n"
            f"Schlusskurs {zahl(b['schluss'])} {b['waehrung'] or ''} vom {tag_text(b['datum'])} [{b['beleg']}]\n"
            f"1 Woche {_p(b['w1'])} · 1 Monat {_p(b['m1'])} · 3 Monate {_p(b['m3'])} · 12 Monate {_p(b['m12'])} · "
            f"seit Jahresbeginn {_p(b['seit_jahresbeginn'])}\n"
            f"52 Wochen: Hoch {zahl(b['hoch_52w'])}, Tief {zahl(b['tief_52w'])}, Abstand zum Hoch {_p(b['abstand_hoch'])}\n"
            f"Umsatz (Median 20 Tage): {um} · handelbar: {'ja' if b['handelbar'] else 'nein – ' + b['handelbar_grund']} · {zq}\n")


GRUND = {"sprung": "Sprung über 20 % ohne Split", "kerze": "Hoch/Tief passt nicht zum Schluss", "luecke": "Lücke im Verlauf"}

HINWEIS = ("Alle Kurse sind Schlusskurse abgeschlossener Handelstage. Ein Tag, an dem die Börse noch handelt, fehlt "
           "absichtlich; der letzte Schlusskurs steht mit Wochentag und Datum dabei. Bei Firmen mit mehreren Titeln "
           "zählt die Kurzbezeichnung (z. B. RO.SW «ROCHE I» = Inhaberaktie, ROP.SW «ROCHE PS» = Genussschein).")


def holen(rolle: str, symbole: list[str], ordner, tage: int = 400) -> dict:
    """Kursbilder über die Edge Function holen (Archiv, sonst Yahoo), Umsatz in CHF rechnen, in ordner/kurse/ ablegen."""
    import json
    from pathlib import Path

    from . import netz
    from .kurse import devisen_symbol, umsatz_median
    ordner = Path(ordner)
    syms = list(dict.fromkeys(s.strip() for s in symbole if s.strip()))
    alle = {}
    for i in range(0, len(syms), 10):
        alle.update(netz.get(rolle, "kurse", symbole=",".join(syms[i:i + 10]), tage=tage))
    fx_sym = sorted({devisen_symbol(v.get("waehrung")) for v in alle.values() if devisen_symbol(v.get("waehrung"))} - set(alle))
    fx = netz.get(rolle, "kurse", symbole=",".join(fx_sym), tage=30) if fx_sym else {}
    bilder = {}
    for s in syms:
        v = alle.get(s) or {}
        r = reihe_aus_antwort(s, v)
        fs = devisen_symbol(r.get("waehrung"))
        kurs_fx = 1.0
        if fs:
            fz = [z for z in ((fx.get(fs) or alle.get(fs) or {}).get("zeilen") or []) if z.get("c")]
            kurs_fx = float(fz[-1]["c"]) if fz else None
        um = umsatz_median(r, kurs_fx) if kurs_fx else None
        af = {str(z["d"])[:10]: z["p"] for z in (v.get("zeilen") or []) if z.get("p")}
        b = bild(r, um, af)
        b["_tage"] = r["d"][-60:]
        (ordner / "kurse").mkdir(parents=True, exist_ok=True)
        (ordner / "kurse" / f"{s}.json").write_text(json.dumps({"bild": b, "zeilen": (v.get("zeilen") or [])[-400:]}, ensure_ascii=False),
                                                    encoding="utf-8")
        bilder[s] = b
        if v.get("unbekannt"):
            print(f"Achtung: keine Kurse für {s}. {v.get('hinweis') or ''}", flush=True)
        elif v.get("hinweis"):
            print(f"Hinweis zu {s}: {v['hinweis']}", flush=True)
        print(text(b))
    texte = [text(json.loads(p.read_text(encoding="utf-8"))["bild"]) for p in sorted((ordner / "kurse").glob("*.json"))]
    (ordner / "kurse.md").write_text("# Kursbilder (aus dem Archiv gerechnet)\n\n" + HINWEIS + "\n\n" + "\n".join(texte), encoding="utf-8")
    return bilder


def suchen(rolle: str, begriff: str) -> list[dict]:
    """Gültige Yahoo-Symbole zu einem Firmen- oder Fondsnamen (Symbole ändern sich, z. B. nach Umbenennungen)."""
    from . import netz
    r = netz.get(rolle, "suche", q=begriff)
    treffer = r.get("treffer") or []
    for t in treffer:
        print(f"{t.get('symbol'):<14} {str(t.get('art') or ''):<10} {str(t.get('boerse') or ''):<12} {t.get('name') or ''}")
    if not treffer:
        print(r.get("hinweis") or "keine Treffer")
    return treffer
