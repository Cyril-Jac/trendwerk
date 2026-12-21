"""Verbindung zur Edge Function «zeitung». Der Schlüssel kommt nur aus der Umgebung des einzelnen Befehls
(TW_RK Redaktion, TW_AK Auskunft, TW_WK Werk/Actions) – nie aus einer Datei, nie in einer Ausgabe."""
from __future__ import annotations

import json
import os
import sys
import time

BASIS = os.environ.get("ZEITUNG_URL", "https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/zeitung")
UMGEBUNG = {"redaktion": "TW_RK", "auskunft": "TW_AK", "werk": "TW_WK"}


class Fehler(RuntimeError):
    pass


def schluessel(rolle: str) -> str:
    k = os.environ.get(UMGEBUNG[rolle], "").strip()
    if len(k) < 24:
        raise Fehler(f"Schlüssel fehlt: {UMGEBUNG[rolle]}=<Schlüssel> vor den Befehl setzen (nur auf der Befehlszeile, nie in eine Datei)")
    return k


def anfrage(rolle: str, methode: str, pfad: str, daten=None, params=None, versuche: int = 3, zeit: int = 90):
    import requests
    url = f"{BASIS}/{rolle}/{pfad}"
    kopf = {"x-zeitung-key": schluessel(rolle), "Content-Type": "application/json"}
    letzter = None
    for i in range(versuche):
        try:
            r = requests.request(methode, url, headers=kopf, params=params,
                                 data=json.dumps(daten, ensure_ascii=False).encode("utf-8") if daten is not None else None, timeout=zeit)
            try:
                j = r.json()
            except ValueError:
                j = {"fehler": r.text[:300]}
            if r.status_code >= 500 and i < versuche - 1:
                letzter = j.get("fehler")
                time.sleep(2 * (i + 1))
                continue
            if r.status_code >= 400:
                raise Fehler(f"{methode} /{rolle}/{pfad}: {r.status_code} {j.get('fehler') if isinstance(j, dict) else j}")
            return j
        except Fehler:
            raise
        except Exception as e:   # Netzfehler: nochmals
            letzter = str(e)
            time.sleep(2 * (i + 1))
    raise Fehler(f"{methode} /{rolle}/{pfad}: keine Antwort ({letzter})")


def get(rolle, pfad, **params):
    return anfrage(rolle, "GET", pfad, params=params or None)


def post(rolle, pfad, daten, versuche: int = 3):
    return anfrage(rolle, "POST", pfad, daten=daten, versuche=versuche)


def melde(text: str):
    print(text, file=sys.stderr)
