# -*- coding: utf-8 -*-
"""Rechenkern: Zeitreihen ausrichten, Renditen, Regression, Risikomasse. Reine Funktionen, nur numpy."""
import numpy as np

TAGE_JAHR = 252


def reihe(t, c):
    """Unix-Zeitstempel und Schlusskurse -> (Tage als datetime64[D], Kurse), ein Wert je Tag, aufsteigend."""
    tage = np.asarray(t, dtype="int64").astype("datetime64[s]").astype("datetime64[D]")
    kurs = np.asarray(c, dtype=float)
    gut = np.isfinite(kurs) & (kurs > 0)
    tage, kurs = tage[gut], kurs[gut]
    if not len(tage):
        return tage, kurs
    ordnung = np.argsort(tage, kind="stable")
    tage, kurs = tage[ordnung], kurs[ordnung]
    letzter = np.r_[tage[1:] != tage[:-1], True]
    return tage[letzter], kurs[letzter]


def kalender(reihen, von=None):
    """Gemeinsamer Kalender: alle Werktage, an denen mindestens eine Reihe einen Kurs hat."""
    alle = np.unique(np.concatenate([r[0] for r in reihen if len(r[0])]))
    wt = (alle.astype("int64") + 3) % 7          # 0 = Montag
    alle = alle[wt < 5]
    return alle[alle >= np.datetime64(von)] if von is not None else alle


def auf_kalender(kal, tage, kurs):
    """Kurse auf den Kalender legen und vorwärts füllen; vor dem ersten Kurs NaN."""
    aus = np.full(len(kal), np.nan)
    if not len(tage):
        return aus
    pos = np.searchsorted(tage, kal, side="right") - 1
    ok = pos >= 0
    aus[ok] = kurs[pos[ok]]
    aus[kal > tage[-1] + np.timedelta64(7, "D")] = np.nan   # veraltete Reihen nicht endlos fortschreiben
    return aus


def renditen(p, schritt=1):
    """Einfache Renditen einer Kursmatrix (Zeit x Titel) über «schritt» Tage, nicht überlappend, vom Ende her."""
    p = np.asarray(p, dtype=float)
    if schritt > 1:
        p = p[::-1][::schritt][::-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        return p[1:] / p[:-1] - 1.0


def ols(y, x, ridge=0.0):
    """Regression y = a + x·b. Rückgabe (a, b, r2, n, t-Werte von b). Zeilen mit NaN fallen weg."""
    y = np.asarray(y, dtype=float)
    x = np.asarray(x, dtype=float)
    if x.ndim == 1:
        x = x[:, None]
    ok = np.isfinite(y) & np.all(np.isfinite(x), axis=1)
    n, k = int(ok.sum()), x.shape[1]
    if n < k + 3:
        return 0.0, np.zeros(k), 0.0, n, np.zeros(k)
    yy, xx = y[ok], x[ok]
    a = np.c_[np.ones(n), xx]
    straf = np.eye(k + 1) * ridge
    straf[0, 0] = 0.0
    inv = np.linalg.pinv(a.T @ a + straf * n)
    beta = inv @ a.T @ yy
    rest = yy - a @ beta
    ss = float(((yy - yy.mean()) ** 2).sum())
    r2 = 1.0 - float((rest ** 2).sum()) / ss if ss > 0 else 0.0
    s2 = float((rest ** 2).sum()) / max(n - k - 1, 1)
    se = np.sqrt(np.maximum(np.diag(inv) * s2, 1e-18))
    return float(beta[0]), beta[1:], max(r2, 0.0), n, (beta / se)[1:]


def luecken_fuellen(r, markt, rng):
    """Fehlende Renditen einer Spalte durch a + b·Markt + gezogenes Residuum ersetzen (Titel mit kurzer Historie).
    Rückgabe (gefüllte Matrix, Anteil echter Daten je Spalte)."""
    r = np.array(r, dtype=float)
    m = np.asarray(markt, dtype=float)
    echt = np.isfinite(r).mean(axis=0)
    for j in range(r.shape[1]):
        fehlt = ~np.isfinite(r[:, j])
        if not fehlt.any():
            continue
        a, b, _, n, _ = ols(r[:, j], m)
        if n < 30:
            a, b, rest = 0.0, np.array([1.0]), np.zeros(1)
        else:
            ok = ~fehlt & np.isfinite(m)
            rest = r[ok, j] - a - b[0] * m[ok]
        zug = rest[rng.integers(0, len(rest), int(fehlt.sum()))]
        r[fehlt, j] = b[0] * np.nan_to_num(m[fehlt]) + zug   # Alpha nicht fortschreiben: keine erfundene Überrendite
    return r, echt


def var_cvar(x, niveau):
    """Value at Risk und Expected Shortfall (CVaR) einer Renditeverteilung, als negative Zahlen."""
    x = np.asarray(x, dtype=float)
    x = x[np.isfinite(x)]
    if not len(x):
        return 0.0, 0.0
    q = float(np.quantile(x, 1.0 - niveau))
    rand = x[x <= q]
    return q, float(rand.mean()) if len(rand) else q


def drawdowns(wert):
    """Drawdown-Episoden einer Wertreihe: Liste (tiefe, start, tief, ende|None), tiefste zuerst."""
    w = np.asarray(wert, dtype=float)
    gipfel = np.maximum.accumulate(w)
    dd = w / gipfel - 1.0
    aus, i, n = [], 0, len(w)
    while i < n:
        if dd[i] < 0:
            start = i - 1
            j = i
            while j < n and dd[j] < 0:
                j += 1
            tief = start + 1 + int(np.argmin(dd[start + 1:j]))
            aus.append((float(dd[tief]), start, tief, j if j < n else None))
            i = j
        else:
            i += 1
    return sorted(aus, key=lambda e: e[0])


def max_drawdown(pfade):
    """Je Pfad (Zeilen): tiefster Drawdown, Tage Gipfel->Tief, Tage Tief->Erholung (NaN = bis zum Ende nicht erholt)."""
    w = np.asarray(pfade, dtype=float)
    gipfel = np.maximum.accumulate(w, axis=1)
    dd = w / gipfel - 1.0
    tief = dd.argmin(axis=1)
    zeilen = np.arange(len(w))
    tiefe = dd[zeilen, tief]
    hoehe = gipfel[zeilen, tief]
    spalten = np.arange(w.shape[1])[None, :]
    vor = np.where((w >= hoehe[:, None] - 1e-12) & (spalten <= tief[:, None]), spalten, -1).max(axis=1)
    nach = np.where((w >= hoehe[:, None] - 1e-12) & (spalten > tief[:, None]), spalten, w.shape[1] * 2).min(axis=1)
    erholt = np.where(nach < w.shape[1], nach - tief, np.nan).astype(float)
    return tiefe, (tief - vor).astype(float), erholt


def ewma_vol(r, lam=0.94):
    """Annualisierte EWMA-Volatilität je Tag."""
    r = np.nan_to_num(np.asarray(r, dtype=float))
    v = np.empty(len(r))
    s = float(np.var(r[:60])) if len(r) >= 60 else float(np.var(r) if len(r) else 0.0)
    for i, x in enumerate(r):
        s = lam * s + (1 - lam) * x * x
        v[i] = s
    return np.sqrt(v * TAGE_JAHR)


def rund(x, n=4):
    """Für JSON: runden, NaN/inf -> None, numpy -> Python."""
    if isinstance(x, dict):
        return {k: rund(v, n) for k, v in x.items()}
    if isinstance(x, (list, tuple, np.ndarray)):
        return [rund(v, n) for v in x]
    if isinstance(x, (np.bool_, bool)):
        return bool(x)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (float, np.floating)):
        return round(float(x), n) if np.isfinite(x) else None
    if isinstance(x, np.datetime64):
        return str(x)
    return x
