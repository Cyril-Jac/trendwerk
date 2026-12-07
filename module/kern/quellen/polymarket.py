# -*- coding: utf-8 -*-
"""Polymarket (Gamma API, nur lesen, keine Wetten): Märkte über Slug oder Suche."""
import json
import re

GAMMA = 'https://gamma-api.polymarket.com'
SLUG = re.compile(r'^[a-z0-9][a-z0-9-]{2,160}$')


def zahl(x):
    try:
        return float(x)
    except Exception:
        return 0.0


def ja_preis(m):
    try:
        preise = m.get('outcomePrices') or '[]'
        namen = m.get('outcomes') or '["Yes","No"]'
        preise = json.loads(preise) if isinstance(preise, str) else preise
        namen = [str(n).lower() for n in (json.loads(namen) if isinstance(namen, str) else namen)]
        p = float(preise[namen.index('yes') if 'yes' in namen else 0])
        return round(p, 4) if 0 <= p <= 1 else None
    except Exception:
        return None


def markt_zeile(m, thema, ereignis=None, verknuepft=False, suche=None):
    p = ja_preis(m)
    if p is None or not m.get('slug'):
        return None
    return {'thema': str(thema or '')[:60], 'suche': suche, 'ereignis': str(ereignis or m.get('groupItemTitle') or m.get('question') or '')[:200],
            'frage': str(m.get('question') or '')[:300], 'slug': str(m['slug'])[:160], 'ende': str(m.get('endDate') or '')[:10], 'ja': p,
            'volumen_usd': round(zahl(m.get('volumeNum') or m.get('volume'))), 'liquiditaet_usd': round(zahl(m.get('liquidityNum') or m.get('liquidity'))),
            'geschlossen': bool(m.get('closed')), 'verknuepft': bool(verknuepft)}


def suche_lesen(d, thema, suche, min_liq=0, pro_suche=3):
    """Antwort von /public-search → die liquidesten offenen Märkte."""
    kand = []
    for e in (d or {}).get('events') or []:
        if not isinstance(e, dict) or e.get('closed'):
            continue
        for m in e.get('markets') or []:
            if not isinstance(m, dict) or m.get('closed') or m.get('active') is False:
                continue
            if zahl(m.get('liquidityNum') or m.get('liquidity')) < min_liq:
                continue
            if not m.get('endDate') and e.get('endDate'):
                m = dict(m, endDate=e.get('endDate'))
            z = markt_zeile(m, thema, e.get('title'), suche=suche)
            if z:
                kand.append(z)
    kand.sort(key=lambda k: -k['volumen_usd'])
    return kand[:pro_suche]


def verknuepfte_slugs(steckbriefe, kriterien):
    """Slugs, die Steckbriefe als Aussenrisiko (pm.slug) oder Bruchkriterium (slug) nennen. Rückgabe {slug: [sym, …]}."""
    out = {}

    def dazu(slug, sym):
        slug = str(slug or '')
        if SLUG.match(slug):
            out.setdefault(slug, [])
            if sym and sym not in out[slug]:
                out[slug].append(sym)

    for b in steckbriefe or []:
        if not isinstance(b, dict):
            continue
        for r in b.get('aussenrisiken') or []:
            if isinstance(r, dict) and isinstance(r.get('pm'), dict):
                dazu(r['pm'].get('slug'), b.get('sym'))
        for k in b.get('bruch') or []:
            if isinstance(k, dict):
                dazu(k.get('slug'), b.get('sym'))
    for z in kriterien or []:
        for k in (z.get('bruch') or []) if isinstance(z, dict) else []:
            if isinstance(k, dict):
                dazu(k.get('slug'), z.get('sym'))
    return out


def holen(netz, cfg, steckbriefe, kriterien, pause=lambda s: None):
    maerkte, gesehen, fehler = [], set(), 0
    for f in cfg.get('pm_suchen') or []:
        if not isinstance(f, dict) or not f.get('suche'):
            continue
        try:
            d = netz.get_json(GAMMA + '/public-search', params={'q': str(f['suche'])[:80]})
        except Exception:
            fehler += 1
            continue
        for z in suche_lesen(d, f.get('thema'), f['suche'], cfg.get('pm_min_liquiditaet_usd', 0), int(cfg.get('pm_pro_suche', 3))):
            if z['slug'] not in gesehen:
                gesehen.add(z['slug'])
                maerkte.append(z)
        pause(1.0)
    for slug, syms in verknuepfte_slugs(steckbriefe, kriterien).items():
        if slug in gesehen:
            for z in maerkte:
                if z['slug'] == slug:
                    z['verknuepft'], z['betrifft'] = True, syms
            continue
        try:
            d = netz.get_json(GAMMA + '/markets', params={'slug': slug})
        except Exception:
            fehler += 1
            continue
        m = d[0] if isinstance(d, list) and d else None
        z = markt_zeile(m, 'Verknüpft', verknuepft=True) if isinstance(m, dict) else None
        if z:
            z['betrifft'] = syms
            gesehen.add(slug)
            maerkte.append(z)
        pause(0.4)
    return maerkte, fehler


def verlauf_fortschreiben(alt, maerkte, heute, tage=90):
    """Verlauf {slug: [[datum, ja], …]} um den heutigen Wert ergänzen; pro Tag ein Wert, höchstens `tage` Einträge."""
    v = {s: [list(x) for x in r if isinstance(x, (list, tuple)) and len(x) == 2] for s, r in (alt or {}).items() if isinstance(r, list)}
    for m in maerkte:
        r = [x for x in v.get(m['slug'], []) if x[0] != heute]
        r.append([heute, m['ja']])
        v[m['slug']] = sorted(r)[-tage:]
    aktiv = {m['slug'] for m in maerkte}
    return {s: r for s, r in v.items() if s in aktiv or (r and r[-1][0] >= _vor(heute, tage))}


def _vor(heute, tage):
    import datetime as dt
    return (dt.date.fromisoformat(heute) - dt.timedelta(days=tage)).isoformat()


def aenderungen(maerkte, verlauf, heute):
    """Setzt je Markt d7 und d30 (Veränderung in Punkten gegen den Stand vor 7 bzw. 30 Tagen, sonst None)."""
    for m in maerkte:
        r = verlauf.get(m['slug']) or []
        for feld, tage in (('d7', 7), ('d30', 30)):
            grenze = _vor(heute, tage)
            alt = [x for x in r if x[0] <= grenze]
            m[feld] = round((m['ja'] - alt[-1][1]) * 100, 1) if alt else None
    return maerkte
