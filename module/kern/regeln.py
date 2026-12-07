# -*- coding: utf-8 -*-
"""Regel-Alarme des Kerns: reine Funktionen über den Dateien der Pipeline. Schwellen aus standard.json → regeln,
persönliche Abweichungen aus Supabase (kern-einstellungen). Keine Kauf- oder Verkaufsaufforderung, nur Hinweise."""
import datetime as dt

from .inbox import alarm


def pct(x, d=1):
    return ('+' if x > 0 else '−' if x < 0 else '') + f'{abs(x) * 100:.{d}f} %'


def _woche(tag):
    j, w, _ = dt.date.fromisoformat(tag[:10]).isocalendar()
    return f'{j}-W{w:02d}'


def bewegung(kurse, r, zeit):
    out = []
    for sym, k in ((kurse or {}).get('titel') or {}).items():
        if k.get('veraltet') or not k.get('tag'):
            continue
        rollen = k.get('rollen') or []
        name = k.get('name') or sym
        if 'position' in rollen or 'watchlist' in rollen:
            grenze = (r['tagesbewegung_position_pct'] if 'position' in rollen else r['tagesbewegung_watchlist_pct']) / 100
            if k.get('r1t') is not None and abs(k['r1t']) >= grenze:
                out.append(alarm('kern', 'bewegung', f"{sym}:{k['tag']}", 'warn' if 'position' in rollen else 'info',
                                 f"{name}: {pct(k['r1t'])} am {_tagCH(k['tag'])}",
                                 f"Tagesbewegung über der Schwelle von {grenze * 100:.0f} %. Woche {pct(k['r5t']) if k.get('r5t') is not None else '–'}.",
                                 zeit, sym, 'titel'))
        if 'position' in rollen:
            g5 = r['wochenbewegung_position_pct'] / 100
            if k.get('r5t') is not None and abs(k['r5t']) >= g5:
                out.append(alarm('kern', 'woche', f"{sym}:{_woche(k['tag'])}", 'warn', f"{name}: {pct(k['r5t'])} in fünf Handelstagen",
                                 f"Wochenbewegung über der Schwelle von {g5 * 100:.0f} %.", zeit, sym, 'titel'))
            if k.get('neues_tief'):
                out.append(alarm('kern', 'tief52', f"{sym}:{_woche(k['tag'])}", 'warn', f"{name}: neues 52-Wochen-Tief",
                                 f"Schlusskurs {k['kurs']:g} {k.get('cur') or ''} am {_tagCH(k['tag'])}".replace('  ', ' '), zeit, sym, 'titel'))
            if k.get('neues_hoch'):
                out.append(alarm('kern', 'hoch52', f"{sym}:{_woche(k['tag'])}", 'info', f"{name}: neues 52-Wochen-Hoch",
                                 f"Schlusskurs {k['kurs']:g} {k.get('cur') or ''} am {_tagCH(k['tag'])}".replace('  ', ' '), zeit, sym, 'titel'))
    return out


def _tagCH(tag):
    return f'{tag[8:10]}.{tag[5:7]}.'


def termine(kalender, kurse, r, heute, zeit):
    out = []
    titel = (kurse or {}).get('titel') or {}
    for t in (kalender or {}).get('termine') or []:
        try:
            tage = (dt.date.fromisoformat(t['datum'][:10]) - heute).days
        except Exception:
            continue
        if t.get('art') == 'Zahlen' and t.get('sym'):
            k = titel.get(t['sym']) or {}
            if 'position' in (k.get('rollen') or []) and 0 <= tage <= r['zahlen_vorlauf_tage']:
                wann = 'heute' if tage == 0 else 'morgen' if tage == 1 else f'in {tage} Tagen'
                out.append(alarm('kern', 'zahlen', f"{t['sym']}:{t['datum'][:10]}", 'info', f"{k.get('name') or t['sym']}: Zahlen {wann}",
                                 f"Quartalszahlen am {_tagCH(t['datum'])}{' (Termin geschätzt)' if t.get('geschaetzt') else ''}", zeit, t['sym'], 'titel'))
        elif t.get('art') == 'Makro' and 0 <= tage <= r['makro_vorlauf_tage']:
            wann = 'heute' if tage == 0 else 'morgen' if tage == 1 else f'in {tage} Tagen'
            kurz = ''.join(c for c in str(t.get('text') or '').lower() if c.isalnum())[:40] or 'termin'
            out.append(alarm('kern', 'makro', f"{t['datum'][:10]}:{kurz}", 'info', f"{t.get('text')}: {wann}",
                             f"Makrotermin am {_tagCH(t['datum'])}", zeit, None, 'termine'))
    return out


def prognosemaerkte(pm, r, zeit):
    out = []
    for m in (pm or {}).get('maerkte') or []:
        d = m.get('d7')
        if d is None or abs(d) < r['pm_bewegung_punkte_7t'] or m.get('geschlossen'):
            continue
        betrifft = ', '.join(m.get('betrifft') or [])
        out.append(alarm('kern', 'pm', f"{m['slug'][:90]}:{_woche(zeit)}", 'warn' if m.get('verknuepft') else 'info',
                         f"Prognosemarkt {'+' if d > 0 else '−'}{abs(d):.0f} Punkte in 7 Tagen",
                         f"{m.get('frage')} Jetzt {m['ja'] * 100:.0f} %." + (f" Betrifft {betrifft}." if betrifft else ''), zeit, None, 'm-kern-maerkte'))
    return out


def insider(ins, kurse, r, zeit):
    out = []
    titel = (kurse or {}).get('titel') or {}
    for sym, s in ((ins or {}).get('titel') or {}).items():
        if (s.get('kaeufer') or 0) >= r['insider_kaeufer_30t']:
            name = (titel.get(sym) or {}).get('name') or sym
            out.append(alarm('kern', 'insider', f"{sym}:{zeit[:7]}", 'info', f"{name}: {s['kaeufer']} Insider kaufen",
                             f"{s['kaeufe']} Käufe am offenen Markt für rund USD {s['kauf_usd']:,.0f} seit {_tagCH(s.get('seit') or zeit)} (SEC Form 4)".replace(',', "'"),
                             zeit, sym, 'titel'))
    return out


def makro(fred, kurse, r, zeit):
    out = []
    reihen = {x['id']: x for x in (fred or {}).get('reihen') or []}
    k = reihen.get('T10Y2Y')
    if k and k.get('vorher') is not None and (k['wert'] < 0) != (k['vorher'] < 0):
        out.append(alarm('kern', 'zinskurve', k['datum'], 'warn', 'US-Zinskurve wechselt das Vorzeichen',
                         f"10 Jahre minus 2 Jahre: {k['wert']:+.2f} Punkte (vorher {k['vorher']:+.2f}).".replace('-', '−'), zeit, None, 'm-kern-maerkte'))
    vix = ((kurse or {}).get('titel') or {}).get('^VIX')
    if vix and not vix.get('veraltet') and vix.get('kurs') is not None and vix['kurs'] >= r['vix_ab']:
        out.append(alarm('kern', 'vix', _woche(vix['tag']), 'warn', f"VIX bei {vix['kurs']:.0f}",
                         f"Die erwartete Schwankung am US-Markt liegt über {r['vix_ab']:.0f}.", zeit, None, 'm-kern-maerkte'))
    return out


def betrieb(status, r, zeit):
    out = []
    for name, q in ((status or {}).get('quellen') or {}).items():
        if (q.get('fehler_in_folge') or 0) >= r['quelle_fehler_in_folge']:
            out.append(alarm('kern', 'quelle', f'{name}:{zeit[:10]}', 'warn', f'Datenquelle «{name}» gestört',
                             f"{q['fehler_in_folge']} Läufe in Folge ohne Erfolg. Letzter Erfolg: {(q.get('letzter_erfolg') or 'nie')[:16].replace('T', ' ')}. {q.get('text') or ''}".strip(),
                             zeit, None, 'zentrale'))
    return out


def alle(dateien, r, jetzt):
    """dateien: {'kurse','kalender','polymarket','insider','fred','status'} (fehlende Teile sind None)."""
    zeit = jetzt.replace(microsecond=0).isoformat()
    d = dateien
    return (bewegung(d.get('kurse'), r, zeit) + termine(d.get('kalender'), d.get('kurse'), r, jetzt.date(), zeit)
            + prognosemaerkte(d.get('polymarket'), r, zeit) + insider(d.get('insider'), d.get('kurse'), r, zeit)
            + makro(d.get('fred'), d.get('kurse'), r, zeit) + betrieb(d.get('status'), r, zeit))
