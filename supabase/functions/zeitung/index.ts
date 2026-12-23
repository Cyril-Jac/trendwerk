// Edge Function «zeitung» – Schnittstelle von Trendwerk 3 (07.12.2026).
//
// Drei Rollen, drei Schlüssel, getrennte Wege:
//   redaktion  (Schlüssel zeitung_redaktion_key)  Zeitung, eigene Calls und Bilanz, Kurse, Datenfakten. NIE Cyrils Daten.
//   auskunft   (Schlüssel zeitung_auskunft_key)   offene Fragen und Anfragen, Zeitung als Kontext, Kurse, Antworten schreiben.
//                                                   Anfragen kommen nur mit dem Symbol (Reinraum: wer fragt und warum, bleibt draussen).
//   werk       (GitHub Actions per OIDC oder trendwerk_key)  Kurse, Bewertung, Depot-Sicht. Einzige Rolle mit Depotdaten.
//
// POST /zeitung/oidc                           OIDC-Ausweis (Audience «zeitung», Cyril-Jac/trendwerk, main) → Laufschlüssel 2 h
// GET  /zeitung/redaktion/lage                 alles, was die Redaktion für eine Ausgabe braucht
// GET  /zeitung/redaktion/kurse?symbole=A,B    Kurse aus dem Archiv, fehlende oder alte frisch von Yahoo (höchstens 12 Symbole)
// GET  /zeitung/{redaktion|auskunft}/suche?q=  gültige Yahoo-Symbole zu einem Namen (Symbole ändern sich)
// GET  /zeitung/redaktion/einreichungen?symbole=A,B[&text=1]  SEC: Kennzahlen und Einreichungen (180 Tage), Text der wichtigen
//                                                 8-K/6-K nur mit text=1 (höchstens 6 Symbole)
// GET  /zeitung/redaktion/treiber?id=T-0001     ein Treiber mit ganzem Verlauf und seinen Fakten
// GET  /zeitung/redaktion/quellen?art=…          Quellen der Recherche (Statut 0.10, Abschnitt 3a): maerkte (q), maerkte_top,
//                                                 news (q, tage), edgar (q, formen, tage), etf (symbol), aufmerksamkeit (artikel),
//                                                 cot (q), notenbanken (tage), termine (tage)
// POST /zeitung/redaktion/veroeffentlichen     Entwurf → Ausgabe mit Calls, Fakten, Haltungen (Zeitstempel vom Server)
// POST /zeitung/redaktion/statut-vorschlag     neue Statut-Fassung vorschlagen (in Kraft erst mit Cyrils Ja in der App)
// POST /zeitung/{redaktion|auskunft|werk}/lauf Laufprotokoll
// GET  /zeitung/auskunft/offen                 offene Fragen (mit Verlauf) und Anfragen (nur Symbol)
// GET  /zeitung/auskunft/kontext?art=&id=      Ausgabe oder Call samt Fakten als Kontext für eine Antwort
// GET  /zeitung/auskunft/kurse?symbole=        wie bei der Redaktion
// POST /zeitung/auskunft/antwort               {id, antwort, quellen, modell}
// POST /zeitung/auskunft/anfrage               {id, ergebnis, prognose, modell}
// POST /zeitung/auskunft/fehler                {id, art: frage|anfrage, grund}
// GET  /zeitung/werk/symbole | prognosen | depot | schluessel | treiber | kurse?symbole=&seit=
// POST /zeitung/werk/kurse | instrumente | daten | ereignisse | stand
// verify_jwt = false (eigene Prüfung). Schlüssel im Header x-zeitung-key oder Authorization: Bearer.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { gesperrt, quellen as quellenHolen } from "./quellen.ts";
import { eroeffnungAus, fehlenderTag, zusammen } from "./kursluecke.ts";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json; charset=utf-8" } });
type Row = Record<string, unknown>;
class Fehler extends Error {
  constructor(public status: number, msg: string) { super(msg); }
}
const pruef = (ok: unknown, msg: string, status = 400) => { if (!ok) throw new Fehler(status, msg); };

// ------------------------------------------------------------------ Schlüssel und Rollen
const ablage = new Map<string, { wert: string; bis: number }>();
async function geheim(n: string): Promise<string> {
  const c = ablage.get(n);
  if (c && c.bis > Date.now()) return c.wert;
  const { data, error } = await SB.rpc("geheim_lesen", { n });
  if (error) throw new Error("geheim: " + error.message);
  const wert = (data as string) || "";
  ablage.set(n, { wert, bis: Date.now() + 60_000 });
  return wert;
}
function kandidaten(req: Request): string[] {
  return [
    (req.headers.get("authorization") || "").replace(/^(Bearer\s+)+/i, "").trim(),
    (req.headers.get("x-zeitung-key") || "").trim(),
  ].filter((k) => k.length >= 24);
}
function gleich(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const vonB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
async function hmac(text: string): Promise<string> {
  const k = await geheim("trendwerk_key");
  if (k.length < 24) throw new Error("trendwerk_key fehlt");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(k), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("zt-lauf." + text))));
}
async function laufschluessel(k: string): Promise<boolean> {
  const t = k.split(".");
  if (t.length !== 3 || t[0] !== "ztl" || t[1].length > 400) return false;
  if (!gleich(await hmac(t[1]), t[2])) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(vonB64url(t[1])));
    return p.v === 1 && typeof p.bis === "number" && p.bis > Math.floor(Date.now() / 1000);
  } catch (_) {
    return false;
  }
}
type Rolle = "redaktion" | "auskunft" | "werk";
async function rolle(req: Request): Promise<Rolle | null> {
  const k = kandidaten(req);
  if (!k.length) return null;
  const pass = async (n: string) => { const s = await geheim(n); return s.length >= 24 && k.some((x) => gleich(x, s)); };
  if (await pass("zeitung_redaktion_key")) return "redaktion";
  if (await pass("zeitung_auskunft_key")) return "auskunft";
  if (await pass("trendwerk_key")) return "werk";
  for (const x of k) if (x.startsWith("ztl.") && await laufschluessel(x)) return "werk";
  return null;
}

const GH_ISS = "https://token.actions.githubusercontent.com";
const GH_JWKS = createRemoteJWKSet(new URL(GH_ISS + "/.well-known/jwks"));
const GH = { repo: "Cyril-Jac/trendwerk", repo_id: "1485652077", owner_id: "162152580", ref: "refs/heads/main",
  events: ["schedule", "workflow_dispatch"], aud: "zeitung" };
async function oidc(req: Request) {
  pruef(req.method === "POST", "POST erwartet", 405);
  const ausweis = kandidaten(req)[0] || "";
  pruef(/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(ausweis), "kein Ausweis", 401);
  let c: Record<string, unknown>;
  try {
    ({ payload: c } = await jwtVerify(ausweis, GH_JWKS, { issuer: GH_ISS, audience: GH.aud, algorithms: ["RS256"], clockTolerance: 30 }));
  } catch (_) {
    throw new Fehler(401, "Ausweis ungültig");
  }
  const s = (x: unknown) => String(x ?? "");
  const ok = s(c.repository) === GH.repo && s(c.repository_id) === GH.repo_id && s(c.repository_owner_id) === GH.owner_id
    && s(c.ref) === GH.ref && GH.events.includes(s(c.event_name))
    && s(c.job_workflow_ref).startsWith(GH.repo + "/.github/workflows/") && s(c.job_workflow_ref).endsWith("@" + GH.ref);
  pruef(ok, "Lauf nicht berechtigt", 403);
  const bis = Math.floor(Date.now() / 1000) + 2 * 3600;
  const teil = b64url(new TextEncoder().encode(JSON.stringify({ v: 1, bis, lauf: s(c.run_id).slice(0, 20) })));
  return json({ schluessel: `ztl.${teil}.${await hmac(teil)}`, bis: new Date(bis * 1000).toISOString() });
}

// ------------------------------------------------------------------ Helfer
async function q<T = Record<string, unknown>>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return (data || []) as T[];
}
// PostgREST liefert höchstens 1000 Zeilen je Abfrage: seitenweise holen.
// deno-lint-ignore no-explicit-any
async function alle<T = Record<string, unknown>>(bau: (von: number, bis: number) => PromiseLike<any>): Promise<T[]> {
  const aus: T[] = [];
  for (let von = 0; ; von += 1000) {
    const z = await q<T>(bau(von, von + 999));
    aus.push(...z);
    if (z.length < 1000) break;
  }
  return aus;
}
const heuteZh = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(new Date());
const SYMBOL = /^[A-Za-z0-9^=.\-]{1,24}$/;
function symbole(url: URL, max: number): string[] {
  const s = (url.searchParams.get("symbole") || "").split(",").map((x) => x.trim()).filter(Boolean);
  pruef(s.length > 0 && s.length <= max, `1 bis ${max} Symbole`);
  for (const x of s) pruef(SYMBOL.test(x), `Symbol «${x}» ungültig`);
  return [...new Set(s)];
}
async function sha256(t: string) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
  return Array.from(h).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ------------------------------------------------------------------ Kurse (Archiv, sonst frisch von Yahoo)
const NACHLAUF_S = 30 * 60;   // nach Sitzungsende warten, bis Schlussauktion und Nachmeldungen durch sind
// Symbole, die Recherche und Medien noch verwenden, Yahoo aber unter einem anderen Kürzel führt
const ALIAS: Record<string, string> = { "ROG.SW": "ROP.SW" };
const KOPF = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36" };
async function yahoo(symbol: string, tage = 800) {
  const jetzt = Math.floor(Date.now() / 1000);
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://query${1 + i % 2}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
        `?period1=${jetzt - tage * 86400}&period2=${jetzt + 86400}&interval=1d&events=div%2Csplits`, { headers: KOPF });
      if (r.status === 404) return null;
      if (!r.ok) { await new Promise((x) => setTimeout(x, 800 * (i + 1))); continue; }
      const res = (await r.json())?.chart?.result?.[0];
      if (!res) return null;
      const meta = res.meta || {};
      const off = Number(meta.gmtoffset || 0);
      const cur = String(meta.currency || "");
      const teiler = ["GBp", "GBX", "ZAc", "ILA"].includes(cur) ? 100 : 1;
      const waehrung = ({ GBp: "GBP", GBX: "GBP", ZAc: "ZAR", ILA: "ILS" } as Record<string, string>)[cur] || cur;
      const tag = (t: number) => new Date((t + off) * 1000).toISOString().slice(0, 10);
      // Tag einer noch laufenden (oder eben geschlossenen) Sitzung: Zwischenstand, kein Schlusskurs – nicht speichern.
      // Massgeblich ist das Datum des Sitzungsendes in Börsenzeit (stimmt auch für Terminkontrakte mit Start am Vorabend).
      const reg = meta.currentTradingPeriod?.regular || {};
      const ende = Number(reg.end || 0);
      const laufend = ende && jetzt < ende + NACHLAUF_S
        ? new Date((ende + Number(reg.gmtoffset ?? off)) * 1000).toISOString().slice(0, 10) : "";
      const geholt = new Date().toISOString();
      const div: Record<string, number> = {};
      for (const ev of Object.values(res.events?.dividends || {}) as { date: number; amount: number }[]) {
        div[tag(ev.date)] = (div[tag(ev.date)] || 0) + Number(ev.amount || 0) / teiler;
      }
      const splits = new Set((Object.values(res.events?.splits || {}) as { date: number }[]).map((ev) => tag(ev.date)));
      const qq = res.indicators?.quote?.[0] || {};
      const zeilen: Record<string, unknown>[] = [];
      const gesehen = new Set<string>();
      (res.timestamp || []).forEach((t: number, i: number) => {
        const c = qq.close?.[i];
        if (c == null || !(c > 0)) return;
        const d = tag(t);
        if (d === laufend) return;
        if (gesehen.has(d)) zeilen.pop();
        gesehen.add(d);
        const n = (x: number | null) => (x == null ? null : x / teiler);
        zeilen.push({ symbol, datum: d, eroeffnung: n(qq.open?.[i]), hoch: n(qq.high?.[i]), tief: n(qq.low?.[i]), schluss: c / teiler,
          dividende: div[d] || 0, volumen: qq.volume?.[i] ?? null, waehrung, quelle: "yahoo", geholt_at: geholt });
      });
      const luecke = fehlenderTag(res, laufend, jetzt, NACHLAUF_S);
      if (luecke) {
        const h = await fetch(`https://query${1 + i % 2}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1h`,
          { headers: KOPF }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
        const eroeffnung = eroeffnungAus(h?.chart?.result?.[0], luecke.datum);
        const n = (x: number | null) => (x == null ? null : x / teiler);
        // Ohne Eröffnung bleibt der Tag weg: Ausführungen rechnen mit ihr
        if (eroeffnung) zeilen.push({ symbol, datum: luecke.datum, eroeffnung: n(eroeffnung), hoch: n(luecke.hoch), tief: n(luecke.tief),
          schluss: luecke.schluss / teiler, dividende: div[luecke.datum] || 0, volumen: luecke.volumen, waehrung, quelle: "yahoo", geholt_at: geholt });
      }
      plausibel(zeilen, splits);
      return { waehrung, name: meta.longName || meta.shortName || symbol, kurzname: meta.shortName || null,
        boerse: meta.fullExchangeName || meta.exchangeName, art: meta.instrumentType, zeilen };
    } catch (_) {
      await new Promise((x) => setTimeout(x, 800 * (i + 1)));
    }
  }
  return null;
}
// Plausibilität (wie werk/kurse.py plausibel): auffällige Tage bekommen «pruefung» und dürfen nicht als Beleg dienen.
// sprung: Schluss über 20 % vom Vortag ohne Split · kerze: Hoch/Tief passt nicht zum Schluss · luecke: über zehn Tage ohne Kurs
function plausibel(zeilen: Record<string, unknown>[], splits: Set<string>) {
  for (let i = 0; i < zeilen.length; i++) {
    const z = zeilen[i], c = Number(z.schluss), h = z.hoch == null ? null : Number(z.hoch), l = z.tief == null ? null : Number(z.tief);
    let grund: string | null = null;
    if (h != null && l != null && (h < l * 0.995 || c > h * 1.005 || c < l * 0.995)) grund = "kerze";
    if (i > 0) {
      const v = zeilen[i - 1];
      if ((Date.parse(String(z.datum)) - Date.parse(String(v.datum))) / 86400_000 > 10) grund = "luecke";
      if (Number(v.schluss) && Math.abs(c / Number(v.schluss) - 1) > 0.2 && !splits.has(String(z.datum))) grund = "sprung";
    }
    z.pruefung = grund;
  }
}
const SUCHE_ARTEN = new Set(["EQUITY", "ETF", "INDEX", "MUTUALFUND", "FUTURE", "CURRENCY"]);
async function suche(qtext: string) {
  pruef(qtext.length >= 2 && qtext.length <= 80, "Suchbegriff 2 bis 80 Zeichen");
  const r = await fetch(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(qtext)}&quotesCount=10&newsCount=0`,
    { headers: KOPF });
  if (!r.ok) return { treffer: [], hinweis: `Yahoo-Suche antwortet mit ${r.status}` };
  const j = await r.json();
  const treffer = ((j?.quotes || []) as Record<string, unknown>[])
    .filter((x) => SUCHE_ARTEN.has(String(x.quoteType || "")))
    .slice(0, 8)
    .map((x) => ({ symbol: x.symbol, name: x.longname || x.shortname || null, boerse: x.exchDisp || x.exchange || null, art: x.quoteType }));
  return { treffer };
}

async function kurseHolen(liste: string[], tage = 400) {
  const seit = new Date(Date.now() - tage * 86400_000).toISOString().slice(0, 10);
  const aus: Record<string, unknown> = {};
  const inst = await q<Record<string, unknown>>(SB.from("zt_instrumente").select("*").in("symbol", liste));
  const instK = new Map(inst.map((z) => [String(z.symbol), z]));
  for (const s of liste) {
    let zeilen = await q<Record<string, unknown>>(SB.from("zt_kurse").select("datum,eroeffnung,hoch,tief,schluss,dividende,volumen,waehrung,pruefung,quelle")
      .eq("symbol", s).gte("datum", seit).order("datum", { ascending: true }).limit(2000));
    const letzter = zeilen.length ? String(zeilen[zeilen.length - 1].datum) : "";
    // Neu fragen, sobald der letzte Tag im Archiv mehr als 30 Stunden zurückliegt: Wer nach Börsenschluss fragt
    // (die Redaktion um 04:48), bekommt so immer den Schlusskurs des Vortags, egal wann der Werk-Lauf zuletzt lief.
    const alt = !letzter || (Date.now() - Date.parse(letzter)) > 30 * 3600_000;
    let meta: Record<string, unknown> = (instK.get(s) as Record<string, unknown>) || {};
    let frisch = false;
    if (alt) {
      const y = await yahoo(s, Math.max(tage, 60));
      if (y && y.zeilen.length) {
        for (let i = 0; i < y.zeilen.length; i += 500) {
          const { error } = await SB.from("zt_kurse").upsert(y.zeilen.slice(i, i + 500), { onConflict: "symbol,datum" });
          if (error) throw new Error(error.message);
        }
        zeilen = zusammen(zeilen, y.zeilen.filter((z) => String(z.datum) >= seit));
        meta = { ...meta, name: meta.name || y.name, kurzname: meta.kurzname || y.kurzname, waehrung: meta.waehrung || y.waehrung,
          boerse: meta.boerse || y.boerse, art: meta.art || y.art };
        frisch = true;
        if (!instK.has(s)) {
          await SB.from("zt_instrumente").upsert({ symbol: s, name: y.name, kurzname: y.kurzname, waehrung: y.waehrung, boerse: y.boerse,
            art: y.art, quelle: "yahoo" }, { onConflict: "symbol", ignoreDuplicates: true });
        } else if (!(instK.get(s) as Record<string, unknown>).kurzname && y.kurzname) {
          await SB.from("zt_instrumente").update({ kurzname: y.kurzname }).eq("symbol", s);
        }
      }
    }
    const unbekannt = !zeilen.length;
    const ersatz = ALIAS[s];
    const hinweis = unbekannt
      ? (ersatz ? `Yahoo führt ${s} nicht (mehr). Dasselbe Papier steht unter ${ersatz}: «kurse ${ersatz}» holen und mit ${ersatz} belegen.`
        : "Weder Archiv noch Yahoo kennen dieses Symbol. Symbole ändern sich: mit «suche <Firmenname>» das gültige finden.")
      : null;
    aus[s] = { symbol: s, name: meta.name ?? null, kurzname: meta.kurzname ?? null, waehrung: meta.waehrung ?? (zeilen[0]?.waehrung ?? null), boerse: meta.boerse ?? null,
      art: meta.art ?? null, handelbar: meta.handelbar ?? null, umsatz_chf: meta.umsatz_chf ?? null, frisch_geholt: frisch,
      ...(unbekannt ? { unbekannt: true, hinweis, ...(ersatz ? { ersatz } : {}) } : {}),
      zeilen: zeilen.map((z) => ({ d: z.datum, o: z.eroeffnung, h: z.hoch, l: z.tief, c: z.schluss, div: z.dividende, v: z.volumen,
        p: z.pruefung ?? null, q: z.quelle ?? null })) };
  }
  return aus;
}

// ------------------------------------------------------------------ Einreichungen bei der US-Börsenaufsicht (SEC EDGAR)
// Gegenprobe für Kandidaten und offene Calls: Was hat die Firma selbst offengelegt? Die KI-Sitzung der Redaktion erreicht
// EDGAR nicht (und ein Abruf ohne Treffer der Websuche verlangt eine Freigabe); darum holt die Edge Function. EDGAR weist
// Abrufe ohne erklärten Absender ab: Cyril trägt die Kontaktadresse in der App unter Betrieb ein («sec_kontakt»).
const ITEMS: Record<string, string> = {
  "1.01": "Wesentlicher Vertrag abgeschlossen", "1.02": "Wesentlicher Vertrag beendet", "1.03": "Konkurs oder Zwangsverwaltung",
  "1.05": "Wesentlicher Cybervorfall", "2.01": "Kauf oder Verkauf von Vermögenswerten abgeschlossen", "2.02": "Geschäftszahlen",
  "2.03": "Direkte Finanzverpflichtung oder Verpflichtung aus ausserbilanzieller Vereinbarung",
  "2.04": "Ereignis, das eine Finanzverpflichtung beschleunigt oder erhöht", "2.05": "Kosten für Abbau oder Restrukturierung",
  "2.06": "Wesentliche Wertminderung", "3.01": "Kotierung gefährdet oder Börsenwechsel", "3.02": "Nicht registrierter Verkauf von Aktien",
  "3.03": "Rechte der Aktionäre geändert", "4.01": "Wechsel der Revisionsstelle", "4.02": "Frühere Abschlüsse nicht mehr verlässlich",
  "5.01": "Kontrollwechsel", "5.02": "Wechsel in Geschäftsleitung oder Verwaltungsrat", "5.03": "Statuten oder Geschäftsjahr geändert",
  "5.07": "Abstimmung der Aktionäre", "7.01": "Information nach Regulation FD", "8.01": "Übrige Ereignisse", "9.01": "Abschlüsse und Beilagen",
};
const SEC_FORMEN = /^(8-K|6-K|10-Q|10-K|20-F|40-F|SC 13D|SC 13G|SCHEDULE 13D|S-1|S-3|S-4|424B\d|DEF 14A|DEFM14A|SC TO-T|425)(\/A)?$/;
let secKarte: { bis: number; karte: Map<string, { cik: string; name: string }> } | null = null;
async function secKopf(): Promise<Record<string, string> | null> {
  const k = (await geheim("sec_kontakt")).trim();
  return k ? { "User-Agent": `Trendwerk-Zeitung ${k}` } : null;
}
function htmlText(h: string): string {
  return h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;|&#xa0;/gi, " ").replace(/&amp;/gi, "&").replace(/&#8217;|&rsquo;|&#x2019;/gi, "'")
    .replace(/&#822[01];|&[lr]dquo;|&#x201[cd];/gi, '"').replace(/&#8212;|&mdash;/gi, "—").replace(/&#[0-9]+;|&#x[0-9a-f]+;|&[a-z]+;/gi, " ")
    .replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
}
// US-Titel: ohne Börsenendung (Yahoo «.SW», «.DE» …); Aktienklassen schreibt die SEC mit Bindestrich (BRK-B)
const secTicker = (s: string) => (/^\^|=|\.[A-Z]{1,3}$/i.test(s) ? null : s.toUpperCase().replace(".", "-"));
// Kennzahlen aus den Quartals- und Jahresberichten (XBRL), je Begriff klein und maschinenlesbar. Hier steht, was eine These
// brechen kann (Garantien, Schulden, Verpflichtungen), auch wenn keine Kurzmeldung (8-K) darauf hinweist.
const XBRL: [string, string, string][] = [
  ["us-gaap", "GuaranteeObligationsMaximumExposure", "Höchstbetrag aus Garantien"],
  ["us-gaap", "UnrecordedUnconditionalPurchaseObligationBalanceSheetAmount", "Feste Abnahmeverpflichtungen (nicht bilanziert)"],
  ["us-gaap", "LossContingencyAccrualAtCarryingValue", "Rückstellungen für Rechtsfälle und Eventualverluste"],
  ["us-gaap", "LongTermDebt", "Langfristige Schulden"],
  ["us-gaap", "CashAndCashEquivalentsAtCarryingValue", "Flüssige Mittel"],
  ["us-gaap", "RevenueFromContractWithCustomerExcludingAssessedTax", "Umsatz"],
  ["us-gaap", "NetIncomeLoss", "Reingewinn"],
  ["dei", "EntityCommonStockSharesOutstanding", "Ausstehende Aktien"],
];
async function kennzahlen(cik: string, kopf: Record<string, string>) {
  const aus: Record<string, unknown>[] = [];
  for (const [ns, tag, name] of XBRL) {
    await new Promise((x) => setTimeout(x, 110));   // EDGAR erlaubt höchstens zehn Abrufe je Sekunde
    const r = await fetch(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${ns}/${tag}.json`, { headers: kopf });
    if (!r.ok) continue;   // 404: die Firma meldet diesen Begriff nicht
    const j = await r.json();
    for (const [einheit, werte] of Object.entries((j?.units || {}) as Record<string, Record<string, unknown>[]>)) {
      // Flussgrössen (Umsatz, Gewinn) stehen im Quartalsbericht als Quartal und als Jahr bisher: kürzeste Periode zuerst,
      // verglichen wird mit der gleich langen Periode ein Jahr davor
      const tage = (x: Record<string, unknown>) => (x.start ? (Date.parse(String(x.end)) - Date.parse(String(x.start))) / 86400_000 : 0);
      const w = werte.filter((x) => ["10-Q", "10-K", "10-K/A", "20-F", "40-F"].includes(String(x.form)))
        .sort((a, b) => String(b.end).localeCompare(String(a.end)) || tage(a) - tage(b) || String(b.filed).localeCompare(String(a.filed)));
      if (!w.length) continue;
      const neu = w[0], ende = Date.parse(String(neu.end));
      const vor = w.find((x) => Math.abs(tage(x) - tage(neu)) < 20 && Math.abs(ende - Date.parse(String(x.end)) - 365 * 86400_000) < 20 * 86400_000);
      aus.push({ begriff: tag, name, einheit, wert: neu.val, stichtag: neu.end, periode_tage: Math.round(tage(neu)) || null,
        form: neu.form, eingereicht: neu.filed,
        vorjahr: vor ? { wert: vor.val, stichtag: vor.end } : null,
        url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=${encodeURIComponent(String(neu.form))}` });
      break;
    }
  }
  return aus;
}
// Kurzmeldungen, die eine These brechen oder stützen können; Geschäftszahlen (2.02) und Regulation FD (7.01) sind meist
// schon bekannt und eingepreist, Abstimmungen (5.07) selten wichtig
const WICHTIG = new Set(["1.01", "1.02", "1.03", "1.05", "2.01", "2.03", "2.04", "2.05", "2.06", "3.01", "3.02", "3.03", "4.01", "4.02",
  "5.01", "5.02", "8.01"]);
async function beilage(cik: string, acc: string, kopf: Record<string, string>): Promise<string | null> {
  const r = await fetch(`https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, "")}/index.json`, { headers: kopf });
  if (!r.ok) return null;
  const teile = ((await r.json())?.directory?.item || []) as { name: string; type?: string }[];
  const ex = teile.find((x) => /ex-?99/i.test(x.name) && /\.htm/i.test(x.name));
  return ex ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc.replace(/-/g, "")}/${ex.name}` : null;
}
async function einreichungen(liste: string[], mitText = false) {
  const kopf = await secKopf();
  if (!kopf) {
    return { titel: {}, hinweis: "SEC-Zugang nicht eingerichtet: Die Kontaktadresse fehlt (App, Betrieb). Einreichungen über die Websuche suchen oder als Lücke vermerken." };
  }
  if (!secKarte || secKarte.bis < Date.now()) {
    const r = await fetch("https://www.sec.gov/files/company_tickers.json", { headers: kopf });
    pruef(r.ok, `SEC antwortet mit ${r.status}${r.status === 403 ? " (Kontaktadresse in der App prüfen)" : ""}`, 502);
    const j = await r.json() as Record<string, { cik_str: number; ticker: string; title: string }>;
    secKarte = { bis: Date.now() + 6 * 3600_000,
      karte: new Map(Object.values(j).map((x) => [String(x.ticker).toUpperCase(), { cik: String(x.cik_str).padStart(10, "0"), name: x.title }])) };
  }
  const ab = new Date(Date.now() - 180 * 86400_000).toISOString().slice(0, 10);
  const textAb = new Date(Date.now() - 120 * 86400_000).toISOString().slice(0, 10);
  const titel: Record<string, unknown> = {};
  for (const s of liste) {
    const tk = secTicker(s), t = tk ? secKarte.karte.get(tk) : undefined;
    if (!t) {
      titel[s] = { hinweis: tk ? "Kein Ticker bei der SEC: nicht in den USA registriert (ausländische Firmen oft unter ihrem ADR-Kürzel)."
        : "Keine US-Kotierung: Primärquelle ist die Investor-Relations-Seite der Firma (über die Websuche)." };
      continue;
    }
    const sr = await fetch(`https://data.sec.gov/submissions/CIK${t.cik}.json`, { headers: kopf });
    if (!sr.ok) { titel[s] = { cik: t.cik, name: t.name, hinweis: `SEC antwortet mit ${sr.status}` }; continue; }
    const r = ((await sr.json())?.filings?.recent || {}) as Record<string, string[]>;
    const ein: Record<string, unknown>[] = [];
    const nummern: string[] = [];
    for (let i = 0; i < (r.form || []).length && ein.length < 40; i++) {
      const datum = String(r.filingDate[i]);
      if (datum < ab) break;   // neueste zuerst
      const form = String(r.form[i]);
      if (!SEC_FORMEN.test(form)) continue;
      const acc = String(r.accessionNumber[i]);
      const items = String(r.items?.[i] || "").split(",").map((x) => x.trim()).filter(Boolean);
      nummern.push(acc);
      ein.push({ form, datum, bericht: r.reportDate?.[i] || null, items: items.map((nr) => ({ nr, was: ITEMS[nr] || null })),
        beschreibung: r.primaryDocDescription?.[i] || null,
        url: `https://www.sec.gov/Archives/edgar/data/${Number(t.cik)}/${acc.replace(/-/g, "")}/${r.primaryDocument[i]}` });
    }
    // Text nur auf Wunsch (Tiefenprüfung, offene Calls): die drei jüngsten wichtigen 8-K bzw. 6-K der letzten 120 Tage,
    // je höchstens 8000 Zeichen; verweist die Meldung nur auf eine Beilage, kommt die erste Beilage 99 dazu
    let n = 0;
    for (let k = 0; mitText && k < ein.length && n < 3; k++) {
      const e = ein[k];
      if (String(e.datum) < textAb || !/^(8-K|6-K)/.test(String(e.form))) continue;
      const items = (e.items as { nr: string }[]).map((x) => x.nr);
      if (String(e.form).startsWith("8-K") && !items.some((x) => WICHTIG.has(x))) continue;
      await new Promise((x) => setTimeout(x, 120));
      const dr = await fetch(String(e.url), { headers: kopf });
      if (!dr.ok) continue;
      let text = htmlText(await dr.text());
      if (text.length < 1500) {
        const b = await beilage(t.cik, nummern[k], kopf);
        if (b) {
          await new Promise((x) => setTimeout(x, 120));
          const br = await fetch(b, { headers: kopf });
          if (br.ok) { text += "\n\nBeilage (" + b + "):\n" + htmlText(await br.text()); e.beilage = b; }
        }
      }
      e.text = text.slice(0, 8000);
      n++;
    }
    titel[s] = { cik: t.cik, name: t.name, kennzahlen: await kennzahlen(t.cik, kopf), einreichungen: ein };
  }
  return { abgerufen: new Date().toISOString(), titel };
}

// ------------------------------------------------------------------ Redaktion
const OFFEN = new Set(["wartet", "order_offen", "laufend", "faellig"]);
async function callsMitStand(): Promise<Row[]> {
  const calls = await alle<Row>((a, b) => SB.from("zt_calls").select("*").order("id").range(a, b));
  const ereignisse = await alle<Row>((a, b) => SB.from("zt_call_ereignisse").select("*").order("id").range(a, b));
  const stand = await alle<Row>((a, b) => SB.from("zt_prognose_stand").select("id,daten,aktualisiert_at").eq("quelle", "autor").order("id").range(a, b));
  const ausgaben = await alle<Row>((a, b) => SB.from("zt_ausgaben").select("id,veroeffentlicht_at").order("id").range(a, b));
  const zeit = new Map(ausgaben.map((a) => [String(a.id), String(a.veroeffentlicht_at)]));
  const st = new Map(stand.map((s) => [String(s.id), s]));
  return calls.map((c) => {
    const s = st.get(String(c.id)) as Record<string, unknown> | undefined;
    const ev = ereignisse.filter((e) => e.call_id === c.id).map((e) => ({ ...e, zeit: zeit.get(String(e.ausgabe_id)) || e.erfasst_at }));
    const zustand = (s?.daten as Record<string, unknown> | undefined)?.zustand as string | undefined;
    return { ...c, veroeffentlicht_at: zeit.get(String(c.ausgabe_id)), ereignisse: ev, stand: s?.daten ?? null,
      stand_at: s?.aktualisiert_at ?? null, offen: !zustand || OFFEN.has(zustand) };
  });
}
async function statutInKraft() {
  const s = await q<Record<string, unknown>>(SB.from("zt_statut").select("version,text,sha,entschieden_at,vorgeschlagen_at,status")
    .in("status", ["in_kraft", "vorgeschlagen"]));
  return { in_kraft: s.find((x) => x.status === "in_kraft") || null, vorgeschlagen: s.filter((x) => x.status === "vorgeschlagen")
    .map((x) => ({ version: x.version, vorgeschlagen_at: x.vorgeschlagen_at })) };
}
async function stand(schluessel: string) {
  const s = await q<Record<string, unknown>>(SB.from("zt_stand").select("daten,aktualisiert_at").eq("schluessel", schluessel));
  return s[0] ? { ...(s[0].daten as Record<string, unknown>), _aktualisiert_at: s[0].aktualisiert_at } : null;
}
async function lage() {
  const calls = await callsMitStand();
  const ausgaben = await q<Record<string, unknown>>(SB.from("zt_ausgaben").select("*").order("veroeffentlicht_at", { ascending: false }).limit(8));
  const anzahl = await q<{ nummer: number }>(SB.from("zt_ausgaben").select("nummer").order("nummer", { ascending: false }).limit(1));
  const offen = calls.filter((c) => c.offen);
  const ids = new Set<string>();
  for (const c of offen) for (const f of (c.fakten as string[]) || []) ids.add(f);
  let fakten: Record<string, unknown>[] = [];
  const letzte = ausgaben.slice(0, 3).map((a) => String(a.id));
  if (letzte.length) fakten = await q(SB.from("zt_fakten").select("*").in("ausgabe_id", letzte).limit(400));
  const fehlend = [...ids].filter((i) => !fakten.some((f) => f.id === i));
  if (fehlend.length) fakten = fakten.concat(await q(SB.from("zt_fakten").select("*").in("id", fehlend.slice(0, 300))));
  // Treiber: die offenen mit ihrer letzten Bewegung, dazu ihre Fakten (Wissen über drei Ausgaben hinaus)
  const treiber = await q<Row>(SB.from("zt_treiber").select("*").eq("status", "offen").order("id"));
  const verlauf = treiber.length ? await q<Row>(SB.from("zt_treiber_verlauf").select("treiber_id,ausgabe_id,eintrag,daten,erfasst_at")
    .in("treiber_id", treiber.map((x) => String(x.id))).order("id", { ascending: false }).limit(400)) : [];
  const geschlossen = await q<Row>(SB.from("zt_treiber").select("id,titel,art,status,abschluss,bis,wahrscheinlichkeit").neq("status", "offen")
    .order("aktualisiert_at", { ascending: false }).limit(10));
  const tIds = new Set<string>();
  for (const x of treiber) for (const f of (x.fakten as string[]) || []) if (!fakten.some((g) => g.id === f)) tIds.add(f);
  if (tIds.size) fakten = fakten.concat(await q(SB.from("zt_fakten").select("*").in("id", [...tIds].slice(0, 300))));
  const offeneSymbole = [...new Set(offen.map((c) => String(c.symbol)))];
  const daten = await q<Record<string, unknown>>(SB.from("zt_daten").select("quelle,schluessel,datum,wert,url")
    .gte("datum", new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)).order("datum", { ascending: false }).limit(600));
  const datenAuswahl = daten.filter((d) => d.quelle !== "edgar" || offeneSymbole.includes(String(d.schluessel)));
  return {
    jetzt: new Date().toISOString(), heute_zuerich: heuteZh(),
    statut: await statutInKraft(),
    naechste_nummer: (anzahl[0]?.nummer || 0) + 1,
    letzte_ausgaben: ausgaben,
    offene_calls: offen,
    geschlossene_calls: calls.filter((c) => !c.offen).map((c) => ({ id: c.id, symbol: c.symbol, name: c.name, art: c.art,
      veroeffentlicht_at: c.veroeffentlicht_at, these: String(c.these || "").slice(0, 400), stand: c.stand })),
    fakten, daten: datenAuswahl,
    treiber: treiber.map((x) => ({ ...x, letzte: verlauf.find((v) => v.treiber_id === x.id) ?? null,
      bewegungen: verlauf.filter((v) => v.treiber_id === x.id).length })),
    treiber_geschlossen: geschlossen,
    zeugnis: await stand("zeugnis_autor"), verzichte: await stand("zeugnis_verzichte"), markt: await stand("markt"), anlaesse: await stand("anlaesse"),
    kostenmodell: await stand("kostenmodell"),
  };
}

const ARTEN = new Set(["ausgabe", "eilmeldung", "these", "quartal"]);
const HALTUNGEN = new Set(["bleibt", "aendert", "raus", "bedingung_erfuellt", "bedingung_faellt"]);
const AUSF = new Set(["markt", "limit", "kurs_bedingung", "ereignis_bedingung"]);
const URTEILE = new Set(["eingetreten", "teilweise", "nicht_eingetreten", "offen"]);
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const txt = (x: unknown, max = 60000) => typeof x === "string" && x.trim().length > 0 && x.length <= max;

function ersetzen(wert: unknown, karte: Map<string, string>): unknown {
  if (typeof wert === "string") {
    return wert.replace(/\[(F\d{1,4}|N\d{1,3}|T\d{1,3})\]/g, (m, k) => (karte.has(k) ? `[${karte.get(k)}]` : m));
  }
  if (Array.isArray(wert)) return wert.map((x) => ersetzen(x, karte));
  if (wert && typeof wert === "object") {
    return Object.fromEntries(Object.entries(wert as Record<string, unknown>).map(([k, v]) => [k, ersetzen(v, karte)]));
  }
  return wert;
}

async function veroeffentlichen(e: Record<string, unknown>) {
  pruef(ARTEN.has(String(e.art)), "art: ausgabe, eilmeldung, these oder quartal");
  pruef(txt(e.titel, 300), "titel fehlt");
  const abschnitte = (e.abschnitte as Record<string, unknown>[]) || [];
  pruef(Array.isArray(abschnitte) && abschnitte.length > 0 && abschnitte.every((a) => txt(a.text)), "abschnitte mit text fehlen");
  const st = await statutInKraft();
  pruef(st.in_kraft, "kein Statut in Kraft", 409);
  const calls = await callsMitStand();
  const offen = new Map(calls.filter((c) => c.offen).map((c) => [String(c.id), c]));
  const haltungen = ((e.haltungen as Record<string, unknown>[]) || []);
  for (const h of haltungen) {
    pruef(offen.has(String(h.call)), `Haltung zu unbekanntem oder geschlossenem Call ${h.call}`);
    pruef(HALTUNGEN.has(String(h.haltung)), `Haltung ${h.haltung} unbekannt`);
    pruef(txt(h.begruendung, 8000), `Begründung zur Haltung ${h.call} fehlt`);
  }
  if (e.art === "ausgabe") {
    const fehlend = [...offen.keys()].filter((id) => !haltungen.some((h) => h.call === id));
    pruef(fehlend.length === 0, `Pflicht zur Haltung: es fehlt eine Haltung zu ${fehlend.join(", ")}`, 422);
  }
  const fakten = ((e.fakten as Record<string, unknown>[]) || []);
  const lokaleFakten = new Set<string>();
  for (const f of fakten) {
    pruef(/^F\d{1,4}$/.test(String(f.lokal)), "Fakt ohne lokale Kennung F1, F2 …");
    pruef(!lokaleFakten.has(String(f.lokal)), `Fakt ${f.lokal} doppelt`);
    lokaleFakten.add(String(f.lokal));
    pruef(txt(f.aussage, 4000) && txt(f.quelle_url, 2000) && /^https?:\/\//.test(String(f.quelle_url)), `Fakt ${f.lokal}: Aussage und Quelle (URL) nötig`);
    pruef(["A", "B", "C", "D"].includes(String(f.stufe)), `Fakt ${f.lokal}: Stufe A, B, C oder D`);
    pruef(!gesperrt(String(f.quelle_url || "")), `Fakt ${f.lokal}: Quelle gesperrt (Statut 0.10, 3.2): ${f.quelle_url}`);
    pruef(["zahl", "datum", "ereignis", "zitat", "aussage"].includes(String(f.typ)), `Fakt ${f.lokal}: Typ unbekannt`);
  }
  const neu = ((e.calls as Record<string, unknown>[]) || []);
  for (const c of neu) {
    const k = String(c.lokal || "");
    pruef(/^N\d{1,3}$/.test(k), "Call ohne lokale Kennung N1, N2 …");
    pruef(["kauf", "warnung"].includes(String(c.art)), `${k}: art kauf oder warnung`);
    pruef(SYMBOL.test(String(c.symbol)) && txt(c.name, 200), `${k}: Symbol und Name`);
    const a = (c.ausfuehrung as Record<string, unknown>) || {};
    pruef(AUSF.has(String(a.typ)), `${k}: Ausführung markt, limit, kurs_bedingung oder ereignis_bedingung`);
    if (a.typ !== "markt") pruef(DATUM.test(String(a.gueltig_bis)), `${k}: gueltig_bis nötig`);
    if (a.typ === "limit") pruef(Number(a.limit) > 0, `${k}: Limit nötig`);
    if (a.typ === "kurs_bedingung") pruef(Number(a.kurs) > 0 && ["ueber", "unter"].includes(String(a.richtung)), `${k}: Kurs und Richtung nötig`);
    if (a.typ === "ereignis_bedingung") pruef(txt(a.ereignis, 2000), `${k}: Ereignis beschreiben`);
    pruef(txt(c.these, 20000) && txt(c.scheitern, 8000), `${k}: These und Vorab-Analyse des Scheiterns nötig`);
    const fp = c.fahrplan as Record<string, unknown>[];
    pruef(Array.isArray(fp) && fp.length > 0 && fp.every((f) => txt(f.ereignis, 2000) && DATUM.test(String(f.erwartet_bis))), `${k}: Fahrplan mit Ereignis und Datum`);
    pruef(DATUM.test(String(c.horizont_bis)), `${k}: horizont_bis nötig`);
    const au = (c.ausstieg as Record<string, unknown>) || {};
    pruef(txt(au.plan, 8000), `${k}: Ausstiegsplan nötig`);
    pruef(["klein", "normal", "gross"].includes(String(c.einsatz)), `${k}: Einsatz klein, normal oder gross`);
    pruef(["niedrig", "mittel", "hoch"].includes(String(c.ueberzeugung)), `${k}: Überzeugung niedrig, mittel oder hoch`);
    pruef(["belegt", "teilweise", "spekulation"].includes(String(c.faktenlage)), `${k}: Faktenlage belegt, teilweise oder spekulation`);
    pruef(SYMBOL.test(String(c.benchmark_thema || "")), `${k}: Themen-ETF (Yahoo-Symbol) nötig`);
  }
  // Treiber: neu (lokal T1 …), aenderung oder schluss (Kennung T-0001). Fällige offene Treiber müssen in einer Ausgabe
  // geschlossen oder mit neuem Datum begründet verlängert werden; höchstens 20 offene.
  const tListe = ((e.treiber as Record<string, unknown>[]) || []);
  pruef(Array.isArray(tListe) && tListe.length <= 40, "treiber: Liste (höchstens 40 Einträge)");
  const offeneT = await q<Row>(SB.from("zt_treiber").select("id,bis").eq("status", "offen"));
  const heute = heuteZh();
  const inJahr = new Date(Date.now() + 366 * 86400_000).toISOString().slice(0, 10);
  const gesehenT = new Set<string>();
  let neuT = 0, zuT = 0;
  for (const x of tListe) {
    const art = String(x.eintrag || "");
    pruef(["neu", "aenderung", "schluss"].includes(art), "treiber: eintrag neu, aenderung oder schluss");
    pruef(txt(x.aenderung, 4000), `treiber ${x.id || x.lokal}: aenderung (was neu ist oder warum) nötig`);
    if (x.wahrscheinlichkeit != null) pruef(Number(x.wahrscheinlichkeit) >= 0 && Number(x.wahrscheinlichkeit) <= 1, `treiber ${x.id || x.lokal}: wahrscheinlichkeit 0 bis 1`);
    if (x.bis != null) pruef(DATUM.test(String(x.bis)), `treiber ${x.id || x.lokal}: bis als Datum`);
    for (const f of (x.firmen as Record<string, unknown>[] | undefined) || []) {
      pruef(SYMBOL.test(String(f.symbol)) && ["profiteur", "verlierer", "zweite_reihe"].includes(String(f.rolle)) && txt(f.wirkung, 2000),
        `treiber ${x.id || x.lokal}: Firma mit symbol, rolle (profiteur, verlierer, zweite_reihe) und wirkung`);
    }
    const zw = (x.zwischenschritte as Record<string, unknown>[] | undefined) || [];
    pruef(Array.isArray(zw) && zw.every((z) => txt(z.ereignis, 1000) && DATUM.test(String(z.bis)) && String(z.bis) <= inJahr),
      `treiber ${x.id || x.lokal}: zwischenschritte mit ereignis und bis (innert 12 Monaten)`);
    if (x.bis != null && String(x.bis) > inJahr) pruef(zw.length > 0, `treiber ${x.id || x.lokal}: über 12 Monate nur mit Zwischenschritten`);
    if (art === "neu") {
      pruef(/^T\d{1,3}$/.test(String(x.lokal)), "neuer Treiber ohne lokale Kennung T1, T2 …");
      pruef(!gesehenT.has(String(x.lokal)), `Treiber ${x.lokal} doppelt`);
      gesehenT.add(String(x.lokal));
      pruef(txt(x.titel, 200) && ["ereignis", "trend"].includes(String(x.art)) && txt(x.beschreibung, 4000) && String(x.beschreibung).trim().length >= 40,
        `${x.lokal}: titel, art (ereignis, trend) und beschreibung nötig`);
      pruef(DATUM.test(String(x.bis)) && String(x.bis) >= heute, `${x.lokal}: bis (künftiges Datum) nötig`);
      pruef(Array.isArray(x.firmen) && (x.firmen as unknown[]).length > 0, `${x.lokal}: mindestens eine Firma`);
      pruef(Array.isArray(x.fakten) && (x.fakten as unknown[]).length > 0, `${x.lokal}: mindestens ein Beleg`);
      neuT++;
    } else {
      pruef(offeneT.some((o) => o.id === x.id), `Treiber ${x.id} unbekannt oder nicht offen`);
      pruef(!gesehenT.has(String(x.id)), `Treiber ${x.id} doppelt`);
      gesehenT.add(String(x.id));
      if (art === "schluss") {
        pruef(["eingetreten", "verworfen", "abgelaufen"].includes(String(x.status)), `${x.id}: status eingetreten, verworfen oder abgelaufen`);
        zuT++;
      } else pruef(x.status == null || x.status === "offen", `${x.id}: Status ändert nur ein schluss`);
    }
  }
  if (e.art === "ausgabe") {
    const faellig = offeneT.filter((o) => String(o.bis) < heute).map((o) => String(o.id))
      .filter((id) => !tListe.some((x) => x.id === id && (x.eintrag === "schluss" || (x.eintrag === "aenderung" && String(x.bis || "") >= heute))));
    pruef(faellig.length === 0, `Treiber fällig: ${faellig.join(", ")} schliessen oder mit neuem bis begründet verlängern`, 422);
    pruef(offeneT.length - zuT + neuT <= 20, "höchstens 20 offene Treiber: schliessen, was nicht mehr trägt", 422);
  }
  for (const f of ((e.fahrplan_pruefung as Record<string, unknown>[]) || [])) {
    pruef(calls.some((c) => c.id === f.call), `Fahrplan-Urteil zu unbekanntem Call ${f.call}`);
    pruef(URTEILE.has(String(f.urteil)), `Fahrplan-Urteil ${f.urteil} unbekannt`);
  }

  // Kennungen vergeben
  const datum = heuteZh();
  const praefix = ({ ausgabe: "A", eilmeldung: "E", these: "T", quartal: "Q" } as Record<string, string>)[String(e.art)];
  const gleicherTag = await q<{ id: string }>(SB.from("zt_ausgaben").select("id").like("id", `${praefix}-${datum}%`));
  const id = gleicherTag.length ? `${praefix}-${datum}-${gleicherTag.length + 1}` : `${praefix}-${datum}`;
  const nr = await q<{ nummer: number }>(SB.from("zt_ausgaben").select("nummer").order("nummer", { ascending: false }).limit(1));
  const nummer = (nr[0]?.nummer || 0) + 1;
  const cnr = await q<{ id: string }>(SB.from("zt_calls").select("id").order("id", { ascending: false }).limit(1));
  let naechster = cnr[0] ? Number(String(cnr[0].id).slice(2)) + 1 : 1;
  const karte = new Map<string, string>();
  fakten.forEach((f, i) => karte.set(String(f.lokal), `F-${id}-${i + 1}`));
  const callIds: { lokal: string; id: string }[] = [];
  for (const c of neu) {
    const cid = `C-${String(naechster++).padStart(4, "0")}`;
    karte.set(String(c.lokal), cid);
    callIds.push({ lokal: String(c.lokal), id: cid });
  }
  const tnr = await q<{ id: string }>(SB.from("zt_treiber").select("id").order("id", { ascending: false }).limit(1));
  let naechsterT = tnr[0] ? Number(String(tnr[0].id).slice(2)) + 1 : 1;
  const treiberIds: { lokal: string; id: string }[] = [];
  for (const x of tListe) {
    if (x.eintrag !== "neu") continue;
    const tid = `T-${String(naechsterT++).padStart(4, "0")}`;
    karte.set(String(x.lokal), tid);
    treiberIds.push({ lokal: String(x.lokal), id: tid });
  }
  const r = ersetzen(e, karte) as Record<string, unknown>;
  const rb = r.bester_kandidat as Record<string, unknown> | undefined;
  const probe = String(st.in_kraft!.version).startsWith("0.");
  const ausgabe = {
    id, art: r.art, nummer, titel: r.titel, dachzeile: r.dachzeile ?? null, lead: r.lead ?? null,
    inhalt: { abschnitte: r.abschnitte }, diesmal_nichts: !!r.diesmal_nichts, bester_kandidat: rb ?? null,
    haltungen: r.haltungen ?? [], gegenlesung: r.gegenlesung ?? [], faktenpruefung: r.faktenpruefung ?? {},
    kennzahlen: r.kennzahlen ?? {}, statut_version: st.in_kraft!.version, modelle: r.modelle ?? {}, tokens: r.tokens ?? {}, probe,
  };
  const faktZeilen = (r.fakten as Record<string, unknown>[] || []).map((f, i) => ({
    id: `F-${id}-${i + 1}`, aussage: f.aussage, typ: f.typ, wert: f.wert ?? null, quelle_url: f.quelle_url, quelle_titel: f.quelle_titel ?? null,
    quelle_datum: DATUM.test(String(f.quelle_datum)) ? f.quelle_datum : null, stufe: f.stufe, original: f.original ?? null,
    uebersetzung: f.uebersetzung ?? null, symbole: Array.isArray(f.symbole) ? f.symbole : [], pruefung: f.pruefung ?? {},
  }));
  const callZeilen = (r.calls as Record<string, unknown>[] || []).map((c, i) => ({
    id: callIds[i].id, art: c.art, symbol: c.symbol, name: c.name, waehrung: c.waehrung ?? null, ausfuehrung: c.ausfuehrung, these: c.these,
    fahrplan: c.fahrplan, outperformance_ab: c.outperformance_ab ?? null, horizont_bis: c.horizont_bis, ausstieg: c.ausstieg,
    scheitern: c.scheitern, einsatz: c.einsatz, ueberzeugung: c.ueberzeugung, faktenlage: c.faktenlage,
    benchmark_welt: c.benchmark_welt || "IUSQ.DE", benchmark_thema: c.benchmark_thema,
    fakten: ((c.fakten as string[]) || []).map((f) => karte.get(f) || f),
  }));
  const ereignisse = [
    ...((r.haltungen as Record<string, unknown>[]) || []).map((h) => ({ call_id: h.call, art: "haltung",
      daten: { haltung: h.haltung, begruendung: h.begruendung, aenderung: h.aenderung ?? null } })),
    ...((r.fahrplan_pruefung as Record<string, unknown>[]) || []).map((f) => ({ call_id: f.call, art: "fahrplan",
      daten: { punkt: f.punkt, urteil: f.urteil, begruendung: f.begruendung ?? null,
        fakten: ((f.fakten as string[]) || []).map((x) => karte.get(x) || x) } })),
  ];
  const felder = ["titel", "art", "beschreibung", "bis", "zwischenschritte", "wahrscheinlichkeit", "markt", "firmen", "status", "aenderung"];
  const treiberZeilen = ((r.treiber as Record<string, unknown>[]) || []).map((x) => ({
    id: x.eintrag === "neu" ? karte.get(String(x.lokal)) : x.id, eintrag: x.eintrag,
    ...Object.fromEntries(felder.filter((k) => x[k] !== undefined).map((k) => [k, x[k]])),
    fakten: ((x.fakten as string[]) || []).map((f) => karte.get(f) || f),
  }));
  const { data, error } = await SB.rpc("zt_veroeffentlichen", { b: { ausgabe, fakten: faktZeilen, calls: callZeilen, ereignisse, treiber: treiberZeilen } });
  if (error) throw new Fehler(422, "Veröffentlichung abgelehnt: " + error.message);
  return { ...(data as Record<string, unknown>), nummer, calls: callIds, treiber: treiberIds, fakten: faktZeilen.length, probe };
}

async function treiberVoll(id: string) {
  pruef(/^T-\d{4}$/.test(id), "id T-0001 erwartet");
  const t = await q<Row>(SB.from("zt_treiber").select("*").eq("id", id));
  pruef(t.length, "Treiber unbekannt", 404);
  const verlauf = await q(SB.from("zt_treiber_verlauf").select("ausgabe_id,eintrag,daten,erfasst_at").eq("treiber_id", id).order("id"));
  const ids = (t[0].fakten as string[]) || [];
  return { treiber: t[0], verlauf, fakten: ids.length ? await q(SB.from("zt_fakten").select("*").in("id", ids)) : [] };
}

// ------------------------------------------------------------------ Auskunft
async function auskunftOffen() {
  const fragen = await q<Record<string, unknown>>(SB.from("zt_fragen").select("id,bezug_art,bezug_id,frage,gestellt_at").eq("status", "offen")
    .order("gestellt_at").limit(20));
  const mitVerlauf = [];
  for (const f of fragen) {
    const vorher = await q<Record<string, unknown>>(SB.from("zt_fragen").select("frage,antwort,gestellt_at").eq("status", "beantwortet")
      .eq("bezug_id", String(f.bezug_id ?? "")).lt("gestellt_at", String(f.gestellt_at)).order("gestellt_at").limit(10));
    mitVerlauf.push({ ...f, verlauf: vorher });
  }
  const anfragen = await q<Record<string, unknown>>(SB.from("zt_anfragen").select("id,symbol").eq("status", "offen").order("gestellt_at").limit(10));
  return { jetzt: new Date().toISOString(), fragen: mitVerlauf, anfragen };
}
async function auskunftKontext(art: string, id: string) {
  if (art === "ausgabe") {
    const a = await q(SB.from("zt_ausgaben").select("*").eq("id", id));
    pruef(a.length, "Ausgabe unbekannt", 404);
    const calls = (await callsMitStand()).filter((c) => c.ausgabe_id === id || c.offen);
    return { ausgabe: a[0], calls, fakten: await q(SB.from("zt_fakten").select("*").eq("ausgabe_id", id)) };
  }
  if (art === "call") {
    const c = (await callsMitStand()).find((x) => x.id === id);
    pruef(c, "Call unbekannt", 404);
    const a = await q(SB.from("zt_ausgaben").select("*").eq("id", String(c!.ausgabe_id)));
    const ids = (c!.fakten as string[]) || [];
    return { call: c, ausgabe: a[0], fakten: ids.length ? await q(SB.from("zt_fakten").select("*").in("id", ids)) : [] };
  }
  const a = await q(SB.from("zt_ausgaben").select("*").order("veroeffentlicht_at", { ascending: false }).limit(2));
  return { ausgaben: a, calls: (await callsMitStand()).filter((c) => c.offen), zeugnis: await stand("zeugnis_autor") };
}

// ------------------------------------------------------------------ Werk
async function werkSymbole() {
  const calls = await q<Record<string, unknown>>(SB.from("zt_calls").select("symbol,benchmark_welt,benchmark_thema,waehrung"));
  const anfragen = await q<Record<string, unknown>>(SB.from("zt_anfragen").select("symbol,prognose").eq("status", "fertig"));
  const st = await q<{ stand: string }>(SB.from("depot_positionen").select("stand").order("stand", { ascending: false }).limit(1));
  const pos = st.length ? await q<Record<string, unknown>>(SB.from("depot_positionen").select("symbol").eq("stand", st[0].stand)) : [];
  const inst = await q<Record<string, unknown>>(SB.from("zt_instrumente").select("*"));
  const tr = await q<Row>(SB.from("zt_treiber").select("firmen").eq("status", "offen"));
  const treiber = [...new Set(tr.flatMap((x) => ((x.firmen as Row[]) || []).map((f) => String(f.symbol))))];
  return { calls, anfragen: anfragen.map((a) => ({ symbol: a.symbol, prognose: a.prognose })), depot: pos.map((p) => p.symbol), instrumente: inst,
    treiber, abdeckung: await stand("kurs_abdeckung") };
}
async function werkPrognosen() {
  const calls = await callsMitStand();
  const ausgaben = await alle<Row>((a, b) => SB.from("zt_ausgaben").select("id,art,veroeffentlicht_at,kennzahlen,diesmal_nichts,bester_kandidat,probe,statut_version").order("id").range(a, b));
  const anfragen = await q(SB.from("zt_anfragen").select("id,symbol,name,status,prognose,ergebnis,gestellt_at,beantwortet_at").eq("status", "fertig"));
  return { calls, ausgaben, anfragen };
}
async function werkDepot() {
  const st = await q<{ stand: string }>(SB.from("depot_positionen").select("stand").order("stand", { ascending: false }).limit(1));
  const positionen = st.length ? await q(SB.from("depot_positionen").select("*").eq("stand", st[0].stand)) : [];
  const arten = await alle<Row>((a, b) => SB.from("depot_positionen").select("symbol,art").order("stand").order("symbol").range(a, b));
  const cfd = [...new Set(arten.filter((a) => String(a.art || "").toUpperCase() === "CFD").map((a) => String(a.symbol)))];
  return {
    stand: st[0]?.stand ?? null, positionen,
    verlauf: await alle<Row>((a, b) => SB.from("depot_verlauf").select("*").order("datum").range(a, b)),
    trades: await alle<Row>((a, b) => SB.from("depot_trades").select("*").order("datum").order("id").range(a, b)),
    // Saxo-Buchungen seit Eröffnung: Gebühren, Dividenden, CFD-Finanzierung, Ein- und Auszahlungen (20.12.2026)
    buchungen: await alle<Row>((a, b) => SB.from("depot_buchungen").select("id,datum,typ,asset,name,symbol,betrag_chf,klasse").order("datum").order("id").range(a, b)),
    hebel: await q(SB.from("depot_instrumente").select("symbol,hebel")),
    cfd, instrumente: await q(SB.from("zt_instrumente").select("*")),
    zuordnung: await q(SB.from("zt_zuordnung").select("*")), einstellungen: await q(SB.from("zt_einstellungen").select("*")),
  };
}
async function upsert(tabelle: string, zeilen: Record<string, unknown>[], konflikt: string) {
  pruef(Array.isArray(zeilen) && zeilen.length <= 20000, "zeilen: Liste (höchstens 20000)");
  for (let i = 0; i < zeilen.length; i += 500) {
    const { error } = await SB.from(tabelle).upsert(zeilen.slice(i, i + 500), { onConflict: konflikt });
    if (error) throw new Fehler(422, `${tabelle}: ${error.message}`);
  }
  return { geschrieben: zeilen.length };
}
async function instrumente(zeilen: Record<string, unknown>[]) {
  const vorhanden = await q<Record<string, unknown>>(SB.from("zt_instrumente").select("*"));
  const k = new Map(vorhanden.map((z) => [String(z.symbol), z]));
  const fest = ["thema", "region", "benchmark", "saxo", "hebel", "land"];   // von Cyril gepflegt: nur setzen, wenn leer
  const aus = zeilen.map((z) => {
    const alt = k.get(String(z.symbol)) || {};
    const neu: Record<string, unknown> = { ...alt, ...z, aktualisiert_at: new Date().toISOString() };
    for (const f of fest) if (alt[f] != null && alt[f] !== "") neu[f] = alt[f];
    return neu;
  });
  return await upsert("zt_instrumente", aus, "symbol");
}
async function ereignisseWerk(zeilen: Record<string, unknown>[]) {
  pruef(Array.isArray(zeilen) && zeilen.length <= 2000, "zeilen: Liste");
  const einmal = ["ausgefuehrt", "nicht_ausgefuehrt", "ausgestiegen", "bedingung_verfallen"];
  const da = await q<Record<string, unknown>>(SB.from("zt_call_ereignisse").select("call_id,art").in("art", einmal));
  const k = new Set(da.map((x) => `${x.call_id}|${x.art}`));
  const neu = zeilen.filter((z) => einmal.includes(String(z.art)) && !k.has(`${z.call_id}|${z.art}`))
    .map((z) => ({ call_id: z.call_id, art: z.art, datum: z.datum ?? null, kurs: z.kurs ?? null, daten: z.daten ?? {}, quelle: "werk" }));
  if (neu.length) {
    const { error } = await SB.from("zt_call_ereignisse").insert(neu);
    if (error) throw new Fehler(422, error.message);
  }
  return { neu: neu.length };
}
async function standSchreiben(b: Record<string, unknown>) {
  const jetzt = new Date().toISOString();
  let n = 0;
  for (const [s, d] of Object.entries((b.stand as Record<string, unknown>) || {})) {
    pruef(/^[a-z_]{2,40}$/.test(s), `Schlüssel ${s} ungültig`);
    const { error } = await SB.from("zt_stand").upsert({ schluessel: s, daten: d, aktualisiert_at: jetzt }, { onConflict: "schluessel" });
    if (error) throw new Fehler(422, error.message);
    n++;
  }
  const p = ((b.prognosen as Record<string, unknown>[]) || []).map((x) => ({ quelle: x.quelle, id: x.id, daten: x.daten, aktualisiert_at: jetzt }));
  if (p.length) await upsert("zt_prognose_stand", p, "quelle,id");
  return { stand: n, prognosen: p.length };
}
async function lauf(rolleName: Rolle, b: Record<string, unknown>) {
  const z = { art: String(b.art || rolleName).slice(0, 40), status: b.status || "ok", modelle: b.modelle ?? {}, tokens: b.tokens ?? {},
    kennzahlen: b.kennzahlen ?? {}, text: b.text ? String(b.text).slice(0, 4000) : null, ende_at: b.status === "laeuft" ? null : new Date().toISOString() };
  if (b.id) {
    const { error } = await SB.from("zt_laeufe").update(z).eq("id", Number(b.id));
    if (error) throw new Fehler(422, error.message);
    return { id: b.id };
  }
  const { data, error } = await SB.from("zt_laeufe").insert(z).select("id").single();
  if (error) throw new Fehler(422, error.message);
  return data;
}

// ------------------------------------------------------------------ Verteilung
Deno.serve(async (req) => {
  const url = new URL(req.url);
  const teile = url.pathname.split("/").filter(Boolean);
  const i = teile.indexOf("zeitung");
  const [bereich, pfad] = [teile[i + 1] || "", teile[i + 2] || ""];
  try {
    if (bereich === "oidc") return await oidc(req);
    const r = await rolle(req);
    if (!r) return json({ fehler: "Schlüssel fehlt oder ungültig" }, 401);
    if (bereich !== r) return json({ fehler: `Diese Rolle (${r}) darf nicht auf /${bereich}` }, 403);
    const body = req.method === "POST" ? await req.json().catch(() => { throw new Fehler(400, "JSON erwartet"); }) : {};
    const G = req.method === "GET", P = req.method === "POST";
    if (pfad === "lauf" && P) return json(await lauf(r, body));
    if (r === "redaktion") {
      if (pfad === "lage" && G) return json(await lage());
      if (pfad === "kurse" && G) return json(await kurseHolen(symbole(url, 12), Number(url.searchParams.get("tage") || 400)));
      if (pfad === "suche" && G) return json(await suche(String(url.searchParams.get("q") || "").trim()));
      if (pfad === "einreichungen" && G) return json(await einreichungen(symbole(url, 6), url.searchParams.get("text") === "1"));
      if (pfad === "treiber" && G) return json(await treiberVoll(String(url.searchParams.get("id") || "")));
      if (pfad === "quellen" && G) return json(await quellenHolen(url, secKopf, htmlText, geheim));
      if (pfad === "veroeffentlichen" && P) return json(await veroeffentlichen(body));
      if (pfad === "statut-vorschlag" && P) {
        pruef(/^\d+\.\d+$/.test(String(body.version)) && txt(body.text, 100000) && txt(body.begruendung, 8000), "version, text, begruendung");
        const { error } = await SB.from("zt_statut").insert({ version: body.version, text: body.text, sha: await sha256(String(body.text)),
          status: "vorgeschlagen", begruendung: body.begruendung });
        if (error) throw new Fehler(422, error.message);
        return json({ version: body.version, status: "vorgeschlagen" });
      }
    }
    if (r === "auskunft") {
      if (pfad === "offen" && G) return json(await auskunftOffen());
      if (pfad === "kontext" && G) return json(await auskunftKontext(url.searchParams.get("art") || "allgemein", url.searchParams.get("id") || ""));
      if (pfad === "kurse" && G) return json(await kurseHolen(symbole(url, 12), Number(url.searchParams.get("tage") || 400)));
      if (pfad === "suche" && G) return json(await suche(String(url.searchParams.get("q") || "").trim()));
      if (pfad === "antwort" && P) {
        pruef(txt(body.antwort, 20000), "antwort fehlt");
        const { data, error } = await SB.from("zt_fragen").update({ status: "beantwortet", antwort: body.antwort, quellen: body.quellen ?? [],
          modell: body.modell ?? null, beantwortet_at: new Date().toISOString() }).eq("id", String(body.id)).eq("status", "offen").select("id");
        if (error) throw new Fehler(422, error.message);
        pruef((data || []).length === 1, "Frage nicht offen oder unbekannt", 409);
        return json({ id: body.id, status: "beantwortet" });
      }
      if (pfad === "anfrage" && P) {
        pruef(body.ergebnis && typeof body.ergebnis === "object" && body.prognose && typeof body.prognose === "object", "ergebnis und prognose nötig");
        const p = body.prognose as Record<string, unknown>;
        pruef(["kauf", "warnung", "neutral"].includes(String(p.art)) && DATUM.test(String(p.horizont_bis)), "prognose: art kauf|warnung|neutral und horizont_bis");
        const { data, error } = await SB.from("zt_anfragen").update({ status: "fertig", ergebnis: body.ergebnis, prognose: body.prognose,
          modell: body.modell ?? null, beantwortet_at: new Date().toISOString() }).eq("id", String(body.id)).eq("status", "offen").select("id,beantwortet_at");
        if (error) throw new Fehler(422, error.message);
        pruef((data || []).length === 1, "Anfrage nicht offen oder unbekannt", 409);
        return json(data![0]);
      }
      if (pfad === "fehler" && P) {
        const t = body.art === "anfrage" ? "zt_anfragen" : "zt_fragen";
        const feld = body.art === "anfrage" ? { status: "fehler", ergebnis: { fehler: String(body.grund || "").slice(0, 1000) } }
          : { status: "fehler", antwort: String(body.grund || "Keine Antwort möglich").slice(0, 1000) };
        const { error } = await SB.from(t).update(feld).eq("id", String(body.id)).eq("status", "offen");
        if (error) throw new Fehler(422, error.message);
        return json({ id: body.id, status: "fehler" });
      }
    }
    if (r === "werk") {
      if (pfad === "symbole" && G) return json(await werkSymbole());
      if (pfad === "prognosen" && G) return json(await werkPrognosen());
      if (pfad === "depot" && G) return json(await werkDepot());
      if (pfad === "treiber" && G) {
        return json({ treiber: await q(SB.from("zt_treiber").select("id,titel,markt,bis").eq("status", "offen").not("markt", "is", null)) });
      }
      // Schlüssel der Kursquellen (Cyril hinterlegt sie in der App unter Betrieb); nur die Werk-Rolle kommt hierher
      if (pfad === "schluessel" && G) {
        return json({ massive: (await geheim("massive_apikey")) || null, sec: (await geheim("sec_kontakt")) || null });
      }
      if (pfad === "kurse" && G) {
        const s = symbole(url, 60);
        const seit = url.searchParams.get("seit") || "2024-01-01";
        const z = await alle<Row>((a, b) => SB.from("zt_kurse").select("*").in("symbol", s).gte("datum", seit).order("symbol").order("datum").range(a, b));
        return json({ zeilen: z });
      }
      if (pfad === "kurse" && P) return json(await upsert("zt_kurse", body.zeilen, "symbol,datum"));
      if (pfad === "instrumente" && P) return json(await instrumente(body.zeilen));
      if (pfad === "daten" && P) return json(await upsert("zt_daten", body.zeilen, "quelle,schluessel,datum"));
      if (pfad === "ereignisse" && P) return json(await ereignisseWerk(body.zeilen));
      if (pfad === "stand" && P) return json(await standSchreiben(body));
    }
    return json({ fehler: `unbekannter Weg ${req.method} /${bereich}/${pfad}` }, 404);
  } catch (e) {
    const s = e instanceof Fehler ? e.status : 500;
    return json({ fehler: (e as Error).message }, s);
  }
});
