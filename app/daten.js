export const CFG = {
    url: "https://nnfrnhyitpbrbpjnmgfp.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5uZnJuaHlpdHBicmJwam5tZ2ZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1NDAxODMsImV4cCI6MjExMDExNjE4M30.z8W82Iud-IjFmLd-Eu-nQHA_sSNrvP7Ti0nDpeOWZe0",
};
export const TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("test");
const SPEICHER = "tw3-stand";
let sb = null;
export function client() {
    if (!sb && !TEST) {
        sb = window.supabase.createClient(CFG.url, CFG.key, {
            auth: { persistSession: true, autoRefreshToken: true, storageKey: "trendwerk3-auth", detectSessionInUrl: false },
        });
    }
    return sb;
}
export function gespeichert() {
    try {
        const t = localStorage.getItem(SPEICHER);
        return t ? JSON.parse(t) : null;
    }
    catch {
        return null;
    }
}
function speichern(d) { try {
    localStorage.setItem(SPEICHER, JSON.stringify(d));
}
catch { } }
export function vergessen() { try {
    localStorage.removeItem(SPEICHER);
}
catch { } }
async function q(p) {
    const { data, error } = await p;
    if (error)
        throw new Error(error.message);
    return (data || []);
}
async function alle(bau) {
    const aus = [];
    for (let a = 0;; a += 1000) {
        const z = await q(bau(a, a + 999));
        aus.push(...z);
        if (z.length < 1000)
            break;
    }
    return aus;
}
export function callsZusammen(calls, ausgaben, ereignisse, stand) {
    const zeit = new Map(ausgaben.map((a) => [a.id, a.veroeffentlicht_at]));
    const st = new Map(stand.map((s) => [s.id, s.daten]));
    return calls.map((c) => ({ ...c, veroeffentlicht_at: zeit.get(c.ausgabe_id) || c.erstellt_at, stand: st.get(c.id) ?? null,
        ereignisse: ereignisse.filter((e) => e.call_id === c.id) }));
}
export function trennen(alle, korrekturen) {
    const ausgaben = [], ersetzte = [];
    for (const a of alle) {
        const k = korrekturen.find((x) => x.ausgabe_id === a.id && alle.some((y) => y.id === x.ersetzt_durch));
        if (k)
            ersetzte.push({ ...a, ersetzt_durch: k.ersetzt_durch });
        else
            ausgaben.push(a);
    }
    return { ausgaben, ersetzte };
}
export async function laden() {
    if (TEST) {
        const { beispiel } = await import("./beispiel.js");
        return beispiel();
    }
    const s = client();
    const [alleAusgaben, calls, ereignisse, stand, zt, fragen, anfragen, laeufe, statut, einst, inst, edgar, korrekturen] = await Promise.all([
        alle((a, b) => s.from("zt_ausgaben").select("*").order("veroeffentlicht_at", { ascending: false }).range(a, b)),
        alle((a, b) => s.from("zt_calls").select("*").order("id").range(a, b)),
        alle((a, b) => s.from("zt_call_ereignisse").select("*").order("id").range(a, b)),
        alle((a, b) => s.from("zt_prognose_stand").select("quelle,id,daten").range(a, b)),
        q(s.from("zt_stand").select("schluessel,daten,aktualisiert_at")),
        q(s.from("zt_fragen").select("*").order("gestellt_at")),
        q(s.from("zt_anfragen").select("*").order("gestellt_at", { ascending: false })),
        q(s.from("zt_laeufe").select("*").order("start_at", { ascending: false }).limit(60)),
        q(s.from("zt_statut").select("*").order("vorgeschlagen_at", { ascending: false })),
        q(s.from("zt_einstellungen").select("schluessel,wert")),
        q(s.from("zt_instrumente").select("symbol,name,waehrung,thema,region,benchmark,saxo,handelbar,umsatz_chf")),
        q(s.from("zt_daten").select("schluessel,datum,wert,url")
            .eq("quelle", "edgar").order("datum", { ascending: false }).limit(80)).catch(() => []),
        q(s.from("zt_korrekturen").select("ausgabe_id,ersetzt_durch")).catch(() => []),
    ]);
    const { ausgaben, ersetzte } = trennen(alleAusgaben, korrekturen);
    const insider = {};
    for (const z of edgar)
        if (!insider[z.schluessel])
            insider[z.schluessel] = { ...z.wert, datum: z.datum, url: z.url };
    const standKarte = {};
    for (const z of zt)
        standKarte[z.schluessel] = { ...z.daten, _aktualisiert_at: z.aktualisiert_at };
    const d = {
        ausgaben, ersetzte, calls: callsZusammen(calls, alleAusgaben, ereignisse, stand.filter((x) => x.quelle === "autor")), stand: standKarte,
        fragen, anfragen, anfrage_stand: Object.fromEntries(stand.filter((x) => x.quelle === "anfrage").map((x) => [x.id, x.daten])),
        verzicht_stand: Object.fromEntries(stand.filter((x) => x.quelle === "verzicht").map((x) => [x.id, x.daten])),
        laeufe, statut, einstellungen: Object.fromEntries(einst.map((e) => [e.schluessel, e.wert])), instrumente: inst, geladen: new Date().toISOString(), insider,
    };
    speichern(d);
    return d;
}
const faktCache = new Map();
export async function fakten(ids, ausgabe) {
    const fehlend = ids.filter((i) => !faktCache.has(i));
    if (TEST) {
        const { beispielFakten } = await import("./beispiel.js");
        for (const f of beispielFakten())
            faktCache.set(f.id, f);
    }
    else if (ausgabe || fehlend.length) {
        const s = client();
        const z = ausgabe ? await q(s.from("zt_fakten").select("*").eq("ausgabe_id", ausgabe)) : [];
        const rest = fehlend.filter((i) => !z.some((f) => f.id === i));
        const z2 = rest.length ? await q(s.from("zt_fakten").select("*").in("id", rest.slice(0, 300))) : [];
        for (const f of [...z, ...z2])
            faktCache.set(f.id, f);
    }
    return new Map(ids.filter((i) => faktCache.has(i)).map((i) => [i, faktCache.get(i)]));
}
const kursCache = new Map();
export async function kurse(symbole, seit) {
    const aus = {};
    const fehlend = symbole.filter((s) => !kursCache.has(`${s}|${seit}`));
    if (fehlend.length) {
        let z;
        if (TEST) {
            const { beispielKurse } = await import("./beispiel.js");
            z = beispielKurse(fehlend, seit);
        }
        else {
            const s = client();
            z = await alle((a, b) => s.from("zt_kurse").select("symbol,datum,eroeffnung,hoch,tief,schluss,dividende,waehrung")
                .in("symbol", fehlend).gte("datum", seit).order("symbol").order("datum").range(a, b));
        }
        for (const sym of fehlend)
            kursCache.set(`${sym}|${seit}`, z.filter((x) => x.symbol === sym));
    }
    for (const s of symbole)
        aus[s] = kursCache.get(`${s}|${seit}`) || [];
    return aus;
}
export async function frageStellen(bezug_art, bezug_id, frage) {
    if (TEST)
        return { id: crypto.randomUUID(), bezug_art, bezug_id, frage, status: "offen", quellen: [], gestellt_at: new Date().toISOString() };
    const { data, error } = await client().from("zt_fragen").insert({ bezug_art, bezug_id, frage }).select("*").single();
    if (error)
        throw new Error(error.message);
    return data;
}
export async function anfrageStellen(symbol, name) {
    if (TEST)
        return { id: crypto.randomUUID(), symbol, name, status: "offen", gestellt_at: new Date().toISOString() };
    const { data, error } = await client().from("zt_anfragen").insert({ symbol, name }).select("*").single();
    if (error)
        throw new Error(error.message);
    return data;
}
export async function einstellungSetzen(schluessel, wert) {
    if (TEST)
        return;
    const { error } = await client().from("zt_einstellungen").upsert({ schluessel, wert, aktualisiert_at: new Date().toISOString() }, { onConflict: "schluessel" });
    if (error)
        throw new Error(error.message);
}
export async function instrumentSetzen(symbol, felder) {
    if (TEST)
        return;
    const { error } = await client().from("zt_instrumente").update({ ...felder, aktualisiert_at: new Date().toISOString() }).eq("symbol", symbol);
    if (error)
        throw new Error(error.message);
}
export async function zuordnungSetzen(trade_id, art, call_id) {
    if (TEST)
        return;
    const { error } = await client().from("zt_zuordnung").upsert({ trade_id, art, call_id, gesetzt_at: new Date().toISOString() }, { onConflict: "trade_id" });
    if (error)
        throw new Error(error.message);
}
export async function statutEntscheiden(version, ja) {
    if (TEST)
        return;
    const { error } = await client().rpc("zt_statut_entscheiden", { v: version, ja });
    if (error)
        throw new Error(error.message);
}
export async function quellenSchluesselStand() {
    if (TEST)
        return { massive: null, eodhd: "2026-12-11T11:00:00Z" };
    const { data, error } = await client().rpc("zt_quellen_schluessel_stand");
    if (error)
        throw new Error(error.message);
    return (data || {});
}
export async function quellenSchluesselSetzen(n, w) {
    if (TEST)
        return;
    const { error } = await client().rpc("zt_quellen_schluessel_setzen", { n, w });
    if (error)
        throw new Error(error.message);
}
