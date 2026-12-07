"""Gedächtnis in Supabase über die Edge Function «trendwerk» (Tabellen tw_*). Schlüssel nur aus der Umgebung (Actions-Secret TRENDWERK_KEY),
nie in eine Datei, ein Protokoll oder eine Ausgabe schreiben."""
import json
import os

URL = os.environ.get("TRENDWERK_URL") or "https://nnfrnhyitpbrbpjnmgfp.supabase.co/functions/v1/trendwerk"
AUSGABE = "radar_pro.json"
RECHERCHE = "radar_pro_recherche.json"


class Speicher:
    def __init__(self, schluessel=None, url=URL, sitzung=None):
        self.schluessel = (schluessel if schluessel is not None else os.environ.get("TRENDWERK_KEY", "")).strip()
        self.url = url
        if sitzung is None:
            import requests
            sitzung = requests.Session()
        self.sitzung = sitzung

    def _anfrage(self, methode, pfad, daten=None, zeit=90):
        if len(self.schluessel) < 24:
            raise RuntimeError("TRENDWERK_KEY fehlt oder ist zu kurz")
        kopf = {"x-cockpit-key": self.schluessel, "Authorization": "Bearer " + self.schluessel, "Content-Type": "application/json"}
        r = self.sitzung.request(methode, self.url + pfad, headers=kopf, timeout=zeit,
                                 data=json.dumps(daten, ensure_ascii=False).encode("utf-8") if daten is not None else None)
        try:
            j = r.json()
        except ValueError:
            j = {"fehler": (r.text or "")[:200]}
        if r.status_code == 404:
            return None
        if r.status_code >= 300:
            raise RuntimeError(f"HTTP {r.status_code}: {j.get('fehler') if isinstance(j, dict) else j}")
        return j

    def datei(self, name, std=None):
        j = self._anfrage("GET", "/datei?name=" + name)
        return j["inhalt"] if j and j.get("inhalt") is not None else std

    def einstellungen(self):
        j = self._anfrage("GET", "/doks?sammlung=ich") or {}
        return next((d.get("daten") for d in j.get("doks") or [] if d.get("id") == "einstellungen"), None)

    def schreiben(self, name, inhalt, lauf, stand, lauf_zeile=None):
        roh = json.dumps(inhalt, ensure_ascii=False)
        daten = {"dateien": [{"name": name, "inhalt": inhalt, "groesse": len(roh.encode("utf-8")), "lauf": lauf, "stand": stand}]}
        if lauf_zeile:
            daten["lauf"] = lauf_zeile
        return self._anfrage("POST", "/schreiben", daten, zeit=120)
