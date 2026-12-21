// Läuft in der Prüfung (deno test): Suche über die Schlagzeilen und Lesen der Feeds (RSS, RDF, Atom).
import { passt, rssEintraege } from "./quellen.ts";

const ja = (b: boolean, m: string) => { if (!b) throw new Error(m); };

Deno.test("Suche: Wortgruppen, OR, Klammern, GDELT-Zusätze", () => {
  ja(passt("Fed signals interest rate pause", '"interest rate" OR inflation'), "Wortgruppe");
  ja(passt("Inflation cools in Japan", '("central bank" OR "interest rate" OR inflation) sourcelang:english'), "OR mit Klammern");
  ja(!passt("Fed signals pause", '"interest rate" OR inflation'), "kein Treffer");
  ja(!passt("Chipmakers rally", "chip prices"), "alle Wörter einer Alternative");
  ja(passt("S&P 500 hits record", '"s&p 500"'), "Sonderzeichen");
  ja(!passt("Tariffication", "tariff sanctions"), "nicht jedes Wort");
});

Deno.test("Feeds: RSS mit CDATA, RDF ohne Datum, Atom", () => {
  const rss = `<rss><channel><item><title><![CDATA[Bond <b>yields</b> rise]]></title><link>https://www.cnbc.com/a</link>
    <description><![CDATA[<p>Higher yields &amp; more</p>]]></description><pubDate>Mon, 21 Dec 2026 10:29:41 GMT</pubDate></item></channel></rss>`;
  const [a] = rssEintraege(rss);
  ja(a.titel === "Bond yields rise" && a.url === "https://www.cnbc.com/a" && a.datum === "2026-12-21" && a.text === "Higher yields & more", "RSS");
  const [b] = rssEintraege(`<rdf:RDF><item rdf:about="x"><title>Asia</title><link>https://asia.nikkei.com/x</link></item></rdf:RDF>`);
  ja(b.titel === "Asia" && b.datum === "", "RDF ohne Datum");
  const [c] = rssEintraege(`<feed><entry><title>Atom</title><link href="https://ex.org/c"/><updated>2026-12-20T08:00:00Z</updated><summary>S</summary></entry></feed>`);
  ja(c.url === "https://ex.org/c" && c.datum === "2026-12-20" && c.text === "S", "Atom");
});
