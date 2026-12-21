"""Echte Abrufe der Prognosemärkte, wie sie das Werk für die Treiber macht (Polymarket, Kalshi; ohne Schlüssel).
    python werkzeug/quellen_live.py URL [AUSPRÄGUNG] [FRAGE]     zeigt den Wert oder die Auswahl, wenn es mehrdeutig ist"""
import re
import sys
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from werk import quellen  # noqa: E402


def hole(u, p):
    r = requests.get(u, params=p, timeout=30)
    r.raise_for_status()
    return r.json()


def zeige(url, auspraegung=None, frage=None):
    r = quellen.treiber_markt(hole, {"url": url, "auspraegung": auspraegung, "frage": frage})
    print("OK " if r else "-- ", url, "|", auspraegung, "|", {k: r[1].get(k) for k in ("frage", "ja", "ende", "slug")} if r else "mehrdeutig oder nicht gefunden")
    if not r:
        pm = re.search(r"polymarket\.com/event/([\w-]+)", url)
        if pm:
            for e in hole(f"{quellen.GAMMA}/events", {"slug": pm.group(1)}):
                for m in e.get("markets", [])[:12]:
                    print("     ", m.get("groupItemTitle"), "|", m.get("question"), "|", quellen.ja_preis(m))
        else:
            for m in hole(f"{quellen.KALSHI}/markets", {"series_ticker": url.rsplit("/", 1)[1].upper(), "status": "open", "limit": 200}).get("markets", [])[:20]:
                print("     ", m.get("yes_sub_title"), "|", m.get("title"), "|", m.get("last_price_dollars"), "|", m.get("ticker"))
    return bool(r)


if __name__ == "__main__":
    sys.exit(0 if zeige(*sys.argv[1:4]) else 1)
