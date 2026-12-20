export const ZEITRAEUME = [["1W", "1W"], ["1M", "1M"], ["3M", "3M"], ["YTD", "YTD"], ["MAX", "Max"]];
export function zeitraumAb(z, bis, erster) {
    const d = new Date(bis + "T12:00:00Z");
    if (z === "1W")
        d.setUTCDate(d.getUTCDate() - 7);
    else if (z === "1M")
        d.setUTCMonth(d.getUTCMonth() - 1);
    else if (z === "3M")
        d.setUTCMonth(d.getUTCMonth() - 3);
    else if (z === "YTD")
        return `${Number(bis.slice(0, 4)) - 1}-12-31` < erster ? erster : `${Number(bis.slice(0, 4)) - 1}-12-31`;
    else
        return erster;
    const ab = d.toISOString().slice(0, 10);
    return ab < erster ? erster : ab;
}
function start(daten, ab) {
    let i = 0;
    for (let j = 0; j < daten.length; j++)
        if (daten[j] <= ab)
            i = j;
    return i;
}
function schattenIndex(v, schatten) {
    const fluss = new Map();
    for (let i = 1; i < v.depot.length; i++) {
        const a = v.depot[i - 1], b = v.depot[i];
        fluss.set(b.datum, b.wert - a.wert * (b.index / a.index));
    }
    const aus = new Map();
    let idx = 1;
    schatten.forEach((p, i) => {
        if (i > 0) {
            const vor = schatten[i - 1];
            idx *= vor.wert ? (p.wert - (fluss.get(p.datum) ?? 0)) / vor.wert : 1;
        }
        aus.set(p.datum, idx);
    });
    return aus;
}
export function bereich(v, z) {
    const dep = v.depot;
    if (dep.length < 2)
        return null;
    const bis = dep[dep.length - 1].datum;
    const ab = zeitraumAb(z, bis, dep[0].datum);
    const i0 = start(dep.map((p) => p.datum), ab);
    const teil = dep.slice(i0);
    const welt = schattenIndex(v, v.welt), kern = schattenIndex(v, v.kern);
    const reihe = (m) => {
        const basis = m.get(teil[0].datum);
        return basis ? teil.filter((p) => m.has(p.datum)).map((p) => ({ d: p.datum, v: m.get(p.datum) / basis - 1 })) : [];
    };
    const depot = teil.map((p) => ({ d: p.datum, v: p.index / teil[0].index - 1 }));
    let gewinn = 0;
    for (let i = 1; i < teil.length; i++)
        gewinn += teil[i - 1].wert * (teil[i].index / teil[i - 1].index - 1);
    const w = reihe(welt), k = reihe(kern);
    const wertAm = (r, d) => r.find((x) => x.datum === d)?.wert;
    const w0 = wertAm(v.welt, teil[0].datum), w1 = wertAm(v.welt, bis);
    const vorsprung = w0 != null && w1 != null ? (teil[teil.length - 1].wert - teil[0].wert) - (w1 - w0) : null;
    const rendite = { depot: depot[depot.length - 1].v, welt: w.length > 1 ? w[w.length - 1].v : null, kern: k.length > 1 ? k[k.length - 1].v : null };
    const jahre = (Date.parse(bis) - Date.parse(teil[0].datum)) / (365.25 * 864e5);
    const pa = (r) => (r == null || jahre < 0.999 || r <= -1 ? null : Math.pow(1 + r, 1 / jahre) - 1);
    return {
        ab: teil[0].datum, bis, depot, welt: w, kern: k, rendite,
        proJahr: { depot: pa(rendite.depot), welt: pa(rendite.welt), kern: pa(rendite.kern) },
        gewinnChf: Math.round(gewinn * 100) / 100, vorsprungChf: vorsprung == null ? null : Math.round(vorsprung * 100) / 100,
    };
}
export function letzterTag(v) {
    const d = v.depot;
    if (d.length < 2)
        return null;
    const a = d[d.length - 2], b = d[d.length - 1];
    const r = b.index / a.index - 1;
    return { datum: b.datum, chf: Math.round(a.wert * r * 100) / 100, pct: r };
}
export function basisChf(p) { return p.art === "CFD" ? p.engagement_chf : p.wert_chf; }
export function tagPosition(p, zeilen, fx, bis) {
    const z = zeilen.filter((x) => !bis || x.datum <= bis);
    if (z.length < 2)
        return null;
    const a = z[z.length - 2], b = z[z.length - 1];
    const fxAm = (d) => { if (!fx)
        return 1; let k = null; for (const x of fx)
        if (x.datum <= d)
            k = x.schluss; return k ?? fx[0]?.schluss ?? 1; };
    if (!a.schluss || !fxAm(a.datum))
        return null;
    const pct = (b.schluss * fxAm(b.datum)) / (a.schluss * fxAm(a.datum)) - 1;
    const heute = basisChf(p);
    return { datum: b.datum, pct, chf: Math.round((heute - heute / (1 + pct)) * 100) / 100 };
}
export function beweger(zeilen) {
    const mit = zeilen.filter((z) => z.tag && Math.abs(z.tag.chf) >= 0.5);
    return {
        hoch: mit.filter((z) => z.tag.chf > 0).sort((a, b) => b.tag.chf - a.tag.chf).slice(0, 2),
        tief: mit.filter((z) => z.tag.chf < 0).sort((a, b) => a.tag.chf - b.tag.chf).slice(0, 2),
    };
}
export function aufteilung(teile, cash) {
    const sortiert = teile.filter((t) => (t.gewicht || 0) > 0).map((t) => ({ name: t.name, gewicht: t.gewicht }))
        .sort((a, b) => b.gewicht - a.gewicht);
    const n = sortiert.length <= 6 ? sortiert.length : 5;
    const haupt = sortiert.slice(0, n), rest = sortiert.slice(n), c = Math.max(0, cash || 0);
    const liste = haupt.map((t, i) => ({ name: t.name, g: t.gewicht, k: i < 5 ? `k${i}` : "kw" }));
    if (rest.length)
        liste.push({ name: "Weitere", g: rest.reduce((s, t) => s + t.gewicht, 0), k: "kw", weitere: true });
    if (c > 0)
        liste.push({ name: "Cash", g: c, k: "kc" });
    return { liste, rest };
}
export function gvVon(p) {
    if (p.bilanz)
        return { chf: p.bilanz.total_chf, pct: p.bilanz.pct, zerlegt: true };
    const z = p.zerlegung;
    if (z)
        return { chf: z.total_chf, pct: z.pct, zerlegt: z.vollstaendig };
    const gv = p.gv_chf || 0;
    return { chf: gv, pct: p.einstand_chf > 0 ? gv / p.einstand_chf : null, zerlegt: false };
}
export function gvSumme(ps) {
    const s = { total: 0, kurs: 0, waehrung: 0, kosten: 0, dividenden: 0, finanzierung: 0, kasse: { total: 0, investiert: 0, pct: null },
        cfd: { total: 0, kurs: 0, kosten: 0, finanzierung: 0, n: 0 }, zerlegt: ps.length > 0, bilanz: ps.length > 0 };
    for (const p of ps) {
        const z = p.zerlegung, b = p.bilanz, g = gvVon(p);
        const cfd = b ? p.art === "CFD" : z?.art === "cfd" || (!z && p.art === "CFD");
        s.total += g.chf;
        if (!g.zerlegt)
            s.zerlegt = false;
        if (!b)
            s.bilanz = false;
        const kurs = b ? b.kurs_chf ?? b.kurs_und_waehrung_chf : z ? z.kurs_chf : p.gv_chf || 0;
        const kosten = b ? -b.gebuehren_chf : z?.kosten_chf || 0;
        s.kurs += kurs;
        s.waehrung += b ? (b.kurs_chf != null ? b.waehrung_chf || 0 : 0) : z?.waehrung_chf || 0;
        s.kosten += kosten;
        if (b) {
            s.dividenden += b.dividenden_chf + b.uebrige_chf;
            s.finanzierung += -b.finanzierung_chf;
        }
        if (cfd) {
            s.cfd.n += 1;
            s.cfd.total += g.chf;
            s.cfd.kurs += kurs;
            s.cfd.kosten += kosten;
            s.cfd.finanzierung += b ? -b.finanzierung_chf : 0;
        }
        else {
            s.kasse.total += g.chf;
            s.kasse.investiert += b ? b.eingesetzt_chf || 0 : z ? z.investiert_chf || 0 : Math.max(0, p.einstand_chf || 0);
        }
    }
    s.kasse.pct = s.kasse.investiert > 0 ? s.kasse.total / s.kasse.investiert : null;
    return s;
}
export function depotTag(zeilen) {
    const mit = zeilen.filter((z) => z.tag);
    if (!mit.length)
        return null;
    const datum = mit.map((z) => z.tag.datum).sort().pop();
    const chf = Math.round(mit.reduce((s, z) => s + z.tag.chf, 0) * 100) / 100;
    const vorher = mit.reduce((s, z) => s + z.p.wert_chf, 0) - chf;
    const sortiert = mit.slice().sort((a, b) => b.tag.chf - a.tag.chf);
    const hoch = sortiert[0].tag.chf >= 0.5 ? sortiert[0] : null, tief = sortiert[sortiert.length - 1].tag.chf <= -0.5 ? sortiert[sortiert.length - 1] : null;
    return { datum, chf, pct: vorher > 0 ? chf / vorher : null, hoch, tief, n: mit.length };
}
export function anteilAmDepot(p, depotwert) { return p.art === "CFD" || depotwert <= 0 ? null : p.wert_chf / depotwert; }
export function anteileNach(ps, cash, sicht) {
    const m = new Map();
    let summe = Math.max(0, cash);
    for (const p of ps) {
        const k = (sicht === "thema" ? p.thema : sicht === "region" ? p.region : sicht === "waehrung" ? (p.waehrung || "CHF").toUpperCase() : p.art) || "ohne Zuordnung";
        const e = Math.abs(p.engagement_chf || p.wert_chf || 0);
        m.set(k, (m.get(k) || 0) + e);
        summe += e;
    }
    return { teile: [...m].map(([name, w]) => ({ name, gewicht: summe > 0 ? w / summe : null })), cash: summe > 0 ? Math.max(0, cash) / summe : null };
}
