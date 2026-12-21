"""Prüfung eines Entwurfs, bevor er an den Gegenleser, den Faktenprüfer und die Veröffentlichung geht.

Fehler (blockieren): Form und Pflichtfelder, Pflicht zur Haltung, unbekannte Belege, nicht handelbare Instrumente,
unmögliche Kurse und Daten. Hinweise (gehen an den Faktenprüfer): Zahlen im Text, die in keinem Beleg vorkommen.
Kennzahlen: geprüfte und gestrichene Aussagen (Halluzinationsrate), fehlende oder leere Haltungen (Lähmungsrate)."""
from __future__ import annotations

import datetime as dt
import re

from .belege import prognosemarkt, rechner, schwach
from .recherche import gesperrt

ARTEN = {"ausgabe", "eilmeldung", "these", "quartal"}
HALTUNGEN = {"bleibt", "aendert", "raus", "bedingung_erfuellt", "bedingung_faellt"}
AUSF = {"markt", "limit", "kurs_bedingung", "ereignis_bedingung"}
BELEG = re.compile(r"\[(F\d{1,4}|F-[A-Z]-\d{4}-\d{2}-\d{2}(?:-\d+)?-\d+|D:[A-Z]+:[^\]\s]{1,40}:\d{4}-\d{2}-\d{2}|N\d{1,3}|C-\d{4})\]")
TREIBER_MARKE = re.compile(r"\[T-?\d{1,4}\]")
ROLLEN = {"profiteur", "verlierer", "zweite_reihe"}
MAX_OFFENE_TREIBER = 20
ZAHL = re.compile(r"(?<![\w.,])[-+−]?(?:\d{1,3}(?:['’\s]\d{3})+(?!\d)|\d+)(?:[.,]\d+)?(?:\s?%|\s?Prozent| Mrd\.?| Mio\.?)?")
DATUM = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MIN_BEGRUENDUNG = 60


def _t(x):
    return isinstance(x, str) and x.strip() != ""


def _zahl(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def texte(e: dict) -> list[tuple[str, str]]:
    """Alle Fliesstexte eines Entwurfs mit ihrer Stelle."""
    aus = [("titel", e.get("titel") or ""), ("lead", e.get("lead") or "")]
    for i, a in enumerate(e.get("abschnitte") or []):
        aus.append((f"abschnitt {i + 1}", a.get("text") or ""))
    for h in e.get("haltungen") or []:
        aus.append((f"haltung {h.get('call')}", h.get("begruendung") or ""))
    for c in e.get("calls") or []:
        for f in ("these", "scheitern"):
            aus.append((f"{c.get('lokal')} {f}", c.get(f) or ""))
        aus.append((f"{c.get('lokal')} ausstieg", (c.get("ausstieg") or {}).get("plan") or ""))
    bk = e.get("bester_kandidat") or {}
    aus.append(("bester kandidat", bk.get("begruendung") or ""))
    for i, k in enumerate(e.get("kurz") or []):
        aus.append((f"kurz {i + 1}", k if isinstance(k, str) else ""))
    for k in e.get("kandidaten") or []:
        if isinstance(k, dict):
            aus.append((f"kandidat {k.get('name')}", k.get("grund") or ""))
    for x in e.get("treiber") or []:
        if isinstance(x, dict):
            aus.append((f"treiber {x.get('id') or x.get('lokal')}", " ".join(str(x.get(k) or "") for k in ("beschreibung", "aenderung")).strip()))
    return aus


def _plus_tage(heute: str, tage: int) -> str:
    return (dt.date.fromisoformat(heute) + dt.timedelta(days=tage)).isoformat()


def treiber_pruefen(e: dict, lage: dict, lokale: dict, alte: dict, heute: str, F: list, H: list) -> None:
    """Treiber-Liste der Zeitung (wie die Edge Function): neu, aenderung oder schluss; fällige schliessen; höchstens 20 offen."""
    liste = e.get("treiber") or []
    if not isinstance(liste, list):
        F.append("treiber: Liste erwartet")
        return
    offen = {x["id"]: x for x in lage.get("treiber") or []}
    in_jahr = _plus_tage(heute, 366)
    gesehen, neu, zu = set(), 0, 0
    for x in liste:
        k = x.get("id") or x.get("lokal") or "?"
        art = x.get("eintrag")
        if art not in ("neu", "aenderung", "schluss"):
            F.append(f"treiber {k}: eintrag neu, aenderung oder schluss")
            continue
        if not _t(x.get("aenderung")):
            F.append(f"treiber {k}: aenderung fehlt (was neu ist, was sich bewegt hat oder warum geschlossen)")
        w = x.get("wahrscheinlichkeit")
        if w is not None and not (isinstance(w, (int, float)) and 0 <= w <= 1):
            F.append(f"treiber {k}: wahrscheinlichkeit als Zahl von 0 bis 1")
        if x.get("bis") is not None and not DATUM.match(str(x.get("bis"))):
            F.append(f"treiber {k}: bis als Datum JJJJ-MM-TT")
        for f in x.get("firmen") or []:
            if not (_t(f.get("symbol")) and f.get("rolle") in ROLLEN and _t(f.get("wirkung"))):
                F.append(f"treiber {k}: jede Firma mit symbol, rolle (profiteur, verlierer, zweite_reihe) und wirkung")
        zw = x.get("zwischenschritte") or []
        if not all(_t(z.get("ereignis")) and DATUM.match(str(z.get("bis") or "")) and str(z.get("bis")) <= in_jahr for z in zw):
            F.append(f"treiber {k}: zwischenschritte mit ereignis und bis innert 12 Monaten")
        if x.get("bis") and str(x.get("bis")) > in_jahr and not zw:
            F.append(f"treiber {k}: bis über 12 Monate nur mit zwischenschritten")
        for b in x.get("fakten") or []:
            if str(b).startswith("F-") and b not in alte:
                F.append(f"treiber {k}: Beleg {b} nicht in der Faktenbank der Lage")
            elif re.match(r"^F\d", str(b)) and b not in lokale:
                F.append(f"treiber {k}: Beleg {b} fehlt in fakten.json")
        # Nennt der Treiber einen Prognosemarkt als Beleg, entscheidet der Autor, ob die Zeitung ihn verfolgt: markt oder ausdrücklich null
        if art != "schluss" and "markt" not in x and not (offen.get(x.get("id")) or {}).get("markt"):
            pm = [b for b in x.get("fakten") or [] if prognosemarkt((lokale.get(b) or alte.get(b) or {}).get("quelle_url"))]
            if pm:
                F.append(f"treiber {k}: {', '.join(pm)} nennt einen Prognosemarkt; markt setzen (url, auspraegung, frage) oder null, "
                         "wenn er nicht dieselbe Frage stellt")
        mk = x.get("markt")
        if mk is not None and not (isinstance(mk, dict) and (mk.get("slug") or prognosemarkt(mk.get("url")))):
            F.append(f"treiber {k}: markt braucht die url bei Polymarket oder Kalshi (dazu auspraegung und frage) oder null")
        elif mk and rechner(mk.get("url")) == "kalshi.com" and not _t(mk.get("auspraegung")):
            F.append(f"treiber {k}: Kalshi führt mehrere Termine oder Ausprägungen je Serie; auspraegung nennen (z. B. «Before Jul 1, 2027», "
                     "passend zum bis des Treibers)")
        if art == "neu":
            if not re.match(r"^T\d{1,3}$", str(x.get("lokal") or "")):
                F.append("neuer Treiber ohne lokale Kennung T1, T2 …")
            if x.get("lokal") in gesehen:
                F.append(f"Treiber {x.get('lokal')} doppelt")
            gesehen.add(x.get("lokal"))
            if not (_t(x.get("titel")) and x.get("art") in ("ereignis", "trend") and len(str(x.get("beschreibung") or "").strip()) >= 40):
                F.append(f"{k}: titel, art (ereignis, trend) und beschreibung (mindestens ein Satz) nötig")
            if not (DATUM.match(str(x.get("bis") or "")) and str(x.get("bis")) >= heute):
                F.append(f"{k}: bis (künftiges Datum) nötig")
            if not x.get("firmen"):
                F.append(f"{k}: mindestens eine Firma")
            if not x.get("fakten"):
                F.append(f"{k}: mindestens ein Beleg")
            neu += 1
        else:
            if x.get("id") not in offen:
                F.append(f"Treiber {x.get('id')}: unbekannt oder nicht offen")
            elif art == "aenderung" and "markt" not in x and offen[x["id"]].get("markt_stand") == "abgelaufen":
                F.append(f"Treiber {x['id']}: der verknüpfte Prognosemarkt ist abgelaufen; markt neu setzen (url, auspraegung, frage) "
                         "oder null, wenn keiner passt")
            if x.get("id") in gesehen:
                F.append(f"Treiber {x.get('id')} doppelt")
            gesehen.add(x.get("id"))
            if art == "schluss":
                zu += 1
                if x.get("status") not in ("eingetreten", "verworfen", "abgelaufen"):
                    F.append(f"{x.get('id')}: status eingetreten, verworfen oder abgelaufen")
            elif x.get("status") not in (None, "offen"):
                F.append(f"{x.get('id')}: den Status ändert nur ein schluss")
    if e.get("art") == "ausgabe":
        for tid, x in offen.items():
            if str(x.get("bis")) < heute and not any(y.get("id") == tid and (y.get("eintrag") == "schluss" or (
                    y.get("eintrag") == "aenderung" and str(y.get("bis") or "") >= heute)) for y in liste):
                F.append(f"Treiber {tid} ({x.get('titel')}) ist fällig: schliessen oder mit neuem bis begründet verlängern")
        if len(offen) - zu + neu > MAX_OFFENE_TREIBER:
            F.append(f"Höchstens {MAX_OFFENE_TREIBER} offene Treiber: schliessen, was nicht mehr trägt")
        if not liste:
            H.append("treiber fehlt: Welche Treiber haben sich bewegt, welche sind neu, welche fällig?")


# Punkte, die keinen Satz beenden: «37,5 Mrd. USD», «am 3. Januar», «z. B. Micron»
KEIN_ENDE = re.compile(r"(?:\b(?:Mrd|Mio|Bio|Tsd|Nr|Dr|Prof|St|ca|bzw|vs|Inc|Corp|Co|Ltd|resp|Abs|Art)|\b[a-zA-Z]|\bS\.p\.A|\bN\.V)\.$")
ORDNUNG = re.compile(r"\b\d{1,2}\.$")
NACH_ORDNUNG = re.compile(r"(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Quartal|Halbjahr|Jahrhundert)\b")
TRENNER = re.compile(r"(?<=[.!?])((?:\s*\[[^\]\s]+\])*)\s+(?=[-*]*\s*[A-ZÄÖÜ«\"(])|\n\s*\n|\n(?=- )")


def saetze(text: str) -> list[str]:
    aus, start = [], 0
    for m in TRENNER.finditer(text or ""):
        kopf, rest = text[start:m.start()], text[m.end():]
        if "\n" not in m.group(0) and (KEIN_ENDE.search(kopf) or (ORDNUNG.search(kopf) and NACH_ORDNUNG.match(rest))):
            continue
        aus.append(text[start:m.start()] + (m.group(1) or ""))
        start = m.end()
    aus.append((text or "")[start:])
    return [s.strip() for s in aus if s.strip()]


def _glatt(s: str) -> str:
    """Satz ohne Belegmarken, Hervorhebung und doppelte Leerzeichen, zum Vergleichen."""
    return re.sub(r"\s+", " ", re.sub(r"\*+", "", BELEG.sub("", s or ""))).replace(" .", ".").replace(" ,", ",").strip().lower()


def tatsachensaetze(e: dict) -> list[tuple[str, str]]:
    """Sätze mit Belegmarke oder Zahl, je Wortlaut einmal, mit ihrer Stelle."""
    aus, da = [], set()
    for stelle, t in texte(e):
        for s in saetze(t):
            g = _glatt(s)
            if len(g) >= 25 and g not in da and (BELEG.search(s) or re.search(r"\d", g)):
                da.add(g)
                aus.append((stelle, s))
    return aus


def ungeprueft(e: dict, geprueft: dict, faktenpruefung: dict | None) -> list[tuple[str, str]]:
    """Tatsachensätze, die seit der Faktenprüfung neu oder anders sind und die der Faktenprüfer noch nicht beurteilt hat."""
    alt = {_glatt(s) for _, s in tatsachensaetze(geprueft)}
    urteile = [g for g in (_glatt(a.get("satz")) for a in (faktenpruefung or {}).get("aussagen") or []) if len(g) >= 25]
    return [(st, s) for st, s in tatsachensaetze(e)
            if (g := _glatt(s)) not in alt and not any(g in u or u in g for u in urteile)]


def zahl_gegen_beleg(e: dict, fakten: dict, kurse: dict, lage: dict) -> list[str]:
    """Hinweise für den Faktenprüfer: Zahlen in einem Satz mit Belegmarke, die in keinem der genannten Belege stehen."""
    eigene = [float(x["wahrscheinlichkeit"]) * 100 for x in list(lage.get("treiber") or []) + list(e.get("treiber") or [])
              if isinstance(x.get("wahrscheinlichkeit"), (int, float))]
    for c in list(lage.get("offene_calls") or []) + list(e.get("calls") or []):
        eigene += [float(v) for v in list((c.get("ausfuehrung") or {}).values()) + list((c.get("ausstieg") or {}).values()) if isinstance(v, (int, float))]
    aus = []
    for stelle, t in texte(e):
        for s in saetze(t):
            marken = [m.group(1) for m in BELEG.finditer(s)]
            zit = [fakten[b] for b in marken if b in fakten]
            if not zit or any(b.startswith("D:") for b in marken) or re.search(r"[Rr]echnung|rechne|[Nn]ach meine", s):
                continue
            da = list(eigene)
            for f in zit:
                da += zahlen_in(" ".join(str(f.get(k) or "") for k in ("aussage", "original", "uebersetzung")))
                w = f.get("wert")
                da += [float(v) for v in (w.values() if isinstance(w, dict) else [w]) if isinstance(v, (int, float))]
            for z in zahlen_in(BELEG.sub("", s)):
                if abs(z) <= 12 or 1900 <= abs(z) <= 2100 or re.search(rf"\b{z:g}\.\s*(?:{NACH_ORDNUNG.pattern[3:-3]}|und|bis|\d)", s) or any(_nah(z, x) for x in da):
                    continue
                aus.append(f"{stelle}: Zahl {z:g} steht in keinem der genannten Belege {', '.join(marken)}: «{BELEG.sub('', s)[:120]}»")
                break
    return aus


def zahlen_in(text: str) -> list[float]:
    aus = []
    for m in ZAHL.finditer(text or ""):
        s = m.group(0).replace("−", "-").replace("'", "").replace("’", "").replace(" ", "")
        s = re.sub(r"(%|Prozent|Mrd\.?|Mio\.?)$", "", s)
        s = s.replace(",", ".")
        try:
            aus.append(float(s))
        except ValueError:
            continue
    return aus


def pruefen(e: dict, lage: dict, kurse: dict, fakten: list[dict], heute: str, endgueltig: bool = False,
            faktenpruefung: dict | None = None, geprueft: dict | None = None) -> dict:
    """geprueft: Entwurf, wie ihn der Faktenprüfer bekam (für die Nachprüfung geänderter Sätze). e: Entwurf. lage: Antwort von /redaktion/lage. kurse: {symbol: Kursbild}. fakten: Fakten des Rechercheurs.
    Rückgabe: {fehler: [...], hinweise: [...], kennzahlen: {...}}"""
    F, H = [], []
    art = e.get("art")
    if art not in ARTEN:
        F.append("art muss ausgabe, eilmeldung, these oder quartal sein")
    if not _t(e.get("titel")):
        F.append("Titel fehlt")
    if not e.get("abschnitte") or not all(_t(a.get("text")) for a in e.get("abschnitte") or []):
        F.append("Abschnitte mit Text fehlen")

    # ---------- Kurzfassung und Kandidatenliste (Startseite der App: Briefing auf einem Bildschirm)
    kurz = e.get("kurz")
    if kurz is not None:
        if not (isinstance(kurz, list) and 1 <= len(kurz) <= 3 and all(_t(k) and len(BELEG.sub("", k).strip()) <= 180 for k in kurz)):
            F.append("kurz: ein bis drei Kernsätze, je höchstens 180 Zeichen (ohne Belegmarken)")
    elif art == "ausgabe":
        H.append("kurz fehlt: drei Kernsätze für die Startseite (sonst nimmt die App den ersten Satz jedes Abschnitts)")
    kand = e.get("kandidaten")
    if kand is not None:
        if not isinstance(kand, list) or len(kand) > 12:
            F.append("kandidaten: Liste mit höchstens 12 Einträgen")
        else:
            for k in kand:
                if not (isinstance(k, dict) and _t(k.get("name")) and k.get("urteil") in ("ja", "nein", "bedingt")
                        and _t(k.get("grund")) and len(BELEG.sub("", k["grund"]).strip()) <= 200):
                    F.append(f"kandidaten: «{(k or {}).get('name') if isinstance(k, dict) else k}» braucht name, urteil (ja, nein, bedingt) "
                             "und grund (ein Satz, höchstens 200 Zeichen)")
    elif art == "ausgabe":
        H.append("kandidaten fehlt: jeder geprüfte Titel mit Urteil und einem Satz Grund (Liste in der App)")

    # ---------- Belege
    lokale = {f.get("lokal"): f for f in fakten}
    for f in fakten:
        if not re.match(r"^F\d{1,4}$", str(f.get("lokal") or "")):
            F.append(f"Fakt ohne Kennung F1, F2 …: {str(f.get('aussage'))[:60]}")
        if not _t(f.get("quelle_url")) or not str(f.get("quelle_url")).startswith("http"):
            F.append(f"Fakt {f.get('lokal')}: Quelle (URL) fehlt")
        if f.get("stufe") not in ("A", "B", "C", "D"):
            F.append(f"Fakt {f.get('lokal')}: Stufe A, B, C oder D fehlt")
        if gesperrt(str(f.get("quelle_url") or "")):
            F.append(f"Fakt {f.get('lokal')}: Quelle gesperrt (Aggregator, SEO- oder KI-Textseite, Statut 0.10, 3.2) – "
                     "die ursprüngliche Quelle suchen oder weglassen")
        if f.get("typ") not in ("zahl", "datum", "ereignis", "zitat", "aussage"):
            F.append(f"Fakt {f.get('lokal')}: Typ fehlt (zahl, datum, ereignis, zitat, aussage)")
        if f.get("typ") == "zitat" and not (_t(f.get("original")) and _t(f.get("uebersetzung"))):
            F.append(f"Fakt {f.get('lokal')}: Zitat braucht Original und Übersetzung")
        if not DATUM.match(str(f.get("quelle_datum") or "")):
            H.append(f"Fakt {f.get('lokal')}: Datum der Quelle fehlt – Alter der Information unklar")
    alte = {f["id"]: f for f in lage.get("fakten") or []}
    calls_neu = {c.get("lokal"): c for c in e.get("calls") or []}
    offene = {c["id"]: c for c in lage.get("offene_calls") or []}
    alle_calls = set(offene) | {c["id"] for c in lage.get("geschlossene_calls") or []}
    daten = _datenbelege(kurse, lage)
    auffaellig = {f"D:KURS:{sym}:{d}": g for sym, b in kurse.items() for d, g in (b.get("auffaellig") or {}).items()}
    verwendet = set()
    for stelle, t in texte(e):
        for m in BELEG.finditer(t):
            b = m.group(1)
            verwendet.add(b)
            if b.startswith("F-") and b not in alte:
                F.append(f"{stelle}: Beleg [{b}] ist nicht in der Faktenbank der Lage")
            elif re.match(r"^F\d", b) and b not in lokale:
                F.append(f"{stelle}: Beleg [{b}] fehlt in fakten.json")
            elif b.startswith("D:KURS:") and b in auffaellig:
                F.append(f"{stelle}: Datenbeleg [{b}] ist ein auffälliger Kurs ({auffaellig[b]}); nicht als Beleg zitieren, "
                         "einen anderen Tag nehmen oder die Aussage weglassen")
            elif b.startswith("D:") and b not in daten:
                F.append(f"{stelle}: Datenbeleg [{b}] passt zu keinem Kurs im Archiv (erst «kurse» holen)")
            elif re.match(r"^N\d", b) and b not in calls_neu:
                F.append(f"{stelle}: Verweis [{b}] auf einen Call, den es im Entwurf nicht gibt")
            elif b.startswith("C-") and b not in alle_calls:
                F.append(f"{stelle}: Verweis [{b}] auf einen unbekannten Call")
        if TREIBER_MARKE.search(t):
            F.append(f"{stelle}: Treiber im Text mit Namen nennen; Kennungen wie [T-0001] zeigt die App nicht an")

    # ---------- Stimme und Zahlendichte (Statut 0.10, 1.4)
    stimme_pruefen(e, F, H)

    # ---------- Treiber
    treiber_pruefen(e, lage, lokale, alte, heute, F, H)

    # ---------- Pflicht zur Haltung
    haltungen = {h.get("call"): h for h in e.get("haltungen") or []}
    noetig = len(offene) if art == "ausgabe" else len(haltungen)
    fehlend = 0
    for cid, c in offene.items():
        h = haltungen.get(cid)
        zustand = (c.get("stand") or {}).get("zustand")
        if not h:
            if art == "ausgabe":
                F.append(f"Pflicht zur Haltung: zu {cid} ({c.get('name')}) fehlt bleibt, ändert oder raus")
                fehlend += 1
            continue
        if h.get("haltung") not in HALTUNGEN:
            F.append(f"Haltung zu {cid}: «{h.get('haltung')}» ist keine gültige Haltung")
        if len((h.get("begruendung") or "").strip()) < MIN_BEGRUENDUNG:
            H.append(f"Haltung zu {cid}: Begründung zu knapp – zählt als fehlende Haltung (Lähmung)")
            fehlend += 1
        if h.get("haltung") == "aendert" and not any(k in (h.get("aenderung") or {}) for k in ("stopp", "kursziel", "horizont_bis", "plan")):
            F.append(f"Haltung zu {cid}: «ändert» braucht neue Werte (stopp, kursziel, horizont_bis oder plan)")
        if zustand == "faellig" and h.get("haltung") not in ("raus",) and not (h.get("aenderung") or {}).get("horizont_bis"):
            F.append(f"{cid} ist fällig (Horizont überschritten): raus oder ändert mit neuem horizont_bis")
        if h.get("haltung") in ("bedingung_erfuellt", "bedingung_faellt") and (c.get("ausfuehrung") or {}).get("typ") != "ereignis_bedingung":
            F.append(f"Haltung zu {cid}: {h.get('haltung')} gibt es nur bei Calls mit Ereignisbedingung")
    for cid in haltungen:
        if cid not in offene:
            F.append(f"Haltung zu {cid}: kein offener Call")

    # ---------- Bester Kandidat
    bk = e.get("bester_kandidat")
    kandidat_klar = False
    if art == "ausgabe":
        if not bk or not _t(bk.get("symbol")):
            F.append("Bester Kandidat fehlt (Symbol, Name, kaufen ja/nein, Begründung)")
            fehlend += 1
        elif not isinstance(bk.get("kaufen"), bool):
            F.append("Bester Kandidat: kaufen muss klar true oder false sein – «vielleicht» gilt nicht")
            fehlend += 1
        else:
            kandidat_klar = len((bk.get("begruendung") or "").strip()) >= 80
            if not kandidat_klar:
                H.append("Bester Kandidat: Begründung zu knapp")
        if bk and bk.get("kaufen") is True and not any(c.get("symbol") == bk.get("symbol") and c.get("art") == "kauf"
                                                       for c in e.get("calls") or []) \
                and not any(c.get("symbol") == bk.get("symbol") for c in offene.values()):
            F.append("Bester Kandidat mit kaufen=true, aber ohne Kauf-Call im Entwurf")
        if bk and bk.get("urteil_vorher") is not None and (bk.get("urteil_vorher") != "kauf" or bk.get("kaufen") is not False
                                                           or not _t(bk.get("gekippt_weil"))):
            F.append("Bester Kandidat: urteil_vorher nur als «kauf», bei kaufen=false und mit gekippt_weil (ein Satz)")
        noetig += 1

    # ---------- Neue Calls
    for k, c in calls_neu.items():
        _call_pruefen(k, c, kurse, lokale, alte, heute, F, H)

    # ---------- Fahrplan-Urteile (vom Faktenprüfer)
    for u in e.get("fahrplan_pruefung") or []:
        if u.get("call") not in alle_calls:
            F.append(f"Fahrplan-Urteil zu unbekanntem Call {u.get('call')}")
        if u.get("urteil") not in ("eingetreten", "teilweise", "nicht_eingetreten", "offen"):
            F.append(f"Fahrplan-Urteil {u.get('call')}: {u.get('urteil')} unbekannt")

    # ---------- Gegenlesung
    gl = e.get("gegenlesung") or []
    if len(gl) > 3:
        F.append("Höchstens drei Einwände des Gegenlesers")
    for g in gl:
        if not _t(g.get("einwand")) or not _t(g.get("antwort")):
            F.append("Jeder Einwand braucht eine Antwort des Autors")

    # ---------- Zahlen im Text (Hinweise)
    erlaubt = _erlaubte_zahlen(fakten, lage, kurse, e)
    for stelle, t in texte(e):
        for s in saetze(t):
            if BELEG.search(s):
                continue
            for z in zahlen_in(s):
                if abs(z) <= 12 or 1900 <= abs(z) <= 2100:   # kleine Zahlen und Jahreszahlen
                    continue
                if not any(_nah(z, x) for x in erlaubt):
                    H.append(f"{stelle}: Zahl {z:g} ohne Beleg im Satz «{s[:110]}»")
                    break

    H += zahl_gegen_beleg(e, {**alte, **{k: f for k, f in lokale.items() if k}}, kurse, lage)[:20]

    # ---------- Tragende Aussagen auf unbekannten Seiten (Hinweis; das Urteil bleibt frei)
    tragend = {m.group(1) for m in BELEG.finditer((bk or {}).get("begruendung") or "")} | {b for c in calls_neu.values() for b in c.get("fakten") or []}
    for b in sorted(tragend):
        f = lokale.get(b) or alte.get(b) or {}
        if schwach(f):
            H.append(f"{b} trägt das Urteil zum besten Kandidaten oder einen Call, steht aber nur bei {rechner(f.get('quelle_url'))}: "
                     "im Text als schwach belegt kennzeichnen oder auf einen besseren Beleg stützen")

    # ---------- Faktenprüfung
    kz = {"haltungen_noetig": noetig, "haltungen_fehlend": fehlend, "kandidat_klar": kandidat_klar,
          "fakten": len(fakten), "belege_im_text": len(verwendet)}
    if faktenpruefung is not None:
        aussagen = faktenpruefung.get("aussagen") or []
        gepr = [a for a in aussagen if a.get("urteil") != "urteil"]
        schlecht = [a for a in gepr if a.get("urteil") in ("nicht_gedeckt", "falsch")]
        kz["aussagen_geprueft"] = len(gepr)
        kz["aussagen_gestrichen"] = len(schlecht)
        if endgueltig:
            volltext = "\n".join(t for _, t in texte(e))
            for a in schlecht:
                s = (a.get("satz") or "").strip()
                if len(s) >= 25 and s in volltext:
                    F.append(f"Vom Faktenprüfer beanstandet und noch im Text: «{s[:120]}»")
            if geprueft:
                offen_s = ungeprueft(e, geprueft, faktenpruefung)
                kz["saetze_nachgeprueft"] = len({_glatt(s) for _, s in tatsachensaetze(e)} - {_glatt(s) for _, s in tatsachensaetze(geprueft)}) - len(offen_s)
                if offen_s:
                    F.append(f"{len(offen_s)} Sätze sind seit der Faktenprüfung neu oder geändert und ungeprüft: «nachpruefung» ausführen "
                             "und an den Faktenprüfer geben")
    elif endgueltig:
        F.append("faktenpruefung.json fehlt – ohne Faktenprüfung keine Veröffentlichung")
    return {"fehler": F, "hinweise": H, "kennzahlen": kz}


def _call_pruefen(k, c, kurse, lokale, alte, heute, F, H):
    sym = c.get("symbol")
    if c.get("art") not in ("kauf", "warnung"):
        F.append(f"{k}: art muss kauf oder warnung sein (keine Optionen, Derivate oder Leerverkäufe)")
    b = kurse.get(sym)
    if not b:
        F.append(f"{k}: für {sym} fehlen Kurse – zuerst «kurse {sym}» holen")
        letzter = None
    else:
        letzter = b.get("schluss")
        if not b.get("handelbar"):
            F.append(f"{k}: {sym} ist nicht handelbar im Sinne des Statuts ({b.get('handelbar_grund')})")
        if c.get("waehrung") and b.get("waehrung") and c["waehrung"] != b["waehrung"]:
            F.append(f"{k}: Währung {c['waehrung']} passt nicht zu {b['waehrung']} im Archiv")
    bt = c.get("benchmark_thema")
    if not _t(bt):
        F.append(f"{k}: Themen-ETF als Vergleich fehlt")
    elif bt not in kurse:
        F.append(f"{k}: Kurse des Themen-ETF {bt} fehlen – «kurse {bt}» holen")
    a = c.get("ausfuehrung") or {}
    typ = a.get("typ")
    if typ not in AUSF:
        F.append(f"{k}: Ausführung markt, limit, kurs_bedingung oder ereignis_bedingung")
    if typ and typ != "markt":
        g = a.get("gueltig_bis")
        if not DATUM.match(str(g or "")):
            F.append(f"{k}: gueltig_bis fehlt")
        elif g < heute:
            F.append(f"{k}: gueltig_bis liegt in der Vergangenheit")
    if c.get("art") == "warnung" and typ != "markt":
        F.append(f"{k}: Warnungen gelten ab der nächsten Eröffnung (Ausführung markt)")
    if letzter:
        if typ == "limit":
            L = _zahl(a.get("limit"))
            if not L or L <= 0:
                F.append(f"{k}: Limit fehlt")
            elif L > letzter * 1.05:
                F.append(f"{k}: Limit {L:g} liegt mehr als 5 % über dem letzten Schluss {letzter:g} – das ist ein Marktkauf")
            elif L < letzter * 0.5:
                F.append(f"{k}: Limit {L:g} ist weniger als die Hälfte des letzten Schlusses – unrealistisch")
        if typ == "kurs_bedingung":
            K = _zahl(a.get("kurs"))
            if not K or a.get("richtung") not in ("ueber", "unter"):
                F.append(f"{k}: Kursbedingung braucht kurs und richtung (ueber/unter)")
            elif (a["richtung"] == "ueber" and K <= letzter) or (a["richtung"] == "unter" and K >= letzter):
                H.append(f"{k}: Kursbedingung ist schon erfüllt – wird zur nächsten Eröffnung ausgeführt")
        au = c.get("ausstieg") or {}
        s, z = _zahl(au.get("stopp")), _zahl(au.get("kursziel"))
        ref = _zahl(a.get("limit")) if typ == "limit" else (_zahl(a.get("kurs")) if typ == "kurs_bedingung" else letzter)
        ref = ref or letzter
        if c.get("art") == "kauf":
            if s is not None and s >= ref:
                F.append(f"{k}: Stopp {s:g} liegt nicht unter dem Einstieg (rund {ref:g})")
            if z is not None and z <= ref:
                F.append(f"{k}: Kursziel {z:g} liegt nicht über dem Einstieg (rund {ref:g})")
    if typ == "ereignis_bedingung" and not _t(a.get("ereignis")):
        F.append(f"{k}: Ereignis der Bedingung beschreiben")
    for f in ("these", "scheitern"):
        if not _t(c.get(f)):
            F.append(f"{k}: {'These' if f == 'these' else 'Vorab-Analyse des Scheiterns'} fehlt")
    if not _t((c.get("ausstieg") or {}).get("plan")):
        F.append(f"{k}: Ausstiegsplan fehlt")
    if not (c.get("ausstieg") or {}).get("signale"):
        H.append(f"{k}: keine Ausstiegssignale genannt")
    fp = c.get("fahrplan") or []
    if not fp:
        F.append(f"{k}: Fahrplan fehlt (erwartete Ereignisse mit Datum und woran man sie erkennt)")
    for i, p in enumerate(fp):
        if not _t(p.get("ereignis")) or not DATUM.match(str(p.get("erwartet_bis") or "")):
            F.append(f"{k}: Fahrplan-Punkt {i + 1} braucht Ereignis und erwartet_bis")
        elif p["erwartet_bis"] < heute:
            F.append(f"{k}: Fahrplan-Punkt {i + 1} liegt in der Vergangenheit")
        if not _t(p.get("pruefung")):
            H.append(f"{k}: Fahrplan-Punkt {i + 1}: woran erkennt man, dass er eingetreten ist?")
    hz = c.get("horizont_bis")
    if not DATUM.match(str(hz or "")):
        F.append(f"{k}: horizont_bis fehlt")
    else:
        if hz <= (dt.date.fromisoformat(heute) + dt.timedelta(days=14)).isoformat():
            F.append(f"{k}: Horizont kürzer als zwei Wochen – das ist kein Call, sondern ein Tipp")
        if c.get("outperformance_ab") and c["outperformance_ab"] > hz:
            F.append(f"{k}: Outperformance erst nach dem Horizont erwartet")
    for f, w in (("einsatz", ("klein", "normal", "gross")), ("ueberzeugung", ("niedrig", "mittel", "hoch")),
                 ("faktenlage", ("belegt", "teilweise", "spekulation"))):
        if c.get(f) not in w:
            F.append(f"{k}: {f} muss {', '.join(w)} sein")
    belege = c.get("fakten") or []
    if not belege and c.get("faktenlage") != "spekulation":
        F.append(f"{k}: keine Fakten genannt – dann ist die Faktenlage «spekulation»")
    for b in belege:
        if b not in lokale and b not in alte:
            F.append(f"{k}: Fakt {b} unbekannt")
    if belege and c.get("faktenlage") != "spekulation" and all(schwach(lokale.get(b) or alte.get(b) or {}) for b in belege):
        F.append(f"{k}: alle Belege stehen nur auf unbekannten Seiten – eine bessere Quelle nennen oder faktenlage «spekulation»")
    if belege and all((lokale.get(b) or alte.get(b) or {}).get("stufe") == "D" for b in belege):
        F.append(f"{k}: nur Quellen der Stufe D (Aufmerksamkeit) – sie tragen keinen Call")


WIR = re.compile(r"\b(wir|uns|unser|unsere|unserem|unseren|unserer|unseres)\b", re.IGNORECASE)
ZAHL_IM_TEXT = re.compile(r"(?<![\w\-])\d[\d'’.,]*")
ZAHLEN_JE_ABSATZ = 2.5   # im Mittel über einen Abschnitt; einzelne Absätze dürfen dichter sein


def _ohne_zitate(text: str) -> str:
    """Zitate in «…» und "…" zählen nicht: Dort spricht ein Dritter."""
    return re.sub(r"«[^»]*»|\"[^\"]*\"", " ", text)


def stimme_pruefen(e: dict, F: list, H: list) -> None:
    """Der Autor schreibt in der Ich-Form über seine eigenen Entscheide: kein «wir», kein «unser» (Fehler). Zahlen nur,
    wo sie das Urteil tragen: im Mittel höchstens etwa zweieinhalb je Absatz (Hinweis, kein Fehler)."""
    for stelle, t in texte(e):
        m = WIR.search(_ohne_zitate(BELEG.sub("", t or "")))
        if m:
            F.append(f"{stelle}: «{m.group(0)}» – der Autor schreibt in der Ich-Form (Statut 1.4), nicht als «wir»")
    for i, a in enumerate(e.get("abschnitte") or []):
        absaetze = [x for x in re.split(r"\n\s*\n", BELEG.sub("", a.get("text") or "")) if x.strip()]
        if not absaetze:
            continue
        zahlen = sum(len([z for z in ZAHL_IM_TEXT.findall(_ohne_zitate(x)) if not re.fullmatch(r"(19|20)\d\d", z)]) for x in absaetze)
        if zahlen / len(absaetze) > ZAHLEN_JE_ABSATZ:
            H.append(f"abschnitt {i + 1} «{(a.get('titel') or '')[:40]}»: {zahlen} Zahlen in {len(absaetze)} Absätzen – "
                     "nur Zahlen, die das Urteil tragen; Details bleiben in den Belegen (Statut 1.4)")


def _datenbelege(kurse: dict, lage: dict) -> set[str]:
    aus = set()
    for s, b in kurse.items():
        for d in b.get("_tage") or [b.get("datum")]:
            if d:
                aus.add(f"D:KURS:{s}:{d}")
    for z in (lage.get("markt") or {}).get("werte") or []:
        if z.get("symbol") and z.get("datum"):
            aus.add(f"D:KURS:{z['symbol']}:{z['datum']}")
    for d in lage.get("daten") or []:
        aus.add(f"D:{str(d.get('quelle')).upper()}:{d.get('schluessel')}:{d.get('datum')}")
    return aus


def _erlaubte_zahlen(fakten, lage, kurse, e) -> list[float]:
    aus = []
    for f in list(fakten) + list(lage.get("fakten") or []):
        aus += zahlen_in(" ".join(str(f.get(k) or "") for k in ("aussage", "original", "uebersetzung")))
        w = f.get("wert")
        if isinstance(w, (int, float)):
            aus.append(float(w))
        elif isinstance(w, dict):
            aus += [float(v) for v in w.values() if isinstance(v, (int, float))]
    for b in kurse.values():
        for k in ("schluss", "hoch_52w", "tief_52w"):
            if isinstance(b.get(k), (int, float)):
                aus.append(float(b[k]))
        for k in ("w1", "m1", "m3", "m12", "seit_jahresbeginn", "abstand_hoch"):
            if isinstance(b.get(k), (int, float)):
                aus.append(round(b[k] * 100, 1))
    for z in (lage.get("markt") or {}).get("werte") or []:
        for k, v in z.items():
            if isinstance(v, (int, float)):
                aus += [float(v), round(float(v) * 100, 1)]
    for d in lage.get("daten") or []:
        w = d.get("wert") or {}
        aus += [float(v) for v in (w.values() if isinstance(w, dict) else []) if isinstance(v, (int, float))]
    for c in e.get("calls") or []:   # eigene Grenzen, Ziele und Stopps dürfen im Text stehen
        for v in list((c.get("ausfuehrung") or {}).values()) + list((c.get("ausstieg") or {}).values()):
            if isinstance(v, (int, float)):
                aus.append(float(v))
    for h in e.get("haltungen") or []:
        for v in (h.get("aenderung") or {}).values():
            if isinstance(v, (int, float)):
                aus.append(float(v))
    return aus


def _nah(a: float, b: float) -> bool:
    if a == b:
        return True
    if b == 0:
        return abs(a) < 0.05
    return abs(a / b - 1) <= 0.012 or abs(abs(a) - abs(b)) <= 0.051
