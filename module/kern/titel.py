# -*- coding: utf-8 -*-
"""Welche Titel die Pipeline lädt. Die Liste entsteht zur Laufzeit aus Supabase (data.json, Bruchkriterien, kern-einstellungen),
nie aus dem Repo. Im Repo stehen nur öffentliche Benchmarks und Währungen (standard.json)."""
import json
import re
from pathlib import Path

SYM = re.compile(r'^[A-Za-z0-9^][A-Za-z0-9^=.\-]{0,19}$')
ROLLEN = ('position', 'watchlist', 'benchmark', 'waehrung')


def standard():
    return json.loads((Path(__file__).parent / 'standard.json').read_text(encoding='utf-8'))


def einstellungen_mischen(std, eigene):
    """Eigene Einstellungen (aus Supabase) über die Standardwerte legen. Listen ersetzen, «regeln» wird gemischt."""
    out = json.loads(json.dumps(std))
    if not isinstance(eigene, dict):
        return out
    for k, v in eigene.items():
        if k == 'regeln' and isinstance(v, dict):
            for rk, rv in v.items():
                if isinstance(rv, (int, float)) and not isinstance(rv, bool) and rk in out['regeln']:
                    out['regeln'][rk] = float(rv)
        elif k in ('benchmarks', 'waehrungen', 'fred', 'feeds', 'pm_suchen', 'watchlist_extra', 'fred_kalender') and isinstance(v, list):
            out[k] = v
        elif k in ('news_pro_titel', 'news_tage', 'reihen_jahre', 'max_titel', 'pm_min_liquiditaet_usd', 'pm_pro_suche') and isinstance(v, (int, float)):
            out[k] = v
    return out


def _dazu(u, sym, name, rolle, cur=None):
    sym = str(sym or '').strip()
    if not SYM.match(sym):
        return
    e = u.setdefault(sym, {'sym': sym, 'name': None, 'cur': None, 'rollen': []})
    if name and not e['name']:
        e['name'] = str(name)[:80]
    if cur and not e['cur']:
        e['cur'] = str(cur)[:6]
    if rolle not in e['rollen']:
        e['rollen'].append(rolle)


def universum(data, kriterien, cfg):
    """Alle Titel mit Rollen. Reihenfolge: Positionen, Watchlist, Benchmarks, Währungen (wichtig, falls gekappt wird)."""
    u = {}
    data = data if isinstance(data, dict) else {}
    for p in ((data.get('depot') or {}).get('positionen') or []):
        if isinstance(p, dict):
            _dazu(u, p.get('sym'), p.get('name'), 'position', p.get('cur'))
    for k in kriterien or []:
        if isinstance(k, dict):
            _dazu(u, k.get('sym'), k.get('name'), 'position' if k.get('im_depot') and k.get('sym') in u else 'watchlist', k.get('waehrung'))
    for t in data.get('themen') or []:
        for x in (t.get('titel') or []) if isinstance(t, dict) else []:
            if isinstance(x, dict):
                _dazu(u, x.get('sym'), x.get('name'), 'watchlist', x.get('cur'))
    for sym in (data.get('kurse') or {}):
        _dazu(u, sym, None, 'watchlist')
    for x in cfg.get('watchlist_extra') or []:
        if isinstance(x, dict):
            _dazu(u, x.get('sym'), x.get('name'), 'watchlist')
        else:
            _dazu(u, x, None, 'watchlist')
    for x in cfg.get('benchmarks') or []:
        if isinstance(x, dict):
            _dazu(u, x.get('sym'), x.get('name'), 'benchmark')
    for x in cfg.get('waehrungen') or []:
        if isinstance(x, dict):
            _dazu(u, x.get('sym'), x.get('name'), 'waehrung')
    for e in u.values():   # eine Position ist nicht zusätzlich Watchlist
        if 'position' in e['rollen'] and 'watchlist' in e['rollen']:
            e['rollen'].remove('watchlist')
    rang = {r: i for i, r in enumerate(ROLLEN)}
    liste = sorted(u.values(), key=lambda e: min(rang[r] for r in e['rollen']))
    grenze = int(cfg.get('max_titel') or 250)
    fest = [e for e in liste if e['rollen'][0] != 'watchlist']
    lose = [e for e in liste if e['rollen'][0] == 'watchlist']
    return fest + lose[:max(0, grenze - len(fest))]


def firmen(u):
    """Nur Aktien (Positionen und Watchlist), ohne Indizes, Währungen, Futures und Krypto."""
    return [e for e in u if ('position' in e['rollen'] or 'watchlist' in e['rollen'])
            and not re.search(r'[\^=]|-USD$', e['sym'])]


def us_titel(u):
    """Titel mit US-Listing (Symbol ohne Börsen-Endung), für SEC EDGAR."""
    return [e for e in firmen(u) if re.match(r'^[A-Z]{1,5}(-[A-Z])?$', e['sym'])]
