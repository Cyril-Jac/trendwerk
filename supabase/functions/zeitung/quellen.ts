// Quellen der Recherche (Statut 0.10, Abschnitt 3a) – von der Edge Function geholt, weil die KI-Sitzung der Redaktion keine
// Adressen selbst abrufen darf (das verlangt eine Freigabe, die im Lauf niemand gibt). Alles gratis und ohne Konto.
// Fehlt eine Quelle oder antwortet sie nicht, kommt ein Hinweis statt eines Fehlers: Der Lauf geht weiter, die Lücke wird vermerkt.
//
//   maerkte        Prognosemärkte zu einem Begriff (Polymarket und Kalshi), dünne Märkte fallen weg
//   maerkte_top    was gerade Geld anzieht: die Polymarket-Ereignisse mit dem grössten Umsatz der letzten 24 h (ohne Sport, Krypto-Kurse, Kultur)
//   schlagzeilen   was die grossen Redaktionen gerade bringen (FT, CNBC, MarketWatch, NYT, BBC, Guardian, Economist, Nikkei, NZZ, Handelsblatt)
//   news           Artikel zu einem Begriff: zuerst diese Redaktionen, dann GDELT (englisch) als Ergänzung; gesperrte Seiten fallen weg
//   edgar          Volltextsuche in Einreichungen bei der SEC, mit den Fundstellen im Text (Garantien, Kunden, Lieferanten)
//   etf            Bestand eines SPDR-ETFs (Sektor, Branche, Region) als Kandidaten-Universum, optional nach Sektor gefiltert
//   aufmerksamkeit Wikipedia-Seitenaufrufe: letzte 7 Tage gegen die 30 Tage davor
//   cot            Positionierung der Spekulanten an US-Terminbörsen (CFTC Commitments of Traders)
//   notenbanken    Mitteilungen von Fed, EZB, SNB, BoJ und BoE
//   termine        Quartalszahlen grosser US-Firmen (Finnhub) und Konjunkturdaten dieser Woche (ForexFactory)

type Row = Record<string, unknown>;
const UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36" };
const pause = (ms: number) => new Promise((x) => setTimeout(x, ms));
const zahl = (x: unknown) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };

export async function abrufen(u: string, kopf: Record<string, string> = UA, versuche = 2, warten = 1500): Promise<Response | null> {
  for (let i = 0; i < versuche; i++) {
    try {
      const r = await fetch(u, { headers: kopf, signal: AbortSignal.timeout(25_000) });
      if (r.status === 429 || r.status >= 500) { await pause(warten * (i + 1)); continue; }
      return r;
    } catch (_) {
      await pause(warten * (i + 1));
    }
  }
  return null;
}

// Seiten, die als Faktenquelle gesperrt sind (Aggregatoren, SEO- und KI-Textseiten); Statut 0.10, 3.2
export const GESPERRT = ["stockanalysis.com", "finviz.com", "tradingkey.com", "ifyouspent.com", "tldrdailynews.com", "cryptobriefing.com",
  "financialmarkets.com", "tikr.com", "panabee.com", "newsbeep.com", "stocktitan.net", "beinsure.com", "api.finexus.net", "vistapglobal.com",
  "thursdaytimes.com", "thecompanychronicle.com", "valueaddvc.com", "atlas-stocks.com", "fxnx.com", "mitrade.com", "litefinance.org",
  "kapitalmarktexperten.de", "aktiencheck.de", "trading-treff.de", "boerse-global.de", "securities.io", "theaiinsider.tech",
  "financecalendar.com", "forexfundamentals.com", "fourweekmba.com", "grafa.com", "briefs.co", "govspending.org", "upstox.com",
  "kotakneo.com", "hdfcsky.com", "admiralmarkets.com", "blockonomi.com", "financefeeds.com", "eurasiabusinessnews.com", "marketbeat.com",
  "gurufocus.com", "247wallst.com", "investorplace.com", "seekingalpha.com", "zacks.com", "benzinga.com", "fool.com", "kiplinger.com",
  "simplywall.st", "msn.com", "yahoo.com", "investing.com", "stocktwits.com", "webull.com", "tradingview.com"];
export const gesperrt = (url: string) => {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return GESPERRT.some((d) => h === d || h.endsWith("." + d));
  } catch (_) {
    return false;
  }
};

// ------------------------------------------------------------------ Prognosemärkte
const PM = "https://gamma-api.polymarket.com";
const KA = "https://api.elections.kalshi.com/trade-api/v2";
// Dünne Märkte zählen nicht (Statut 0.10, 3a.3): wenig Geld drin heisst wenig Aussage
export const MIN_VOLUMEN_USD = 100_000, MIN_LIQ_USD = 5_000, MIN_KALSHI_KONTRAKTE = 20_000;
const PM_WEG = new Set(["sports", "games", "esports", "crypto prices", "movies", "culture", "tweet markets", "box office", "music", "awards",
  "nfl", "nba", "soccer", "mentions", "weather", "pop culture", "celebrities", "hide from new", "crypto culture"]);

function json<T>(x: unknown, standard: T): T {
  if (typeof x !== "string") return (x as T) ?? standard;
  try { return JSON.parse(x) as T; } catch (_) { return standard; }
}
export function pmJa(m: Row): number | null {
  const preise = json<unknown[]>(m.outcomePrices, []), namen = json<unknown[]>(m.outcomes, ["Yes", "No"]).map((n) => String(n).toLowerCase());
  const p = Number(preise[namen.includes("yes") ? namen.indexOf("yes") : 0]);
  return Number.isFinite(p) && p >= 0 && p <= 1 ? Math.round(p * 1000) / 1000 : null;
}
export function pmMarkt(m: Row, e: Row | null) {
  return {
    quelle: "Polymarket", ereignis: String(e?.title || m.question || "").slice(0, 200), frage: String(m.question || "").slice(0, 300),
    auspraegung: m.groupItemTitle ? String(m.groupItemTitle).slice(0, 80) : null, ja: pmJa(m),
    volumen_usd: Math.round(zahl(m.volumeNum ?? m.volume)), umsatz_24h_usd: Math.round(zahl(m.volume24hr)),
    liquiditaet_usd: Math.round(zahl(m.liquidityNum ?? m.liquidity)), ende: String(m.endDate || e?.endDate || "").slice(0, 10),
    url: `https://polymarket.com/event/${e?.slug || m.slug}`,
  };
}
const dick = (x: { volumen_usd: number; liquiditaet_usd: number }) => x.volumen_usd >= MIN_VOLUMEN_USD && x.liquiditaet_usd >= MIN_LIQ_USD;

async function polymarketSuche(q: string) {
  const r = await abrufen(`${PM}/public-search?q=${encodeURIComponent(q)}&limit_per_type=12&events_status=active`);
  if (!r || !r.ok) return { maerkte: [], hinweis: `Polymarket antwortet nicht (${r?.status ?? "keine Antwort"})` };
  const j = await r.json();
  const aus = [];
  for (const e of (j?.events || []) as Row[]) {
    if (e.closed) continue;
    for (const m of (e.markets || []) as Row[]) {
      if (m.closed || m.active === false) continue;
      const z = pmMarkt(m, e);
      if (z.ja !== null && dick(z)) aus.push(z);
    }
  }
  return { maerkte: aus.sort((a, b) => b.volumen_usd - a.volumen_usd).slice(0, 15) };
}

let kalshiSerien: { bis: number; liste: Row[] } | null = null;
const KALSHI_KAT = ["Economics", "Financials", "Companies", "Politics", "World", "Science and Technology", "Climate and Weather"];
async function kalshiSuche(q: string) {
  if (!kalshiSerien || kalshiSerien.bis < Date.now()) {
    const liste: Row[] = [];
    for (const k of KALSHI_KAT) {
      const r = await abrufen(`${KA}/series?category=${encodeURIComponent(k)}`, { ...UA, Accept: "application/json" });
      if (r && r.ok) liste.push(...(((await r.json())?.series || []) as Row[]));
    }
    if (!liste.length) return { maerkte: [], hinweis: "Kalshi antwortet nicht" };
    kalshiSerien = { bis: Date.now() + 3600_000, liste };
  }
  // Serientitel sind kurz («Fed meeting», «CPI»): jedes Wort zählt einzeln, die Serien mit den meisten Treffern zuerst
  const woerter = q.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const serien = kalshiSerien.liste.map((s) => {
    const t = `${s.title} ${s.ticker}`.toLowerCase();
    return { s, n: woerter.filter((w) => new RegExp(`\\b${w.replace(/[^a-z0-9]/g, "")}`).test(t)).length };
  }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 24).map((x) => x.s);
  const antworten: { s: Row; m: Row[] }[] = [];
  for (let i = 0; i < serien.length; i += 6) {   // höchstens sechs gleichzeitig, sonst antwortet Kalshi mit 429
    antworten.push(...await Promise.all(serien.slice(i, i + 6).map(async (s) => {
      const r = await abrufen(`${KA}/markets?series_ticker=${encodeURIComponent(String(s.ticker))}&status=open&limit=100`,
        { ...UA, Accept: "application/json" }, 3, 1200);
      return { s, m: r && r.ok ? (((await r.json())?.markets || []) as Row[]) : [] };
    })));
  }
  const aus = [];
  for (const { s, m: liste } of antworten) {
    for (const m of liste) {
      const vol = zahl(m.volume_fp ?? m.volume);
      if (vol < MIN_KALSHI_KONTRAKTE) continue;
      aus.push({ quelle: "Kalshi", ereignis: String(s.title || ""), frage: String(m.title || "").slice(0, 300),
        auspraegung: m.yes_sub_title ? String(m.yes_sub_title).slice(0, 80) : null,
        ja: Math.round(zahl(m.last_price_dollars ?? (zahl(m.last_price) / 100)) * 1000) / 1000,
        volumen_kontrakte: Math.round(vol), umsatz_24h_kontrakte: Math.round(zahl(m.volume_24h_fp ?? m.volume_24h)),
        offene_kontrakte: Math.round(zahl(m.open_interest_fp ?? m.open_interest)), ende: String(m.close_time || "").slice(0, 10),
        url: `https://kalshi.com/markets/${String(s.ticker).toLowerCase()}` });
    }
  }
  return { maerkte: aus.sort((a, b) => b.volumen_kontrakte - a.volumen_kontrakte).slice(0, 12) };
}

async function maerkte(q: string) {
  if (q.length < 3 || q.length > 80) return { hinweis: "Suchbegriff 3 bis 80 Zeichen, englisch (z. B. «fed january», «tariff», «recession»)" };
  const [p, k] = await Promise.all([polymarketSuche(q), kalshiSuche(q)]);
  return { begriff: q, polymarket: p.maerkte, kalshi: k.maerkte, hinweise: [p.hinweis, k.hinweis].filter(Boolean),
    regel: `Nur Märkte mit mindestens ${MIN_VOLUMEN_USD.toLocaleString("de-CH")} USD Umsatz und ${MIN_LIQ_USD.toLocaleString("de-CH")} USD Liquidität (Polymarket) bzw. ${MIN_KALSHI_KONTRAKTE.toLocaleString("de-CH")} gehandelten Kontrakten (Kalshi).` };
}

async function maerkteTop() {
  const r = await abrufen(`${PM}/events?closed=false&active=true&order=volume24hr&ascending=false&limit=100`);
  if (!r || !r.ok) return { ereignisse: [], hinweis: `Polymarket antwortet nicht (${r?.status ?? "keine Antwort"})` };
  const aus = [];
  for (const e of ((await r.json()) || []) as Row[]) {
    const tags = ((e.tags || []) as Row[]).map((t) => String(t.label || "").toLowerCase());
    if (tags.some((t) => PM_WEG.has(t))) continue;
    const m = ((e.markets || []) as Row[]).filter((x) => !x.closed).map((x) => pmMarkt(x, e)).filter((x) => x.ja !== null && dick(x))
      .sort((a, b) => (b.ja ?? 0) - (a.ja ?? 0)).slice(0, 4);   // die wahrscheinlichsten Ausgänge zuerst
    if (!m.length) continue;
    aus.push({ ereignis: String(e.title || ""), themen: tags.slice(0, 5), umsatz_24h_usd: Math.round(zahl(e.volume24hr)),
      url: `https://polymarket.com/event/${e.slug}`, maerkte: m });
    if (aus.length >= 25) break;
  }
  return { ereignisse: aus, regel: "Polymarket-Ereignisse mit dem grössten Umsatz der letzten 24 Stunden, ohne Sport, Krypto-Kurse und Kultur." };
}

// ------------------------------------------------------------------ Nachrichten
// Zuerst die Schlagzeilen grosser Redaktionen direkt aus ihren RSS-Feeds (live geprüft 21.12.2026: alle frisch; die WSJ-Feeds
// unter feeds.a.dj.com sind seit Januar 2025 tot, MarketWatch gehört zum selben Haus). GDELT ergänzt mit der Breite, ist aber
// von Supabase aus oft überlastet und liefert viele kleine Seiten: darum nur englisch und nur als Ergänzung.
export const ZEITUNGEN: [string, string, string][] = [
  ["Financial Times (Märkte)", "https://www.ft.com/markets?format=rss", "en"],
  ["Financial Times (Firmen)", "https://www.ft.com/companies?format=rss", "en"],
  ["CNBC", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114", "en"],
  ["MarketWatch", "https://feeds.content.dowjones.io/public/rss/mw_topstories", "en"],
  ["New York Times (Wirtschaft)", "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml", "en"],
  ["BBC (Wirtschaft)", "https://feeds.bbci.co.uk/news/business/rss.xml", "en"],
  ["The Guardian (Wirtschaft)", "https://www.theguardian.com/business/rss", "en"],
  ["The Economist (Finanzen)", "https://www.economist.com/finance-and-economics/rss.xml", "en"],
  ["Nikkei Asia", "https://asia.nikkei.com/rss/feed/nar", "en"],
  ["NZZ (Finanzen)", "https://www.nzz.ch/finanzen.rss", "de"],
  ["Handelsblatt (Finanzen)", "https://www.handelsblatt.com/contentexport/feed/finanzen", "de"],
];
type Artikel = { titel: string; url: string; quelle: string; datum: string | null; sprache: string; land: string | null; text: string | null; herkunft: string };
let zeitungenAblage: { bis: number; liste: Artikel[]; hinweise: string[] } | null = null;
async function zeitungen(): Promise<{ liste: Artikel[]; hinweise: string[] }> {
  if (zeitungenAblage && zeitungenAblage.bis > Date.now()) return zeitungenAblage;
  const hinweise: string[] = [];
  const je = await Promise.all(ZEITUNGEN.map(async ([name, u, sprache]) => {
    const r = await abrufen(u, UA, 2, 800);
    if (!r || !r.ok) { hinweise.push(`${name}: keine Antwort (${r?.status ?? "–"})`); return []; }
    return rssEintraege(await r.text()).filter((e) => e.titel && e.url).map((e) => ({ titel: e.titel, url: e.url, quelle: name,
      datum: e.datum || null, sprache, land: null, text: e.text ? e.text.slice(0, 300) : null, herkunft: "rss" }));
  }));
  zeitungenAblage = { bis: Date.now() + 10 * 60_000, liste: je.flat().filter((a) => !gesperrt(a.url)), hinweise };
  return zeitungenAblage;
}
// Suche wie bei GDELT: Wortgruppen in Anführungszeichen, «OR» trennt Alternativen; innerhalb einer Alternative muss alles vorkommen
export function passt(text: string, q: string): boolean {
  const t = text.toLowerCase();
  const alternativen = q.replace(/sourcelang:\S+|sourcecountry:\S+|domainis?:\S+/gi, " ").replace(/[()]/g, " ").split(/\s+OR\s+/);
  return alternativen.some((alt) => {
    const phrasen = [...alt.matchAll(/"([^"]+)"/g)].map((m) => m[1].toLowerCase().trim());
    const woerter = alt.replace(/"[^"]*"/g, " ").toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z0-9äöüéèà&.-]/g, "")).filter((w) => w.length > 1);
    const begriffe = [...phrasen, ...woerter];
    return begriffe.length > 0 && begriffe.every((b) => new RegExp(`(^|[^a-z0-9])${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(t));
  });
}
const frisch = (a: { datum: string | null }, grenze: string) => !a.datum || a.datum >= grenze;
export async function schlagzeilen(tage = 2) {
  const grenze = new Date(Date.now() - Math.min(Math.max(tage, 1), 14) * 86400_000).toISOString().slice(0, 10);
  const { liste, hinweise } = await zeitungen();
  const je: Record<string, Artikel[]> = {};
  for (const a of liste.filter((x) => frisch(x, grenze))) (je[a.quelle] ||= []).push(a);
  const aus = Object.fromEntries(Object.entries(je).map(([k, l]) => [k, l.sort((x, y) => String(y.datum).localeCompare(String(x.datum))).slice(0, 12)]));
  return { seit: grenze, zeitungen: aus, hinweise,
    regel: "Stufe C. Schlagzeilen der grossen Redaktionen direkt aus ihren Feeds; als Fakt zitiert wird der Artikel selbst." };
}
// GDELT sperrt die Adressen von Supabase oft (live 21.12.2026: 2 von 7 Abfragen beantwortet): ein Versuch mit kurzer Frist, nach
// einem Ausfall 15 Minuten Pause, damit ein Lauf nicht bei jeder Suche eine halbe Minute wartet
let gdeltPauseBis = 0;
async function gdelt(q: string, t: number): Promise<{ artikel: Artikel[]; hinweis?: string }> {
  if (Date.now() < gdeltPauseBis) return { artikel: [], hinweis: "GDELT übersprungen (kurz vorher nicht erreichbar); ergänzende Quelle" };
  const such = /sourcelang:/i.test(q) ? q : `${/\sOR\s/.test(q) && !q.trim().startsWith("(") ? `(${q})` : q} sourcelang:english`;
  const u = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(such)}&mode=artlist&format=json&maxrecords=100&timespan=${t}d&sort=hybridrel`;
  let text = "";
  try {
    const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15_000) });
    text = r.ok ? await r.text() : "";
  } catch (_) { /* unten als Ausfall behandelt */ }
  if (text.startsWith("{")) {
    return { artikel: (((JSON.parse(text)?.articles) || []) as Row[]).filter((a) => !gesperrt(String(a.url))).map((a) => ({
      titel: String(a.title || ""), url: String(a.url), quelle: String(a.domain || ""), datum: String(a.seendate || "").replace(/^(\d{4})(\d{2})(\d{2}).*/, "$1-$2-$3"),
      sprache: String(a.language || ""), land: a.sourcecountry ? String(a.sourcecountry) : null, text: null, herkunft: "gdelt" })) };
  }
  if (text.includes("Your search") || text.includes("too short") || text.includes("Invalid")) return { artikel: [], hinweis: "GDELT: " + text.slice(0, 160) };
  gdeltPauseBis = Date.now() + 15 * 60_000;
  return { artikel: [], hinweis: "GDELT antwortet nicht (ergänzende Quelle)" };
}
export async function news(q: string, tage = 7) {
  if (q.length < 3 || q.length > 200) return { hinweis: "Suchbegriff 3 bis 200 Zeichen; Wortgruppen in Anführungszeichen, Alternativen mit OR" };
  const t = Math.min(Math.max(tage, 1), 90);
  const grenze = new Date(Date.now() - t * 86400_000).toISOString().slice(0, 10);
  const [z, g] = await Promise.all([zeitungen(), gdelt(q, t)]);
  const gesehen = new Set<string>();
  const einmal = (a: Artikel) => {
    const k = a.titel.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
    if (!k || gesehen.has(k) || gesehen.has(a.url)) return false;
    gesehen.add(k); gesehen.add(a.url);
    return true;
  };
  const aus = z.liste.filter((a) => frisch(a, grenze) && passt(`${a.titel} ${a.text || ""}`, q))
    .sort((x, y) => String(y.datum).localeCompare(String(x.datum))).filter(einmal).slice(0, 25);
  const breite = g.artikel.filter(einmal).slice(0, Math.max(10, 40 - aus.length));
  return { begriff: q, tage: t, artikel: [...aus, ...breite], zeitungen: aus.length, gdelt: breite.length,
    hinweise: [...z.hinweise, g.hinweis].filter(Boolean),
    regel: "Zuerst grosse Redaktionen (FT, CNBC, MarketWatch, NYT, BBC, Guardian, Economist, Nikkei, NZZ, Handelsblatt; ihre Feeds reichen zwei bis drei Tage zurück), dann GDELT (englisch, oft nicht erreichbar). Für Älteres oder Nischenthemen die Websuche. Schlagzeilen sind Hinweise: als Fakt zitiert wird der Artikel selbst." };
}

// ------------------------------------------------------------------ SEC-Volltextsuche (Prüfung, nicht Ideensuche)
export function fundstellen(text: string, begriffe: string[], max = 3, breite = 320): string[] {
  const aus: string[] = [];
  const klein = text.toLowerCase();
  // der genaueste Begriff zuerst (meist der längste; ein Firmenname steht sonst schon auf dem Deckblatt), Deckblatt überspringen
  const start = text.length > 6000 ? 1500 : 0;
  for (const b of [...begriffe].sort((x, y) => y.length - x.length)) {
    let i = start;
    while (aus.length < max && (i = klein.indexOf(b.toLowerCase(), i)) >= 0) {
      const a = Math.max(0, i - breite), e = Math.min(text.length, i + b.length + breite);
      const stelle = (a > 0 ? "…" : "") + text.slice(a, e).replace(/\s+/g, " ").trim() + (e < text.length ? "…" : "");
      if (!aus.some((x) => x.includes(text.slice(i, i + b.length + 40)))) aus.push(stelle);
      i += b.length + breite;
    }
  }
  return aus;
}
export function begriffeAus(q: string): string[] {
  const phrasen = [...q.matchAll(/"([^"]{3,80})"/g)].map((m) => m[1]);
  const rest = q.replace(/"[^"]*"/g, " ").split(/\s+/).filter((w) => w.length > 3 && !/^(and|or|not)$/i.test(w));
  return phrasen.length ? phrasen : rest;
}
async function edgar(q: string, formen: string, tage: number, kopf: Record<string, string> | null, htmlText: (h: string) => string) {
  if (!kopf) return { hinweis: "SEC-Zugang nicht eingerichtet (Kontaktadresse in der App unter Betrieb)." };
  if (q.length < 3 || q.length > 120) return { hinweis: "Suchbegriff 3 bis 120 Zeichen, englisch; Wortgruppen in Anführungszeichen" };
  const bis = new Date().toISOString().slice(0, 10), von = new Date(Date.now() - Math.min(Math.max(tage, 7), 730) * 86400_000).toISOString().slice(0, 10);
  const f = /^[A-Z0-9,\-\/ ]{1,80}$/i.test(formen) ? formen : "8-K,10-Q,10-K,6-K,20-F";
  const r = await abrufen(`https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(q)}&forms=${encodeURIComponent(f)}&dateRange=custom&startdt=${von}&enddt=${bis}`,
    { ...kopf, Accept: "application/json" }, 3, 2000);
  if (!r || !r.ok) return { hinweis: `SEC-Volltextsuche antwortet nicht (${r?.status ?? "keine Antwort"})` };
  const j = await r.json().catch(() => null);
  if (!j?.hits) return { hinweis: "SEC-Volltextsuche: keine lesbare Antwort (vorübergehend), später nochmals" };
  const begriffe = begriffeAus(q);
  const treffer = [];
  for (const h of ((j.hits.hits || []) as Row[]).slice(0, 10)) {
    const src = (h._source || {}) as Row;
    const [adsh, datei] = String(h._id || "").split(":");
    const cik = String(((src.ciks || []) as string[])[0] || "");
    if (!adsh || !datei || !cik) continue;
    const url = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${adsh.replace(/-/g, "")}/${datei}`;
    treffer.push({ firma: String(((src.display_names || []) as string[])[0] || "").slice(0, 120), form: src.form || src.file_type,
      datum: src.file_date, url, stellen: [] as string[] });
  }
  for (const t of treffer.slice(0, 5)) {
    await pause(150);
    const d = await abrufen(t.url, kopf, 1);
    if (d && d.ok) t.stellen = fundstellen(htmlText(await d.text()), begriffe);
  }
  return { begriff: q, formen: f, von, bis, treffer_gesamt: zahl(j.hits.total?.value ?? j.hits.total), treffer,
    regel: "Stufe A. Zum Prüfen von Garantien, Verpflichtungen, Kunden und Lieferanten, nicht zur Ideensuche (Einreichungen sind meist eingepreist)." };
}

// ------------------------------------------------------------------ ETF-Bestand (Kandidaten-Universum)
export const SPDR: Record<string, string> = {
  XLK: "Technologie (USA)", XLF: "Finanzen (USA)", XLE: "Energie (USA)", XLV: "Gesundheit (USA)", XLI: "Industrie (USA)",
  XLY: "Zyklischer Konsum (USA)", XLP: "Basiskonsum (USA)", XLU: "Versorger (USA)", XLB: "Grundstoffe (USA)", XLRE: "Immobilien (USA)",
  XLC: "Kommunikation (USA)", XSD: "Halbleiter (USA)", XSW: "Software und Dienste (USA)", XBI: "Biotechnologie (USA)", XPH: "Pharma (USA)",
  XHE: "Medizintechnik (USA)", XHS: "Gesundheitsdienste (USA)", KRE: "Regionalbanken (USA)", KBE: "Banken (USA)", KIE: "Versicherungen (USA)",
  KCE: "Kapitalmärkte (USA)", XME: "Metalle und Bergbau (USA)", XOP: "Öl- und Gasförderung (USA)", XES: "Ölfeld-Dienste (USA)",
  XAR: "Luftfahrt und Verteidigung (USA)", XHB: "Hausbau (USA)", XRT: "Detailhandel (USA)", XTN: "Transport (USA)", XTL: "Telekom (USA)",
  GNR: "Rohstoffe weltweit", SPEU: "Europa (ohne Branchenangabe)", SPDW: "Industrieländer ohne USA (ohne Branchenangabe)",
  SPEM: "Schwellenländer (ohne Branchenangabe)",
  // Europa nach Sektor (UCITS, mit Land und Branche je Titel; Filter --sektor sucht in der Branche, z. B. Banks, Insurance)
  STZ: "Finanzen (Europa)", STN: "Energie (Europa)", STW: "Gesundheit (Europa)", STQ: "Industrie (Europa)", STK: "Technologie (Europa)",
  STR: "Zyklischer Konsum (Europa)", STS: "Basiskonsum (Europa)", STP: "Grundstoffe (Europa)", STU: "Versorger (Europa)", STT: "Kommunikation (Europa)",
};
const EUROPA = new Set(["STZ", "STN", "STW", "STQ", "STK", "STR", "STS", "STP", "STU", "STT"]);
async function entpacken(buf: Uint8Array, name: string): Promise<string | null> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let ende = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (dv.getUint32(i, true) === 0x06054b50) { ende = i; break; }
  if (ende < 0) return null;
  let p = dv.getUint32(ende + 16, true);
  const n = dv.getUint16(ende + 10, true);
  for (let k = 0; k < n; k++) {
    const art = dv.getUint16(p + 10, true), groesse = dv.getUint32(p + 20, true);
    const ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lk = dv.getUint16(p + 32, true), lokal = dv.getUint32(p + 42, true);
    const datei = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + ln));
    if (datei === name) {
      const start = lokal + 30 + dv.getUint16(lokal + 26, true) + dv.getUint16(lokal + 28, true);
      const roh = buf.subarray(start, start + groesse);
      if (art === 0) return new TextDecoder().decode(roh);
      const strom = new Blob([roh.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(strom).text();
    }
    p += 46 + ln + lx + lk;
  }
  return null;
}
const xmlText = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
export async function xlsxZeilen(buf: Uint8Array): Promise<string[][]> {
  const geteilt = await entpacken(buf, "xl/sharedStrings.xml");
  const texte = geteilt ? [...geteilt.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xmlText([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""))) : [];
  const blatt = await entpacken(buf, "xl/worksheets/sheet1.xml");
  if (!blatt) return [];
  const spalte = (ref: string) => { let n = 0; for (const c of ref.replace(/\d+/g, "")) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1; };
  return [...blatt.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((zeile) => {
    const aus: string[] = [];
    for (const z of zeile[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const typ = /t="(\w+)"/.exec(z[2])?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(z[3] || "")?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(z[3] || "")?.[1] ?? "";
      aus[spalte(z[1])] = typ === "s" ? (texte[Number(v)] ?? "") : xmlText(v);
    }
    return aus;
  });
}
export function etfPosten(z: string[][]) {
  // Zwei Formate: USA (Name, Ticker, …, Weight, Sector, …, Local Currency) und Europa (ISIN, SEDOL, Security Name, Currency, …,
  // Percent of Fund, Trade Country Name, …, Sector Classification, Industry Classification)
  const k = z.findIndex((x) => (x.includes("Name") && x.includes("Ticker")) || (x.includes("ISIN") && x.includes("Security Name")));
  if (k < 0) return null;
  const kopf = z[k], sp = (n: string) => kopf.indexOf(n);
  const name = sp("Name") >= 0 ? sp("Name") : sp("Security Name"), gewicht = sp("Weight") >= 0 ? sp("Weight") : sp("Percent of Fund");
  const leer = (x: unknown) => (x && x !== "-" ? String(x) : null);
  const stand = String((z.find((x) => /^Holdings/.test(String(x[0] || ""))) || [])[1] || "").replace("As of ", "");
  const posten = z.slice(k + 1).filter((x) => x[name] && Number(x[gewicht]) > 0).map((x) => ({
    name: x[name], ticker: leer(x[sp("Ticker")]), isin: leer(x[sp("ISIN")]), gewicht_prozent: Math.round(Number(x[gewicht]) * 100) / 100,
    sektor: leer(x[sp("Sector")] ?? x[sp("Sector Classification")]), branche: leer(x[sp("Industry Classification")]),
    land: leer(x[sp("Trade Country Name")]), waehrung: leer(x[sp("Local Currency")] ?? x[sp("Currency")]),
  }));
  return { stand, posten };
}
async function etf(symbol: string, sektor: string) {
  const s = symbol.toUpperCase();
  if (!SPDR[s]) return { hinweis: `Unbekannter ETF. Verfügbar: ${Object.entries(SPDR).map(([k, v]) => `${k} (${v})`).join(", ")}` };
  const u = EUROPA.has(s) ? `https://www.ssga.com/library-content/products/fund-data/etfs/emea/holdings-daily-emea-en-${s.toLowerCase()}-fp.xlsx`
    : `https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-${s.toLowerCase()}.xlsx`;
  const r = await abrufen(u);
  if (!r || !r.ok) return { symbol: s, hinweis: `Bestand von ${s} nicht erreichbar (${r?.status ?? "keine Antwort"})` };
  const e = etfPosten(await xlsxZeilen(new Uint8Array(await r.arrayBuffer())));
  if (!e) return { symbol: s, hinweis: "Bestandsdatei unlesbar" };
  const f = sektor.toLowerCase();
  const posten = e.posten.filter((x) => !f || `${x.sektor || ""} ${x.branche || ""}`.toLowerCase().includes(f));
  const branchen: Record<string, number> = {};
  for (const x of e.posten) {
    const b = x.branche || x.sektor;
    if (b) branchen[b] = Math.round(((branchen[b] || 0) + x.gewicht_prozent) * 100) / 100;
  }
  return { symbol: s, name: SPDR[s], stand: e.stand, anzahl: posten.length, branchen, posten: posten.slice(0, 60),
    regel: EUROPA.has(s) ? "Europa: kein Ticker, aber ISIN, Land und Branche je Titel; das Yahoo-Symbol mit «suche <Name>» finden."
      : "Ticker ausserhalb der USA sind lokale Kürzel ohne Börsenendung: das Yahoo-Symbol mit «suche» finden." };
}

// ------------------------------------------------------------------ Aufmerksamkeit (Wikipedia-Seitenaufrufe)
async function aufmerksamkeit(artikel: string[], sprache: string, kontakt: string) {
  const tag = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const bis = new Date(Date.now() - 86400_000), von = new Date(Date.now() - 41 * 86400_000);
  const aus = [];
  for (const a of artikel.slice(0, 8)) {
    const titel = a.trim().replace(/ /g, "_");
    const r = await abrufen(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${sprache}.wikipedia/all-access/user/${encodeURIComponent(titel)}/daily/${tag(von)}/${tag(bis)}`,
      { "User-Agent": `Trendwerk-Zeitung/1.0 (${kontakt || "privat"})`, "Api-User-Agent": `Trendwerk-Zeitung/1.0 (${kontakt || "privat"})` }, 2, 1000);
    if (!r || !r.ok) { aus.push({ artikel: titel, hinweis: r?.status === 404 ? "Artikel nicht gefunden (genauen Titel der Wikipedia-Seite nehmen)" : "keine Antwort" }); continue; }
    const w = (((await r.json())?.items || []) as Row[]).map((x) => zahl(x.views));
    const letzte = w.slice(-7), davor = w.slice(-37, -7);
    const m = (l: number[]) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
    aus.push({ artikel: titel, mittel_7_tage: Math.round(m(letzte)), mittel_30_tage_davor: Math.round(m(davor)),
      faktor: m(davor) ? Math.round((m(letzte) / m(davor)) * 100) / 100 : null, url: `https://${sprache}.wikipedia.org/wiki/${encodeURIComponent(titel)}` });
    await pause(120);
  }
  return { sprache, artikel: aus, regel: "Stufe D (Aufmerksamkeit, nie Fakt): Faktor über 1.5 heisst, das Thema zieht gerade deutlich mehr Leser an als im Monat davor." };
}

// ------------------------------------------------------------------ Positionierung (CFTC)
async function cot(q: string) {
  if (!/^[A-Za-z0-9 .&\-]{3,40}$/.test(q)) return { hinweis: "Suchbegriff 3 bis 40 Zeichen (englisch, z. B. «crude oil», «gold», «s&p 500», «japanese yen»)" };
  const wo = encodeURIComponent(`upper(market_and_exchange_names) like '%${q.toUpperCase().replace(/'/g, "")}%'`);
  const r = await abrufen(`https://publicreporting.cftc.gov/resource/6dca-aqww.json?$where=${wo}&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=60`);
  if (!r || !r.ok) return { hinweis: `CFTC antwortet nicht (${r?.status ?? "keine Antwort"})` };
  const zeilen = (await r.json()) as Row[];
  const je: Record<string, Row[]> = {};
  for (const z of zeilen) (je[String(z.market_and_exchange_names)] ||= []).push(z);
  const maerkte = Object.entries(je).slice(0, 6).map(([name, l]) => {
    const netto = (z: Row) => zahl(z.noncomm_positions_long_all) - zahl(z.noncomm_positions_short_all);
    const [a, b] = l;
    const vor4 = l[4];
    return { markt: name, stichtag: String(a.report_date_as_yyyy_mm_dd).slice(0, 10), netto_spekulanten: netto(a),
      anteil_offene_positionen: zahl(a.open_interest_all) ? Math.round((netto(a) / zahl(a.open_interest_all)) * 1000) / 10 : null,
      aenderung_woche: b ? netto(a) - netto(b) : null, aenderung_4_wochen: vor4 ? netto(a) - netto(vor4) : null };
  });
  return { begriff: q, maerkte, url: "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
    regel: "Stufe B. Netto-Positionen der Spekulanten (nicht kommerziell), Stand Dienstag, veröffentlicht am Freitag." };
}

// ------------------------------------------------------------------ Notenbanken
const NOTENBANKEN: [string, string][] = [
  ["Fed", "https://www.federalreserve.gov/feeds/press_all.xml"], ["EZB", "https://www.ecb.europa.eu/rss/press.html"],
  ["SNB", "https://www.snb.ch/public/rss/en/pressrel"], ["BoJ", "https://www.boj.or.jp/en/rss/whatsnew.xml"],
  ["BoE", "https://www.bankofengland.co.uk/rss/news"],
];
export function rssEintraege(xml: string): { titel: string; url: string; datum: string; text: string }[] {
  const feld = (s: string, f: string) => xmlText((new RegExp(`<${f}[^>]*>([\\s\\S]*?)<\\/${f}>`).exec(s)?.[1] || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")).trim();
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].map((m) => {
    const roh = feld(m[0], "pubDate") || feld(m[0], "dc:date") || feld(m[0], "published") || feld(m[0], "updated");
    const t = Date.parse(roh);
    const link = feld(m[0], "link") || (/<link[^>]*href="([^"]+)"/.exec(m[0])?.[1] ?? "");
    const text = (feld(m[0], "description") || feld(m[0], "summary")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return { titel: feld(m[0], "title").replace(/<[^>]+>/g, "").trim(), url: link, text,
      datum: Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : roh.slice(0, 10) };
  });
}
async function notenbanken(tage: number) {
  const grenze = new Date(Date.now() - Math.min(Math.max(tage, 1), 60) * 86400_000).toISOString().slice(0, 10);
  const aus: Record<string, unknown> = {}, hinweise: string[] = [];
  await Promise.all(NOTENBANKEN.map(async ([bank, u]) => {
    const r = await abrufen(u);
    if (!r || !r.ok) { hinweise.push(`${bank}: keine Antwort`); return; }
    aus[bank] = rssEintraege(await r.text()).filter((e) => e.datum >= grenze && !/enforcement/i.test(e.titel + e.url)).slice(0, 12);
  }));
  return { seit: grenze, mitteilungen: aus, hinweise, regel: "Stufe A. Zitiert wird die Mitteilung selbst (Adresse aus der Liste)." };
}

// ------------------------------------------------------------------ Termine (Finnhub: Quartalszahlen; ForexFactory: Konjunkturdaten)
// Finnhub gratis (Schlüssel finnhub_apikey): Quartalszahlen-Kalender der USA mit Umsatz- und Gewinnschätzung; der Konjunkturkalender
// ist bei Finnhub kostenpflichtig, darum kommt er von ForexFactory (ohne Schlüssel; fehlt er, steht ein Hinweis da).
export const MIN_UMSATZ_QUARTAL_USD = 1e9;   // grosse Firmen: geschätzter Quartalsumsatz ab 1 Mrd. USD (Finnhub liefert keinen Börsenwert)
export function finnhubTermine(j: Row): Row[] {
  return (((j?.earningsCalendar) || []) as Row[]).filter((z) => zahl(z.revenueEstimate) >= MIN_UMSATZ_QUARTAL_USD)
    .map((z) => ({ datum: z.date, symbol: z.symbol, zeit: ({ bmo: "vor Börsenbeginn", amc: "nach Börsenschluss", dmh: "während der Börse" } as Record<string, string>)[String(z.hour)] || null,
      umsatz_schaetzung_mrd_usd: Math.round(zahl(z.revenueEstimate) / 1e8) / 10, gewinn_je_aktie_schaetzung: z.epsEstimate ?? null }))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || zahl(b.umsatz_schaetzung_mrd_usd) - zahl(a.umsatz_schaetzung_mrd_usd));
}
async function termine(tage: number, finnhub: string) {
  const t = Math.min(Math.max(tage, 1), 21);
  const von = new Date().toISOString().slice(0, 10), bis = new Date(Date.now() + t * 86400_000).toISOString().slice(0, 10);
  const hinweise: string[] = [];
  let quartal: Row[] = [];
  if (!finnhub) hinweise.push("Finnhub-Schlüssel fehlt: keine Quartalszahlen-Termine");
  else {
    const r = await abrufen(`https://finnhub.io/api/v1/calendar/earnings?from=${von}&to=${bis}&token=${encodeURIComponent(finnhub)}`, { ...UA, Accept: "application/json" });
    if (r && r.ok) quartal = finnhubTermine(await r.json());
    else hinweise.push(`Finnhub antwortet nicht (${r?.status ?? "keine Antwort"})`);
  }
  // Konjunkturkalender: ForexFactory (Wochendatei, ohne Schlüssel). Nasdaq ist von Supabase aus nicht erreichbar (http2-Fehler,
  // geprüft 21.12.2026), die Datei für die nächste Woche gibt es nicht mehr: Termine reichen darum bis Sonntag dieser Woche.
  const konjunktur: Row[] = [];
  const WICHTIG = new Set(["High", "Medium"]);
  const LAND: Record<string, string> = { USD: "USA", EUR: "Eurozone", CHF: "Schweiz", JPY: "Japan", CNY: "China", GBP: "Grossbritannien" };
  const k = await abrufen("https://nfs.faireconomy.media/ff_calendar_thisweek.json", { ...UA, Accept: "application/json" });
  if (!k || !k.ok) hinweise.push(`Konjunkturkalender (ForexFactory) antwortet nicht (${k?.status ?? "keine Antwort"}); Konjunkturtermine über die Notenbanken und die Websuche`);
  else {
    for (const z of ((await k.json().catch(() => [])) || []) as Row[]) {
      const d = String(z.date || "");
      const tag = Number.isFinite(Date.parse(d)) ? new Date(Date.parse(d)).toISOString().slice(0, 10) : d.slice(0, 10);
      if (!LAND[String(z.country)] || !WICHTIG.has(String(z.impact)) || tag < von || tag > bis) continue;
      konjunktur.push({ datum: tag, zeit: Number.isFinite(Date.parse(d)) ? new Date(Date.parse(d)).toISOString().slice(11, 16) + " UTC" : null,
        land: LAND[String(z.country)], ereignis: z.title, wichtigkeit: z.impact === "High" ? "hoch" : "mittel",
        prognose: z.forecast || null, vorher: z.previous || null });
    }
    konjunktur.sort((x, y) => String(x.datum).localeCompare(String(y.datum)) || String(x.zeit).localeCompare(String(y.zeit)));
  }
  return { von, bis, quartalszahlen: quartal.slice(0, 80), konjunktur: konjunktur.slice(0, 80), hinweise,
    url: "https://finnhub.io/docs/api/earnings-calendar", url_konjunktur: "https://www.forexfactory.com/calendar",
    regel: "Stufe C. Quartalszahlen nur von grossen US-Firmen (geschätzter Quartalsumsatz ab 1 Mrd. USD); Konjunktur nur mittlere und hohe Wichtigkeit, nur diese Woche. Termine sind Fahrplan, nie Grund für einen Kandidaten." };
}

// ------------------------------------------------------------------ Verteilung
export async function quellen(url: URL, secKopf: () => Promise<Record<string, string> | null>, htmlText: (h: string) => string,
  geheim: (n: string) => Promise<string> = async () => "") {
  const p = (k: string) => String(url.searchParams.get(k) || "").trim();
  const art = p("art");
  const tage = Number(p("tage") || 0);
  if (art === "maerkte") return await maerkte(p("q"));
  if (art === "maerkte_top") return await maerkteTop();
  if (art === "news") return await news(p("q"), tage || 7);
  if (art === "schlagzeilen") return await schlagzeilen(tage || 2);
  if (art === "edgar") return await edgar(p("q"), p("formen"), tage || 365, await secKopf(), htmlText);
  if (art === "etf") return await etf(p("symbol"), p("sektor"));
  if (art === "aufmerksamkeit") {
    const kontakt = String((await secKopf())?.["User-Agent"] || "").replace("Trendwerk-Zeitung ", "");
    return await aufmerksamkeit(p("artikel").split("|").filter(Boolean), /^[a-z]{2}$/.test(p("sprache")) ? p("sprache") : "en", kontakt);
  }
  if (art === "cot") return await cot(p("q"));
  if (art === "notenbanken") return await notenbanken(tage || 14);
  if (art === "termine") return await termine(tage || 10, (await geheim("finnhub_apikey").catch(() => "")).trim());
  return { hinweis: "art: maerkte, maerkte_top, schlagzeilen, news, edgar, etf, aufmerksamkeit, cot, notenbanken oder termine" };
}
