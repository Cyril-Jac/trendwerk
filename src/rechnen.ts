// Ordermaske: Stückzahl, Saxo-Kosten und neue Gewichte – dieselben Formeln wie werk/kosten.py (Modell aus zt_stand «kostenmodell»).
import type { DepotAnalyse, Kostenmodell } from "./typen.js";

export const STANDARD_MODELL: Kostenmodell = {
  version: "saxo-ch-2026-12", kommission: 0.0008, min: { CHF: 3, EUR: 3, USD: 1 }, min_sonst_chf: 5, stempel_inland: 0.00075,
  stempel_ausland: 0.0015, fx: 0.0025, kurse_fx: {}, messbetrag: { klein: 2500, normal: 5000, gross: 10000 }, stand: "",
};

export function fxKurs(m: Kostenmodell, waehrung?: string | null): number | null {
  const w = (waehrung || "CHF").toUpperCase();
  if (w === "CHF") return 1;
  const k = m.kurse_fx?.[`${w}CHF=X`];
  return typeof k === "number" && k > 0 ? k : null;
}

export interface Kosten { kommission: number; stempel: number; wechsel: number; total: number; mindestgebuehr: boolean }
export function kosten(betragChf: number, waehrung: string | null | undefined, m: Kostenmodell): Kosten {
  const w = (waehrung || "CHF").toUpperCase();
  const fx = fxKurs(m, w) ?? 1;
  const inland = w === "CHF";
  const min = w in m.min ? m.min[w] * (inland ? 1 : fx) : m.min_sonst_chf;
  const komm = Math.max(betragChf * m.kommission, min);
  const stempel = betragChf * (inland ? m.stempel_inland : m.stempel_ausland);
  const wechsel = inland ? 0 : betragChf * m.fx;
  return { kommission: komm, stempel, wechsel, total: komm + stempel + wechsel, mindestgebuehr: betragChf * m.kommission < min };
}

export interface Ticket {
  richtung: "kauf" | "verkauf"; stueck: number; kurswert: number; kurswertChf: number; kosten: Kosten; totalChf: number;
  cashVorher: number; cashNachher: number; gewichtVorher: number; gewichtNachher: number;
  themaVorher: number | null; themaNachher: number | null; hinweise: string[];
}

export interface TicketEingabe {
  richtung: "kauf" | "verkauf"; modus: "betrag" | "stueck"; wert: number; kurs: number; waehrung: string;
  hebel?: number; saxo?: string | null; thema?: string | null;
}

/** Rechnet eine Order gegen die Depot-Sicht. Ohne Depot-Sicht (null) nur Stück und Kosten. */
export function ticket(e: TicketEingabe, m: Kostenmodell, d: DepotAnalyse | null): Ticket | null {
  const fx = fxKurs(m, e.waehrung);
  if (!fx || !(e.kurs > 0) || !(e.wert > 0)) return null;
  const preisChf = e.kurs * fx;
  const stueck = e.modus === "stueck" ? Math.floor(e.wert) : Math.floor(e.wert / preisChf);
  const hinweise: string[] = [];
  if (stueck < 1) return { ...leer(e.richtung), hinweise: ["Für diesen Betrag reicht es nicht für ein Stück."] };
  const kurswert = stueck * e.kurs, kurswertChf = kurswert * fx;
  const k = kosten(kurswertChf, e.waehrung, m);
  const totalChf = e.richtung === "kauf" ? kurswertChf + k.total : kurswertChf - k.total;
  if (k.mindestgebuehr && k.kommission / kurswertChf > 0.005) hinweise.push(`Die Mindestgebühr macht ${(100 * k.kommission / kurswertChf).toFixed(1)} % des Betrags aus.`);

  const wert = d?.depotwert_chf ?? 0;
  const cash = d?.cash_chf ?? 0;
  const s = e.saxo || "";
  const pos = d?.positionen.find((p) => p.saxo === s || (!!p.yahoo && p.yahoo === s) || p.saxo.split(":")[0] === s.split(".")[0]);
  const hebel = e.hebel ?? pos?.hebel ?? 1;
  const engVorher = pos?.engagement_chf ?? 0;
  const delta = (e.richtung === "kauf" ? 1 : -1) * kurswertChf * hebel;
  const wertNachher = wert - k.total;
  const cashNachher = e.richtung === "kauf" ? cash - totalChf : cash + totalChf;
  if (e.richtung === "kauf" && d && cashNachher < 0) hinweise.push(`Das Cash reicht nicht: es fehlen ${Math.round(-cashNachher).toLocaleString("de-CH")} CHF.`);
  if (e.richtung === "verkauf" && pos && stueck > pos.menge) hinweise.push(`Im Depot liegen nur ${pos.menge} Stück.`);
  const thema = e.thema ?? pos?.thema ?? null;
  const themaEng = thema && d ? d.nach.thema.find((t) => t.name === thema)?.chf ?? 0 : null;
  return {
    richtung: e.richtung, stueck, kurswert, kurswertChf, kosten: k, totalChf, cashVorher: cash, cashNachher,
    gewichtVorher: wert ? engVorher / wert : 0, gewichtNachher: wertNachher ? Math.max(0, engVorher + delta) / wertNachher : 0,
    themaVorher: themaEng != null && wert ? themaEng / wert : null,
    themaNachher: themaEng != null && wertNachher ? Math.max(0, themaEng + delta) / wertNachher : null, hinweise,
  };
}

function leer(richtung: "kauf" | "verkauf"): Ticket {
  const k = { kommission: 0, stempel: 0, wechsel: 0, total: 0, mindestgebuehr: false };
  return { richtung, stueck: 0, kurswert: 0, kurswertChf: 0, kosten: k, totalChf: 0, cashVorher: 0, cashNachher: 0, gewichtVorher: 0,
    gewichtNachher: 0, themaVorher: null, themaNachher: null, hinweise: [] };
}

/** Index-Reihe (Start = 0 %) aus Schlusskursen in CHF ab einem Startdatum. */
export function indexReihe(punkte: { d: string; c: number; fx: number }[], ab: string): { d: string; v: number }[] {
  const p = punkte.filter((x) => x.d >= ab && x.c > 0 && x.fx > 0);
  if (!p.length) return [];
  const s = p[0].c * p[0].fx;
  return p.map((x) => ({ d: x.d, v: (x.c * x.fx) / s - 1 }));
}
