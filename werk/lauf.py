"""Werk-Lauf in GitHub Actions (Rolle «werk», Laufschlüssel per OIDC in TW_WK). Ohne KI, täglich nach US-Börsenschluss.

    python -m werk.lauf markt   Kurse holen und auf Plausibilität prüfen, Calls und Anfragen ehrlich ausführen und bewerten, Zeugnisse,
                                Anlässe für Eilmeldungen, Marktbild, Kostenmodell, Datenqualität
    python -m werk.lauf depot   Depot-Sicht: Aufteilung, Schattendepots, «du gegen den Autor»
    python -m werk.lauf daten   Datenfakten: FRED, SEC EDGAR (Insider) für offene US-Calls, Polymarket
    python -m werk.lauf alles   alles nacheinander

Im Protokoll stehen nur Zahlen ohne Bezug (öffentliches Repo), nie Symbole, Namen oder Beträge."""
from __future__ import annotations

import datetime as dt
import os
import statistics
import sys
import time
from zoneinfo import ZoneInfo

from . import ausfuehrung, bewertung, boersen, depot, kosten, netz, quellen
from .kurse import (KERN, KONTEXT, WELT, aus_zeilen, devisen_symbol, ezb, ezb_chf, ezb_einsetzen, index_am, massive_einsetzen,
                    massive_tag, plausibel, umsatz_median, us_titel, yahoo, zahl, zeilen as kurs_zeilen)

FX_IMMER = ["EURCHF=X", "USDCHF=X", "GBPCHF=X"]


def heute() -> str:
    return dt.datetime.now(ZoneInfo("Europe/Zurich")).date().isoformat()


def log(text):
    print(text, flush=True)


# ------------------------------------------------------------------ Kurse
_SCHLUESSEL: dict | None = None
DEPOT_JAHRE = 5   # so weit zurück holt das Werk Kurse für Depotpositionen
MASSIVE_TAGE = 5  # so viele jüngste Handelstage kommen für US-Titel von Massive (5 Aufrufe pro Minute gratis)


def quellen_schluessel() -> dict:
    """Schlüssel der Kursquellen: zuerst aus der Umgebung (GitHub-Secret), sonst die von Cyril in der App (Betrieb)
    hinterlegten, die nur der Werk-Lauf über die Edge Function lesen darf. Einmal je Lauf; ohne Antwort einfach ohne."""
    global _SCHLUESSEL
    if _SCHLUESSEL is None:
        env = {k: os.environ.get(k) or None for k in ("MASSIVE_APIKEY", "SEC_KONTAKT")}
        if not (env["MASSIVE_APIKEY"] and env["SEC_KONTAKT"]):
            try:
                s = netz.get("werk", "schluessel")
                env["MASSIVE_APIKEY"] = env["MASSIVE_APIKEY"] or s.get("massive")
                env["SEC_KONTAKT"] = env["SEC_KONTAKT"] or s.get("sec")
            except Exception as e:
                log(f"Schlüssel der Kursquellen nicht lesbar ({type(e).__name__}); weiter ohne")
        _SCHLUESSEL = {k: v for k, v in env.items() if v}
        log("Quellen mit Schlüssel: " + (", ".join(k.split("_")[0].title() for k in _SCHLUESSEL) or "keine"))
    return _SCHLUESSEL


def heute_new_york() -> dt.date:
    from zoneinfo import ZoneInfo
    return dt.datetime.now(ZoneInfo("America/New_York")).date()


def letzte_werktage(bis: dt.date, n: int) -> list[str]:
    """Die n letzten Wochentage vor «bis» (US-Feiertage fallen bei Massive einfach leer aus)."""
    aus, d = [], bis
    while len(aus) < n:
        d -= dt.timedelta(days=1)
        if d.weekday() < 5:
            aus.append(d.isoformat())
    return sorted(aus)


class Kurse:
    """Kursmodell (Statut 0.10): je Markt eine Quelle. US-Titel: Massive für die jüngsten Handelstage, Yahoo für den
    Verlauf davor und die Dividenden. Devisen → CHF: EZB-Referenzkurse, Yahoo nur für Tage ohne EZB-Kurs. Übrige: Yahoo.
    Jede Reihe wird in sich geprüft (kurse.plausibel); auffällige Tage stehen mit Grund im Archiv. Fehlt eine Quelle,
    läuft das Werk mit dem Archiv weiter; korrigiert wird dann von Hand."""

    def __init__(self, abdeckung: dict):
        import requests
        self.s = requests.Session()
        self.reihen: dict = {}
        self.pruefung: dict = {}
        self.abdeckung = dict(abdeckung or {})
        self.fehlt: set = set()
        self.zu_schreiben: list = []
        self.ezb_kurse: dict | None = None
        self.massive: dict[str, dict] | None = None
        self.quellen = {"massive": {"tage": 0, "titel": 0, "status": "nicht_gebraucht"},
                        "ezb": {"reihen": 0, "status": "nicht_gebraucht"}, "yahoo": {"reihen": 0, "status": "nicht_gebraucht"}}

    def _ezb(self, s: str) -> dict | None:
        if self.ezb_kurse is None:
            seit = (dt.date.today() - dt.timedelta(days=round(365.25 * DEPOT_JAHRE) + 10)).isoformat()
            self.ezb_kurse, grund = ezb(["EUR", "USD", "GBP", "JPY", "HKD", "SEK", "NOK", "DKK", "CAD", "AUD"], seit, sitzung=self.s)
            self.quellen["ezb"]["status"] = "ok" if self.ezb_kurse else grund
            if grund != "ok":
                log(f"EZB: {grund}")
        if not self.ezb_kurse:
            return None
        r = ezb_chf(self.ezb_kurse, s[:3])
        return r if r["d"] else None

    def _massive(self) -> dict[str, dict]:
        """Die jüngsten Handelstage aller US-Titel, je Tag ein Aufruf (einmal je Lauf)."""
        if self.massive is None:
            self.massive = {}
            schl = quellen_schluessel().get("MASSIVE_APIKEY")
            if not schl:
                self.quellen["massive"]["status"] = "schluessel_fehlt"
                return self.massive
            # Die Gratis-Stufe liefert den laufenden Tag (New Yorker Datum) erst nach Mitternacht New York, davor 403
            # (geprüft 21./22.12.2026): darum nur abgeschlossene Tage; den jüngsten holt der nächste Lauf, bis dahin gilt Yahoo
            for i, tag in enumerate(letzte_werktage(heute_new_york(), MASSIVE_TAGE)):
                if i:
                    time.sleep(13)   # Gratis-Stufe: 5 Aufrufe pro Minute
                k, grund = massive_tag(tag, schl, sitzung=self.s)
                if k:
                    self.massive[tag] = k
                elif grund not in ("leer",):
                    self.quellen["massive"]["grund"] = grund
            self.quellen["massive"]["tage"] = len(self.massive)
            self.quellen["massive"]["status"] = "ok" if self.massive else self.quellen["massive"].get("grund", "leer")
        return self.massive

    def quellen_stand(self) -> dict:
        return {k: dict(v) for k, v in self.quellen.items()}

    def auffaellig(self, tage: int = 10) -> list[dict]:
        """Auffällige Tage der letzten «tage» Kalendertage (Plausibilitätsprüfung), für Betrieb und Lage."""
        grenze = (dt.date.today() - dt.timedelta(days=tage)).isoformat()
        aus = [{"symbol": s, "datum": d, "grund": g} for s, p in self.pruefung.items() for d, g in p.items() if d >= grenze]
        return sorted(aus, key=lambda x: (x["datum"], x["symbol"]), reverse=True)[:20]

    def holen(self, symbole, pruefen: set | None = None, tage: int = 800):
        for s in sorted(set(symbole) - set(self.reihen)):
            r = yahoo(s, tage=tage, sitzung=self.s)
            time.sleep(0.25)
            if not r:
                self.fehlt.add(s)
                continue
            self.quellen["yahoo"]["reihen"] += 1
            self.quellen["yahoo"]["status"] = "ok"
            if s.endswith("CHF=X"):
                if ezb_einsetzen(r, self._ezb(s)):
                    self.quellen["ezb"]["reihen"] += 1
            elif us_titel(s):
                if massive_einsetzen(r, self._massive()):
                    self.quellen["massive"]["titel"] += 1
            p = plausibel(r)
            self.reihen[s], self.pruefung[s] = r, p
            neu = s not in self.abdeckung
            zz = kurs_zeilen(r, p)
            self.zu_schreiben += zz if neu else zz[-40:]
            self.abdeckung[s] = r["d"][0] if neu else min(self.abdeckung[s], r["d"][0])

    def tief(self, symbole, jahre: int = 5) -> int:
        """Ältere Kurse für die Depotpositionen: einmal bis «jahre» zurück ins Archiv, damit lang gehaltene Titel
        Kontext vor dem Kauf haben. Nur Tage vor dem bisherigen Archivbeginn werden geschrieben; danach nichts mehr."""
        ziel = dt.date.today() - dt.timedelta(days=round(365.25 * jahre))
        n = 0
        for s in sorted(set(symbole)):
            ab = self.abdeckung.get(s)
            if ab and dt.date.fromisoformat(ab[:10]) <= ziel + dt.timedelta(days=14):
                continue
            r = yahoo(s, tage=(dt.date.today() - ziel).days + 5, sitzung=self.s)
            time.sleep(0.25)
            if not r or (ab and r["d"][0] >= ab[:10]):
                continue
            alt = [z for z in kurs_zeilen(r) if not ab or z["datum"] < ab[:10]]
            self.zu_schreiben += alt
            self.abdeckung[s] = r["d"][0]
            n += len(alt)
        return n

    def archiv_ergaenzen(self):
        """Für Symbole, die Yahoo heute nicht lieferte: Reihe aus dem Archiv."""
        fehl = sorted(self.fehlt)
        for i in range(0, len(fehl), 20):
            z = netz.get("werk", "kurse", symbole=",".join(fehl[i:i + 20]), seit="2023-01-01").get("zeilen") or []
            for s in fehl[i:i + 20]:
                eig = [x for x in z if x["symbol"] == s]
                if eig:
                    self.reihen[s] = aus_zeilen(s, eig)

    def schreiben(self):
        n = 0
        for i in range(0, len(self.zu_schreiben), 4000):
            n += netz.post("werk", "kurse", {"zeilen": self.zu_schreiben[i:i + 4000]}).get("geschrieben", 0)
        self.zu_schreiben = []
        return n


def fx_symbole(waehrungen) -> list[str]:
    return sorted({devisen_symbol(w) for w in waehrungen if devisen_symbol(w)} | set(FX_IMMER))


# ------------------------------------------------------------------ Prognosen
def prognose_aus_call(c: dict) -> dict:
    ev = c.get("ereignisse") or []
    haltungen = [{"zeit": e.get("zeit"), "haltung": (e.get("daten") or {}).get("haltung"), "aenderung": (e.get("daten") or {}).get("aenderung")}
                 for e in ev if e.get("art") == "haltung"]
    urteile = [{"zeit": e.get("zeit"), "ausgabe": e.get("ausgabe_id"), **(e.get("daten") or {})} for e in ev if e.get("art") == "fahrplan"]
    return {**c, "haltungen": haltungen, "fahrplan_urteile": urteile}


def prognose_aus_anfrage(a: dict) -> dict | None:
    p = a.get("prognose") or {}
    if p.get("art") not in ("kauf", "warnung") or not a.get("beantwortet_at"):
        return None
    return {"id": a["id"], "art": p["art"], "symbol": p.get("symbol") or a["symbol"], "name": a.get("name") or a["symbol"],
            "veroeffentlicht_at": a["beantwortet_at"], "ausfuehrung": {"typ": "markt"}, "ausstieg": p.get("ausstieg") or {},
            "horizont_bis": p["horizont_bis"], "haltungen": [], "einsatz": p.get("einsatz") or "normal",
            "ueberzeugung": p.get("ueberzeugung"), "faktenlage": p.get("faktenlage"), "benchmark_welt": WELT,
            "benchmark_thema": p.get("benchmark_thema") or WELT, "fahrplan": p.get("fahrplan") or [], "waehrung": p.get("waehrung")}


VERZICHT_MONATE = 3


def prognose_aus_verzicht(a: dict) -> dict | None:
    """Ausgabe mit «diesmal nichts» und bestem Kandidaten ohne Kauf: der Verzicht wird gemessen wie eine Warnung
    (ab der ersten Eröffnung nach der Veröffentlichung, drei Monate, gegen die Welt). Nie im Zeugnis des Autors."""
    bk = a.get("bester_kandidat") or {}
    if a.get("art") != "ausgabe" or not a.get("diesmal_nichts") or bk.get("kaufen") is not False or not bk.get("symbol") \
            or not a.get("veroeffentlicht_at"):
        return None
    return {"id": f"V-{a['id']}", "art": "verzicht", "symbol": bk["symbol"], "name": bk.get("name") or bk["symbol"],
            "veroeffentlicht_at": a["veroeffentlicht_at"], "ausfuehrung": {"typ": "markt"}, "ausstieg": {},
            "horizont_bis": bewertung.plus_monate(str(a["veroeffentlicht_at"])[:10], VERZICHT_MONATE), "haltungen": [],
            "einsatz": "normal", "benchmark_welt": WELT, "benchmark_thema": None, "fahrplan": [], "waehrung": None,
            "probe": a.get("probe", True), "ausgabe_id": a["id"], "urteil_vorher": bk.get("urteil_vorher")}


def festhalten(c: dict, ausf: dict) -> tuple[dict, list[dict]]:
    """Bereits festgehaltene Ausführungen gelten (keine nachträgliche Korrektur durch geänderte Kurse); neue werden
    festgehalten, sobald ihr Tag abgeschlossen ist."""
    fest = {e["art"]: e for e in c.get("ereignisse") or [] if e.get("art") in ("ausgefuehrt", "nicht_ausgefuehrt", "ausgestiegen", "bedingung_verfallen")}
    if "ausgefuehrt" in fest and ausf.get("einstieg"):
        e = fest["ausgefuehrt"]
        ausf["einstieg"] = {"datum": str(e["datum"]), "kurs": float(e["kurs"]), "art": (e.get("daten") or {}).get("art") or ausf["einstieg"]["art"]}
    if "ausgestiegen" in fest:
        e = fest["ausgestiegen"]
        ausf["ausstieg"] = {"datum": str(e["datum"]), "kurs": float(e["kurs"]), "grund": (e.get("daten") or {}).get("grund"),
                            "zur_eroeffnung": bool((e.get("daten") or {}).get("zur_eroeffnung"))}
        ausf["zustand"] = "geschlossen"
    if "nicht_ausgefuehrt" in fest and not ausf.get("einstieg"):
        ausf["zustand"] = "nicht_ausgefuehrt"
    neu, h = [], heute()
    e = ausf.get("einstieg")
    if e and "ausgefuehrt" not in fest and e["datum"] < h:
        neu.append({"call_id": c["id"], "art": "ausgefuehrt", "datum": e["datum"], "kurs": e["kurs"], "daten": {"art": e.get("art")}})
    a = ausf.get("ausstieg")
    if a and "ausgestiegen" not in fest and a["datum"] < h:
        neu.append({"call_id": c["id"], "art": "ausgestiegen", "datum": a["datum"], "kurs": a["kurs"],
                    "daten": {"grund": a.get("grund"), "zur_eroeffnung": a.get("zur_eroeffnung")}})
    if ausf["zustand"] == "nicht_ausgefuehrt" and "nicht_ausgefuehrt" not in fest:
        neu.append({"call_id": c["id"], "art": "nicht_ausgefuehrt", "datum": (c.get("ausfuehrung") or {}).get("gueltig_bis"), "daten": {}})
    if ausf["zustand"] == "verfallen" and "bedingung_verfallen" not in fest:
        neu.append({"call_id": c["id"], "art": "bedingung_verfallen", "datum": (c.get("ausfuehrung") or {}).get("gueltig_bis"), "daten": {}})
    return ausf, neu


def dividenden_neu(ausf, reihe):
    """Nach dem Festhalten: Dividenden zwischen festgehaltenem Ein- und Ausstieg neu zählen."""
    e = ausf.get("einstieg")
    if not e or not reihe["d"]:
        return
    i = index_am(reihe, e["datum"])
    a = ausf.get("ausstieg")
    j = index_am(reihe, a["datum"]) if a else len(reihe["d"]) - 1
    ausf["dividenden"] = round(sum(x or 0.0 for x in reihe["div"][i + 1:j + 1]), 6)


def anlaesse_fuer(c: dict, st: dict, reihe: dict | None, neu: list[dict], h: str) -> list[dict]:
    aus = []
    z = st.get("zustand")
    if any(x["art"] == "ausgestiegen" for x in neu) or (st.get("ausstieg") and st["ausstieg"]["datum"] >= h):
        a = st.get("ausstieg") or {}
        aus.append({"call": c["id"], "art": "ausstieg", "eilig": True, "text": f"Ausgestiegen am {a.get('datum')} zu {a.get('kurs')} ({a.get('grund')})"})
    if reihe and reihe["d"] and z in ("laufend", "faellig"):
        k = reihe["c"][-1]
        if st.get("stopp") and k <= st["stopp"] * 1.03:
            aus.append({"call": c["id"], "art": "stopp_nah", "eilig": True, "text": f"Schluss {zahl(k)} liegt höchstens 3 % über dem Stopp {zahl(st['stopp'])}"})
        if st.get("ziel") and k >= st["ziel"] * 0.97:
            aus.append({"call": c["id"], "art": "ziel_nah", "eilig": True, "text": f"Schluss {zahl(k)} liegt höchstens 3 % unter dem Ziel {zahl(st['ziel'])}"})
        if len(reihe["c"]) > 22:
            r = [reihe["c"][i] / reihe["c"][i - 1] - 1 for i in range(len(reihe["c"]) - 21, len(reihe["c"]) - 1)]
            heute_r = reihe["c"][-1] / reihe["c"][-2] - 1
            sd = statistics.pstdev(r) or 0.01
            if abs(heute_r) > max(0.08, 4 * sd):
                aus.append({"call": c["id"], "art": "grosse_bewegung", "eilig": True,
                            "text": f"Tagesbewegung {heute_r * 100:+.1f} % am {reihe['d'][-1]} (übliche Schwankung {sd * 100:.1f} %)"})
    if z == "faellig":
        aus.append({"call": c["id"], "art": "faellig", "eilig": False, "text": "Horizont überschritten: verlängern oder beenden"})
    for f in st.get("fahrplan") or []:
        if f["urteil"] in ("faellig", "offen") and f.get("erwartet_bis") and f["erwartet_bis"] <= (dt.date.fromisoformat(h) + dt.timedelta(days=2)).isoformat():
            aus.append({"call": c["id"], "art": "fahrplan", "eilig": False, "text": f"Fahrplan-Punkt {f['punkt']} «{f.get('ereignis')}» fällig bis {f.get('erwartet_bis')}"})
    g = (c.get("ausfuehrung") or {}).get("gueltig_bis")
    if z == "order_offen" and g and g <= (dt.date.fromisoformat(h) + dt.timedelta(days=2)).isoformat():
        aus.append({"call": c["id"], "art": "order_verfaellt", "eilig": False, "text": f"Order gilt nur noch bis {g}"})
    return aus


def markt_bild(reihen: dict, h: str) -> dict:
    werte = []
    for s in [WELT, KERN] + KONTEXT:
        r = reihen.get(s)
        if not r or len(r["d"]) < 2:
            continue
        def ver(tage):
            i = index_am(r, (dt.date.fromisoformat(r["d"][-1]) - dt.timedelta(days=tage)).isoformat())
            return round(r["c"][-1] / r["c"][i] - 1, 5) if i >= 0 else None
        i_j = index_am(r, f"{int(r['d'][-1][:4]) - 1}-12-31")
        werte.append({"symbol": s, "name": r.get("name"), "datum": r["d"][-1], "schluss": round(r["c"][-1], 4),
                      "d1": round(r["c"][-1] / r["c"][-2] - 1, 5), "w1": ver(7), "m1": ver(30),
                      "ytd": round(r["c"][-1] / r["c"][i_j] - 1, 5) if i_j >= 0 else None, "waehrung": r.get("waehrung")})
    return {"stand": h, "werte": werte}


def datenzeilen_eindeutig(zeilen: list) -> dict:
    """Ein Markt kann über ein Thema und einen Treiber kommen: je (quelle, schluessel, datum) eine Zeile, Angaben zusammengeführt."""
    aus = {}
    for z in zeilen:
        k = (z["quelle"], z["schluessel"], z["datum"])
        if k in aus:
            aus[k]["wert"] = {**z.get("wert", {}), **aus[k].get("wert", {}), **{x: y for x, y in z.get("wert", {}).items() if x == "treiber"}}
        else:
            aus[k] = z
    return aus


def teil_markt():
    h = heute()
    sym = netz.get("werk", "symbole")
    alt = netz.get("werk", "prognosen")
    calls, anfragen, ausgaben = alt["calls"], alt["anfragen"], alt["ausgaben"]
    abdeckung = {k: v for k, v in (sym.get("abdeckung") or {}).items() if not k.startswith("_")}
    inst = {z["symbol"]: z for z in sym.get("instrumente") or []}
    call_sym = {c["symbol"] for c in calls} | {c["benchmark_thema"] for c in calls} | {c["benchmark_welt"] for c in calls}
    anf = [prognose_aus_anfrage(a) for a in anfragen]
    anf = [a for a in anf if a]
    anf_sym = {a["symbol"] for a in anf} | {a["benchmark_thema"] for a in anf}
    verz = [v for v in (prognose_aus_verzicht(a) for a in ausgaben) if v]
    verz_sym = {v["symbol"] for v in verz}
    depot_sym = {boersen.yahoo_aus_saxo(s, {z["saxo"]: z["symbol"] for z in inst.values() if z.get("saxo")}) for s in sym.get("depot") or []}
    depot_sym.discard(None)
    bench = {z["benchmark"] for z in inst.values() if z.get("benchmark")}
    pruefen = call_sym | anf_sym | verz_sym | depot_sym | {WELT, KERN}
    K = Kurse(abdeckung)
    treiber_sym = {x for x in sym.get("treiber") or [] if x}   # Firmen der offenen Treiber: Kurse frisch, ohne KI
    K.holen(pruefen | bench | treiber_sym | set(KONTEXT), pruefen=pruefen)
    K.holen(fx_symbole([r.get("waehrung") for r in K.reihen.values()] + [c.get("waehrung") for c in calls]))
    K.archiv_ergaenzen()
    aelter = K.tief(depot_sym, jahre=DEPOT_JAHRE)
    if aelter:
        log(f"Ältere Kurse fürs Depot: {aelter} Tage ergänzt (bis {DEPOT_JAHRE} Jahre zurück)")
    geschrieben = K.schreiben()
    log(f"Kurse: {len(K.reihen)} Reihen, {len(K.fehlt)} ohne Yahoo-Antwort, {geschrieben} Zeilen ins Archiv")

    # Stammdaten (Umsatz, Handelbarkeit)
    zeilen = []
    for s in sorted((call_sym | anf_sym | depot_sym | bench) & set(K.reihen)):
        r = K.reihen[s]
        fx = 1.0
        if devisen_symbol(r.get("waehrung")):
            fr = K.reihen.get(devisen_symbol(r.get("waehrung")))
            fx = fr["c"][-1] if fr else None
        um = umsatz_median(r, fx) if fx else None
        ok, _ = boersen.handelbar(s, um)
        b = boersen.boerse(s) or {}
        zeilen.append({"symbol": s, "name": r.get("name"), "kurzname": r.get("kurzname"), "boerse": r.get("boerse"), "mic": b.get("mic"), "waehrung": r.get("waehrung"),
                       "art": r.get("art"), "umsatz_chf": round(um) if um else None, "handelbar": ok, "quelle": "yahoo",
                       "hebel": 1})   # Pflichtfeld; ein gepflegter Hebel bleibt (die Edge Function behält gesetzte Werte)
    saxo_karte = {}
    for s in sym.get("depot") or []:
        y = boersen.yahoo_aus_saxo(s, {z["saxo"]: z["symbol"] for z in inst.values() if z.get("saxo")})
        if y:
            saxo_karte[y] = s
    for z in zeilen:
        if z["symbol"] in saxo_karte and not (inst.get(z["symbol"]) or {}).get("saxo"):
            z["saxo"] = saxo_karte[z["symbol"]]
            z["region"] = depot.region_vorschlag(z["symbol"])
    if zeilen:
        netz.post("werk", "instrumente", {"zeilen": zeilen})

    # Calls ausführen und bewerten
    waehrungen = {s: (inst.get(s) or {}).get("waehrung") for s in K.reihen}
    eintraege, prognosen, ereignisse, anl = [], [], [], []
    for c in calls:
        p = prognose_aus_call(c)
        r = K.reihen.get(p["symbol"])
        if not r:
            continue
        ausf = ausfuehrung.ausfuehren(p, r, heute=h)
        ausf, neu = festhalten(c, ausf)
        dividenden_neu(ausf, r)
        st = bewertung.bewerten(p, ausf, K.reihen, h, waehrungen)
        ereignisse += neu
        prognosen.append({"quelle": "autor", "id": c["id"], "daten": st})
        eintraege.append({"call": p, "stand": st})
        anl += anlaesse_fuer(c, st, r, neu, h)
    if ereignisse:
        netz.post("werk", "ereignisse", {"zeilen": ereignisse})
    anf_eintraege = []
    for p in anf:
        r = K.reihen.get(p["symbol"])
        if not r:
            continue
        st = bewertung.bewerten(p, ausfuehrung.ausfuehren(p, r, heute=h), K.reihen, h, waehrungen)
        prognosen.append({"quelle": "anfrage", "id": p["id"], "daten": st})
        anf_eintraege.append({"call": p, "stand": st})
    verz_eintraege = []
    for p in verz:
        r = K.reihen.get(p["symbol"])
        if not r:
            continue
        st = bewertung.bewerten(p, ausfuehrung.ausfuehren(p, r, heute=h), K.reihen, h, waehrungen)
        prognosen.append({"quelle": "verzicht", "id": p["id"], "daten": st})
        verz_eintraege.append({"call": p, "stand": st})
    zeugnis_verz = bewertung.zeugnis(verz_eintraege, [], h)
    zeugnis_verz["text"] = bewertung.verzicht_text(zeugnis_verz)

    offiziell = [x for x in eintraege if not x["call"].get("probe")]
    probe = [x for x in eintraege if x["call"].get("probe")]
    z_aus = [a for a in ausgaben if not a.get("probe")]
    z_probe = [a for a in ausgaben if a.get("probe")]
    zeugnis = {"offiziell": bewertung.zeugnis(offiziell, z_aus, h), "probe": bewertung.zeugnis(probe, z_probe, h),
               "methode": "Rendite in CHF nach Saxo-Kosten (Messbetrag nach Einsatz), Vergleich über dasselbe Fenster; Horizonte vor Kosten."}
    zeugnis["text"] = (zeugnis["offiziell"]["text"] if offiziell else
                       "Probebetrieb: " + zeugnis["probe"]["text"] if probe else zeugnis["offiziell"]["text"])
    fx_letzt = {s: K.reihen[s]["c"][-1] for s in K.reihen if s.endswith("CHF=X")}
    stand = {
        "zeugnis_autor": zeugnis,
        "zeugnis_anfragen": bewertung.zeugnis(anf_eintraege, [], h),
        "zeugnis_verzichte": zeugnis_verz,
        "anlaesse": {"stand": h, "liste": anl},
        "markt": markt_bild(K.reihen, h),
        "kostenmodell": {**kosten.MODELL, "kurse_fx": fx_letzt, "stand": h},
        "kurs_abdeckung": K.abdeckung,
        "datenqualitaet": {"stand": h, "reihen": len(K.reihen), "ohne_yahoo": len(K.fehlt), "quellen": K.quellen_stand(),
                           "auffaellig": K.auffaellig(), "modell": "Massive (US, jüngste Tage), EZB (Devisen), Yahoo (übrige); "
                           "Plausibilitätsprüfung statt Gegenprüfung"},
    }
    netz.post("werk", "stand", {"stand": stand, "prognosen": prognosen})
    log(f"Bewertung: {len(eintraege)} Calls, {len(anf_eintraege)} Anfragen, {len(verz_eintraege)} Verzichte, {len(ereignisse)} neue Ereignisse, {len(anl)} Anlässe")
    return K


def teil_depot(K: Kurse | None = None):
    h = heute()
    d = netz.get("werk", "depot")
    inst = d.get("instrumente") or []
    bench = {z["benchmark"] for z in inst if z.get("benchmark")}
    K = K or Kurse({})
    verlauf = d.get("verlauf") or []
    # Vergleichsreihen bis zur Kontoeröffnung zurück (Rückschau seit Eröffnung, 20.12.2026)
    erster = min((str(z["datum"])[:10] for z in verlauf), default=h)
    tage = max(900, (dt.date.fromisoformat(h) - dt.date.fromisoformat(erster)).days + 10)
    fx = fx_symbole(["EUR", "USD"] + [z.get("waehrung") for z in inst])
    for sym in ({WELT, KERN} | bench | set(fx)) & set(K.reihen):   # aus dem Marktteil, aber zu kurz für die Rückschau
        if K.reihen[sym]["d"] and K.reihen[sym]["d"][0] > erster:
            K.reihen.pop(sym)
    K.holen({WELT, KERN} | bench, tage=tage)
    K.holen(fx, tage=tage)
    hebel = {z["symbol"]: z.get("hebel") for z in d.get("hebel") or []}
    pos = d.get("positionen") or []
    cash = float((verlauf[-1] if verlauf else {}).get("cash_chf") or 0)
    auft = depot.aufteilung(pos, cash, hebel, inst)
    # Lose in Franken (Buchung in CHF oder Fremdwährung, Splits), daraus die G/V-Zerlegung je Position und das Kaufdatum
    waehr = {z.get("saxo"): z.get("waehrung") for z in inst if z.get("saxo")} | {z["symbol"]: z.get("waehrung") for z in pos}
    cfd = set(d.get("cfd") or []) | {z["symbol"] for z in pos if (z.get("art") or "").upper() == "CFD"}
    l = depot.lose(d.get("trades") or [], cfd, K.reihen, waehr, mit_cfd=True)
    # Bilanz je Titel aus den Saxo-Buchungen: Gebühren, Dividenden netto, CFD-Finanzierung (20.12.2026)
    titel, konto = depot.bilanz_je_titel(d.get("buchungen") or [], h)
    for p in auft["positionen"]:
        eig = [x for x in l if x["symbol"] == p["saxo"] and x["rest"] > 1e-9]
        p["zerlegung"] = depot.zerlegung(p, eig)
        verkauft = any(x["rest"] <= 1e-9 for x in l if x["symbol"] == p["saxo"])   # Teilverkauf oder frühere Runde
        p["bilanz"] = depot.bilanz_position(p, titel.get(depot.titel_schluessel(p["saxo"], p["art"] == "CFD")),
                                            p["zerlegung"], verkauft)
        if not eig:
            continue
        seit = min(x["datum"] for x in eig)
        p["seit"] = seit
        for name, b in (("welt", WELT), ("thema", p.get("benchmark"))):
            if b and b in K.reihen:
                fr = bewertung.fenster_rendite(K.reihen, b, K.reihen[b].get("waehrung"), seit, "schluss", h, "schluss")
                p[f"{name}_seit_kauf"] = round(fr["rendite"], 5) if fr else None
    # Kontowert wie in der Saxo-App (mit aufgelaufenen, noch nicht gebuchten Zinsen und Finanzierungskosten), sofern der
    # Verlauf so frisch ist wie die Positionen; sonst Positionen plus Cash
    letzte = verlauf[-1] if verlauf else {}
    kontowert = float(letzte["wert_chf"]) if letzte.get("wert_chf") is not None and \
        str(letzte.get("datum"))[:10] >= str(d.get("stand") or "")[:10] else auft["depotwert_chf"]
    analyse = {**auft, "stand": d.get("stand"), "verlauf": depot.verlauf_vergleich(verlauf, K.reihen), "berechnet": h,
               "kontowert_chf": round(kontowert, 2),
               "rueckschau": depot.rueckschau(auft["positionen"], titel, konto, kontowert, verlauf)}
    progn = netz.get("werk", "prognosen")
    start = min((str(c.get("veroeffentlicht_at") or "")[:10] for c in progn["calls"]), default=None)
    einst = {z["schluessel"]: z["wert"] for z in d.get("einstellungen") or []}
    start = (einst.get("vergleich_seit") or {}).get("datum") if isinstance(einst.get("vergleich_seit"), dict) else start
    vg = depot.vergleich(d.get("trades") or [], pos, set(d.get("cfd") or []), progn["calls"], d.get("zuordnung") or [], K.reihen,
                         start or h, h, waehr)
    netz.post("werk", "stand", {"stand": {"depot_analyse": analyse, "vergleich": vg}})
    K.schreiben()
    log(f"Depot: {auft['anzahl']} Positionen, Verlauf {len(verlauf)} Tage, {len(d.get('buchungen') or [])} Buchungen, "
        f"Vergleich {len(vg['lose'])} Lose")


def teil_daten():
    h = heute()
    import requests
    s = requests.Session()
    zeilen = []
    for sid, name in quellen.FRED_REIHEN.items():
        try:
            t = s.get("https://fred.stlouisfed.org/graph/fredgraph.csv", params={"id": sid,
                      "cosd": (dt.date.today() - dt.timedelta(days=400)).isoformat()}, timeout=30).text
            pkt = quellen.csv_lesen(t)
        except Exception:
            continue
        if not pkt:
            continue
        w = [x[1] for x in pkt]
        d = lambda n: round(w[-1] - w[-1 - n], 4) if len(w) > n else None
        zeilen.append({"quelle": "fred", "schluessel": sid, "datum": pkt[-1][0], "url": f"https://fred.stlouisfed.org/series/{sid}",
                       "wert": {"name": name, "wert": w[-1], "vorher": w[-2] if len(w) > 1 else None, "aenderung_20": d(20), "aenderung_250": d(250)}})
        time.sleep(0.3)
    for such in quellen.POLY_SUCHE:
        try:
            j = s.get(f"{quellen.GAMMA}/public-search", params={"q": such, "limit_per_type": 10}, timeout=30).json()
        except Exception:
            continue
        for m in quellen.suche_lesen(j, such, such, min_liq=20000, pro_suche=2):
            zeilen.append({"quelle": "polymarket", "schluessel": m["slug"], "datum": h, "url": f"https://polymarket.com/market/{m['slug']}",
                           "wert": {"frage": m["frage"], "ja": m["ja"], "ende": m["ende"], "volumen_usd": m["volumen_usd"]}})
        time.sleep(0.3)
    # Prognosemärkte der offenen Treiber: Wahrscheinlichkeit jede Nacht frisch, ohne KI
    try:
        tr = netz.get("werk", "treiber").get("treiber") or []
    except Exception as e:
        tr = []
        log(f"Treiber nicht lesbar ({type(e).__name__})")
    verfolgt = 0
    for t in tr:
        if not t.get("markt"):
            continue
        try:
            r = quellen.treiber_markt(lambda u, p: s.get(u, params=p, timeout=30).json(), t["markt"])
        except Exception:
            continue
        if r:
            q, z = r
            verfolgt += 1
            zeilen.append({"quelle": q, "schluessel": z["slug"], "datum": h, "url": z["url"],
                           "wert": {k: z[k] for k in ("frage", "ja", "ende", "volumen_usd", "volumen_kontrakte", "geschlossen") if k in z} | {"treiber": t.get("id")}})
        time.sleep(0.3)
    log(f"Prognosemärkte der Treiber: {verfolgt} verfolgt")
    progn = netz.get("werk", "prognosen")
    us_calls = {c["symbol"] for c in progn["calls"] if boersen.endung(c["symbol"]) == "" and (c.get("stand") or {}).get("zustand")
                in (None, "wartet", "order_offen", "laufend", "faellig")}
    # US-Titel im Depot: Insider-Geschäfte für das Positionsblatt der App. Die Redaktion bekommt EDGAR-Zeilen nur zu
    # offenen Calls (Filter in der Edge Function), erfährt also nichts über das Depot.
    try:
        sym = netz.get("werk", "symbole")
        saxo_karte = {z["saxo"]: z["symbol"] for z in sym.get("instrumente") or [] if z.get("saxo")}
        us_depot = {y for y in (boersen.yahoo_aus_saxo(x, saxo_karte) for x in sym.get("depot") or []) if y and boersen.endung(y) == ""}
    except Exception:
        us_depot = set()
    us = sorted(us_calls | us_depot)
    kopf = quellen.sec_kopf(quellen_schluessel().get("SEC_KONTAKT"))
    if us and not kopf:
        log("SEC: keine Kontaktadresse (App, Betrieb), Insider-Geschäfte übersprungen")
    if us and kopf:
        try:
            karte = quellen.cik_karte(s.get("https://www.sec.gov/files/company_tickers.json", headers=kopf, timeout=30).json())
        except Exception:
            karte = {}
        ab = (dt.date.today() - dt.timedelta(days=90)).isoformat()
        for sym in us:
            cik = karte.get(sym.replace(".", "-"))
            if not cik:
                continue
            try:
                sub = s.get(f"https://data.sec.gov/submissions/CIK{cik}.json", headers=kopf, timeout=30).json()
                gesch = []
                for f in quellen.form4_liste(sub, ab, grenze=15):
                    xml = s.get(f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{f['acc'].replace('-', '')}/{f['doc']}",
                                headers=kopf, timeout=30).text
                    gesch += quellen.form4_lesen(xml)
                    time.sleep(0.15)
                zeilen.append({"quelle": "edgar", "schluessel": sym, "datum": h,
                               "url": f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={cik}&type=4",
                               "wert": {**quellen.zusammenfassung(gesch), "seit": ab}})
            except Exception:
                continue
        log(f"SEC: Insider-Geschäfte für {sum(1 for z in zeilen if z['quelle'] == 'edgar')} von {len(us)} US-Titeln "
            f"({len(us_calls)} aus offenen Calls, {len(us_depot - us_calls)} aus dem Depot)")
    zeilen = list(datenzeilen_eindeutig(zeilen).values())
    if zeilen:
        netz.post("werk", "daten", {"zeilen": zeilen})
    log(f"Daten: {len(zeilen)} Datenfakten")


def letzter_us_schluss(jetzt: dt.datetime) -> dt.datetime:
    """Der letzte US-Börsenschluss (16:00 New York, Mo–Fr) plus 30 Minuten Nachlauf vor «jetzt», in UTC. Feiertage zählen als
    Handelstage: Dann rechnet das Werk einmal umsonst, statt einen Schluss zu verpassen."""
    ny = jetzt.astimezone(ZoneInfo("America/New_York"))
    s = ny.replace(hour=16, minute=30, second=0, microsecond=0)
    while s > ny or s.weekday() > 4:
        s = (s - dt.timedelta(days=1)).replace(hour=16, minute=30)
    return s.astimezone(dt.timezone.utc)


def noetig(gerechnet_at: str | None, jetzt: dt.datetime) -> bool:
    """Hat das Werk seit dem letzten US-Schluss noch nicht gerechnet?"""
    try:
        return dt.datetime.fromisoformat(str(gerechnet_at).replace("Z", "+00:00")) < letzter_us_schluss(jetzt)
    except (ValueError, TypeError):
        return True


def main(argv=None):
    args = list(argv or sys.argv[1:]) or ["alles"]
    a = args[0]
    if "--wenn-noetig" in args:   # GitHub startet Zeitpläne oft Stunden zu spät: viele Startzeiten, aber nur eine Rechnung je Handelstag
        if not noetig((netz.get("werk", "symbole").get("abdeckung") or {}).get("_aktualisiert_at"), dt.datetime.now(dt.timezone.utc)):
            log("Seit dem letzten US-Börsenschluss schon gerechnet: nichts zu tun")
            return 0
    lauf = netz.post("werk", "lauf", {"art": f"werk-{a}", "status": "laeuft"})
    try:
        K = None
        if a in ("markt", "alles"):
            K = teil_markt()
        if a in ("daten", "alles"):
            teil_daten()
        if a in ("depot", "alles"):
            teil_depot(K)
        netz.post("werk", "lauf", {"id": lauf.get("id"), "art": f"werk-{a}", "status": "ok"})
        return 0
    except Exception as e:   # im öffentlichen Protokoll nur die Art des Fehlers, Einzelheiten im privaten Laufprotokoll
        import traceback
        netz.post("werk", "lauf", {"id": lauf.get("id"), "art": f"werk-{a}", "status": "fehler",
                                   "text": type(e).__name__ + ": " + str(e)[:300] + " | " + traceback.format_exc()[-1500:]})
        log(f"Fehler im Teil {a}: {type(e).__name__} (Einzelheiten im Laufprotokoll der App)")
        return 1


if __name__ == "__main__":
    sys.exit(main())
