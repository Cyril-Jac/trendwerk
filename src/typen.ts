// Datentypen von Trendwerk 3 – entsprechen den Tabellen zt_* in Supabase und den Ständen aus werk.lauf.

export type Haltungsart = "bleibt" | "aendert" | "raus" | "bedingung_erfuellt" | "bedingung_faellt";
export interface Abschnitt { titel?: string; text: string }
export interface Haltung { call: string; haltung: Haltungsart; begruendung: string; aenderung?: Record<string, unknown> | null }
export interface Kandidat { symbol: string; name: string; kaufen: boolean; begruendung: string; urteil_vorher?: string | null; gekippt_weil?: string | null }

export interface Ausgabe {
  id: string; art: "ausgabe" | "eilmeldung" | "these" | "quartal"; nummer: number; titel: string; dachzeile?: string | null;
  lead?: string | null; inhalt: { abschnitte: Abschnitt[] }; diesmal_nichts: boolean; bester_kandidat?: Kandidat | null;
  haltungen: Haltung[]; gegenlesung: { einwand: string; antwort: string; geaendert?: boolean }[];
  faktenpruefung: { geprueft?: number; gestrichen?: { satz: string; grund?: string }[] };
  kennzahlen: Record<string, unknown>; statut_version: string; modelle: Record<string, string>;
  tokens: Record<string, number>; probe: boolean; veroeffentlicht_at: string;
  /** gesetzt, wenn eine neuere Ausgabe diese ersetzt (zt_korrekturen) */
  ersetzt_durch?: string;
}

export interface Fakt {
  id: string; ausgabe_id: string; aussage: string; typ: string; wert?: unknown; quelle_url: string; quelle_titel?: string | null;
  quelle_datum?: string | null; stufe: "A" | "B" | "C" | "D"; original?: string | null; uebersetzung?: string | null; symbole: string[];
}

export interface Ausfuehrung { typ: "markt" | "limit" | "kurs_bedingung" | "ereignis_bedingung"; limit?: number; richtung?: "ueber" | "unter"; kurs?: number; ereignis?: string; gueltig_bis?: string }
export interface Fahrplanpunkt { ereignis: string; erwartet_bis: string; pruefung?: string }

export interface Call {
  id: string; ausgabe_id: string; art: "kauf" | "warnung"; symbol: string; name: string; waehrung?: string | null;
  ausfuehrung: Ausfuehrung; these: string; fahrplan: Fahrplanpunkt[]; outperformance_ab?: string | null; horizont_bis: string;
  ausstieg: { plan: string; kursziel?: number | null; stopp?: number | null; signale?: string[] };
  scheitern: string; einsatz: "klein" | "normal" | "gross"; ueberzeugung: "niedrig" | "mittel" | "hoch";
  faktenlage: "belegt" | "teilweise" | "spekulation"; benchmark_welt: string; benchmark_thema: string; fakten: string[];
  probe: boolean; erstellt_at: string;
}

export interface Ereignis {
  id: number; call_id: string; art: string; ausgabe_id?: string | null; datum?: string | null; kurs?: number | null;
  daten: Record<string, unknown>; quelle: string; erfasst_at: string;
}

export type Zustand = "wartet" | "order_offen" | "nicht_ausgefuehrt" | "zurueckgezogen" | "verfallen" | "laufend" | "faellig" | "geschlossen";
export interface Ergebnis {
  art: "realisiert" | "laufend"; von: string; bis: string; tage: number; brutto_chf: number | null; netto_chf: number | null;
  welt_netto_chf: number | null; thema_netto_chf: number | null; relativ_welt?: number | null; relativ_thema?: number | null;
}
export interface Horizont { h: string; bis: string; offen: boolean; instrument?: number; welt?: number; thema?: number; relativ_welt?: number; relativ_thema?: number }
export interface FahrplanStand { punkt: number; ereignis: string; erwartet_bis: string; urteil: string; begruendung?: string | null; ausgabe?: string | null }
export interface PrognoseStand {
  zustand: Zustand; einstieg?: { datum: string; kurs: number; art: string } | null;
  ausstieg?: { datum: string; kurs: number; grund: string; zur_eroeffnung: boolean } | null;
  letzter?: { datum: string; kurs: number } | null; hypothese?: { datum: string; kurs: number } | null; waehrung?: string | null;
  messbetrag_chf: number; ergebnis?: Ergebnis | null; horizonte: Horizont[]; verpasst?: { von: string; bis: string; instrument: number; welt: number | null; relativ_welt: number | null } | null;
  vierfeld?: { kurs: string; begruendung: string | null; feld: string | null; fahrplan_quote: number | null } | null;
  fahrplan: FahrplanStand[]; stopp?: number | null; ziel?: number | null; horizont_bis?: string | null; ausstieg_beschlossen?: boolean;
  hinweise: string[];
}

export interface Block { n: number; trefferquote: number | null; mittel_relativ_welt: number | null; median_relativ_welt?: number | null; mittel_relativ_thema?: number | null; einsatzgewichtet_relativ_welt?: number | null }
export interface Zeugnis {
  stand: string; n_calls: number; zustaende: Record<string, number>; ausgefuehrt: number; geschlossen: Block; laufend: Block; alle: Block;
  horizonte: Record<string, Block>; nach_ueberzeugung: Record<string, Block>; nach_faktenlage: Record<string, Block>; nach_art: Record<string, Block>;
  vierfeld: Record<string, number>; nicht_ausgefuehrt: { n: number; mittel_verpasst_relativ_welt: number | null };
  qualitaet: { ausgaben: number; aussagen_geprueft: number; aussagen_gestrichen: number; halluzinationsrate: number | null; haltungen_noetig: number; haltungen_fehlend: number; laehmungsrate: number | null; kandidat_klar_quote: number | null; diesmal_nichts_quote: number | null };
  zwischenstand: boolean; seit: string | null; tage: number; schwelle: { geschlossen: number; tage: number }; text: string;
}
export interface ZeugnisAutor { offiziell: Zeugnis; probe: Zeugnis; methode: string; text: string }

export interface Position {
  saxo: string; yahoo?: string | null; name: string; art: string; topf: string; waehrung: string; menge: number; kurs: number; wert_chf: number;
  engagement_chf: number; hebel: number; gewicht: number | null; einstand_chf: number; gv_chf: number; gv_pct: number | null;
  thema: string; region: string; benchmark?: string | null; seit?: string; welt_seit_kauf?: number | null; thema_seit_kauf?: number | null;
  zerlegung?: Zerlegung;
  /** Bilanz aus den Saxo-Buchungen (werk/depot.py bilanz_position); fehlt in älteren Ständen */
  bilanz?: Bilanz | null;
}
/** Gewinn oder Verlust seit dem ersten Kauf, wie er auf dem Konto ankommt: heutiger Wert (CFD: offener Gewinn) plus alle
 *  Saxo-Buchungen des Titels. kurs_chf und waehrung_chf nur, wenn die Zerlegung vollständig ist (sonst null). */
export interface Bilanz {
  von: string; offen_chf: number; kurs_und_waehrung_chf: number; kurs_chf: number | null; waehrung_chf: number | null;
  gebuehren_chf: number; dividenden_chf: number; finanzierung_chf: number; uebrige_chf: number; total_chf: number;
  eingesetzt_chf: number | null; pct: number | null; finanzierung_30t_chf: number | null; fruehere_verkaeufe: boolean;
  typen: Record<string, number>;
}
/** Verkaufter Titel in der Rückschau (alle Buchungen von Kauf bis Verkauf). */
export interface Abgeschlossen {
  symbol: string; name: string; cfd: boolean; asset: string; von: string; bis: string; total_chf: number; kurs_chf: number;
  gebuehren_chf: number; dividenden_chf: number; finanzierung_chf: number; uebrige_chf: number; eingesetzt_chf: number | null; pct: number | null;
}
/** Bilanz seit Kontoeröffnung (werk/depot.py rueckschau): Kontowert minus Einzahlungen, aufgeteilt. */
export interface Rueckschau {
  vollstaendig: boolean; seit?: string | null; einzahlungen_chf?: number; wert_chf?: number; gewinn_chf?: number; pct_auf_einzahlungen?: number | null;
  offen_chf?: number; abgeschlossen_chf?: number; zinsen_chf?: number; kontogebuehren_chf?: number; rest_chf?: number;
  gebuehren_chf?: number; dividenden_chf?: number; finanzierung_chf?: number; abgeschlossen?: Abgeschlossen[]; positionen_ohne_buchungen?: number;
}
/** G/V seit Kauf in Franken, zerlegt vom Werk (werk/depot.py zerlegung): Kurs + Währung − Kosten = Total = Wert − bezahlte Franken. */
export interface Zerlegung {
  art: "kasse" | "cfd"; kurs_chf: number; waehrung_chf: number | null; kosten_chf: number | null; finanzierung_chf: number | null;
  total_chf: number; investiert_chf: number | null; pct: number | null; vollstaendig: boolean; kauf_von?: string | null; kauf_bis?: string | null;
  fx_kauf?: number; fx_jetzt?: number; saxo_gv_chf?: number;
  /** Durchschnittlicher Kaufkurs der offenen Lose in der Währung des Titels (aus den Saxo-Trades), sonst null */
  einstandskurs?: number | null;
}
export interface Teil { name: string; chf: number; gewicht: number | null }
export interface DepotAnalyse {
  stand: string | null; berechnet: string; depotwert_chf: number; cash_chf: number; cash_quote: number | null; engagement_chf: number;
  hebel: number | null; positionen: Position[]; anzahl: number; top5_gewicht: number;
  nach: { thema: Teil[]; region: Teil[]; waehrung: Teil[]; art: Teil[]; topf: Teil[] };
  verlauf: { depot: { datum: string; index: number; wert: number }[]; welt: { datum: string; wert: number }[]; kern: { datum: string; wert: number }[];
    rendite: { depot: number | null; welt: number | null; kern: number | null }; differenz_chf: { welt: number | null; kern: number | null }; seit: string | null; bis: string | null };
  /** Kontowert wie in der Saxo-App (mit Abgrenzungen); fehlt in älteren Ständen */
  kontowert_chf?: number;
  rueckschau?: Rueckschau;
}
export interface Gruppe { n: number; mittel_relativ_welt: number | null; trefferquote: number | null }
export interface Vergleich {
  seit: string | null; stand: string; eigene_ideen: Gruppe; gefolgt: Gruppe & { autor_dieselben_calls: Gruppe }; ignoriert: Gruppe; autor_alle: Gruppe;
  lose: { trade_id: string; symbol: string; name: string; datum: string; art: string; call_id: string | null; rendite: number; welt: number | null; relativ_welt: number | null; abgeschlossen?: boolean }[];
  ignorierte_calls: { call_id: string; symbol: string; name: string; relativ_welt: number | null }[]; text: string;
}
export interface Kostenmodell { version: string; kommission: number; min: Record<string, number>; min_sonst_chf: number; stempel_inland: number; stempel_ausland: number; fx: number; kurse_fx: Record<string, number>; messbetrag: Record<string, number>; stand: string }
export interface Markt { stand: string; werte: { symbol: string; name: string; datum: string; schluss: number; d1: number; w1: number | null; m1: number | null; ytd: number | null; waehrung?: string }[] }

export interface Frage { id: string; bezug_art: "ausgabe" | "call" | "allgemein"; bezug_id: string | null; frage: string; status: "offen" | "beantwortet" | "fehler"; antwort?: string | null; quellen: { titel?: string; url: string; datum?: string }[]; gestellt_at: string; beantwortet_at?: string | null }
export interface Anfrage {
  id: string; symbol: string; name?: string | null; status: "offen" | "fertig" | "fehler"; gestellt_at: string; beantwortet_at?: string | null;
  ergebnis?: { urteil?: string; kurz?: string; these?: string; bewertung?: string; risiken?: string; termine?: { datum: string; ereignis: string }[]; luecken?: string[]; quellen?: { titel?: string; url: string; datum?: string; stufe?: string }[]; fehler?: string } | null;
  prognose?: { art: "kauf" | "warnung" | "neutral"; horizont_bis: string; benchmark_thema?: string; einsatz?: string; ueberzeugung?: string; faktenlage?: string } | null;
}
export interface Lauf { id: number; art: string; status: string; start_at: string; ende_at?: string | null; modelle: Record<string, string>; tokens: Record<string, number>; kennzahlen: Record<string, unknown>; text?: string | null }
export interface Statut { version: string; text: string; sha: string; status: string; begruendung?: string | null; vorgeschlagen_at: string; entschieden_at?: string | null }
export interface Instrument { symbol: string; name?: string | null; waehrung?: string | null; thema?: string | null; region?: string | null; benchmark?: string | null; saxo?: string | null; handelbar?: boolean | null; umsatz_chf?: number | null }
export interface Kurszeile { symbol: string; datum: string; eroeffnung: number | null; hoch: number | null; tief: number | null; schluss: number; dividende: number; waehrung?: string | null }

export interface CallVoll extends Call { veroeffentlicht_at: string; stand: PrognoseStand | null; ereignisse: Ereignis[] }

export interface Daten {
  ausgaben: Ausgabe[]; calls: CallVoll[]; stand: Record<string, unknown>; fragen: Frage[]; anfragen: Anfrage[]; anfrage_stand: Record<string, PrognoseStand>;
  /** durch eine neue ersetzte Ausgaben: in keiner Liste, aber über alte Verweise lesbar */
  ersetzte?: Ausgabe[];
  /** Verzichte (bester Kandidat ohne Kauf), id «V-<Ausgabe>»; fehlt in älteren gespeicherten Ständen */
  verzicht_stand?: Record<string, PrognoseStand>;
  laeufe: Lauf[]; statut: Statut[]; einstellungen: Record<string, unknown>; instrumente: Instrument[]; geladen: string;
  /** Insider-Geschäfte (SEC Form 4) je US-Titel, neuester Stand; fehlt in älteren gespeicherten Ständen */
  insider?: Record<string, Insider>;
}
export interface Insider { datum: string; url: string; kaeufe: number; verkaeufe: number; kaeufer: number; verkaeufer: number; kauf_usd: number; verkauf_usd: number; netto_usd: number; seit: string }
