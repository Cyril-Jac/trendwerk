import { kurzName } from "./format.js";
import { kapitelVon } from "./kapitel.js";
const AUCH = {
    Alphabet: ["Google", "YouTube", "Waymo"], NVIDIA: ["Nvidia"], "Novo Nordisk": ["Novo"], "AST SpaceMobile": ["AST"],
    "Neo Performance Materials": ["Neo Performance"], Meta: ["Facebook", "Instagram"], "Siemens Energy": ["Siemens Gamesa"],
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function trifft(p, text) {
    const k = kurzName(p.name);
    if (/ETF|ETC|Fonds|Fund/i.test(p.name) || p.art === "ETF")
        return false;
    const namen = [k, ...(AUCH[k] || [])].filter((x) => x.length >= 3);
    if (namen.some((n) => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(n)}(?![\\p{L}\\p{N}])`, "iu").test(text)))
        return true;
    const kuerzel = (p.yahoo || p.saxo || "").split(/[.:]/)[0];
    return /^[A-Z]{3,5}$/.test(kuerzel) && new RegExp(`(^|[^\\p{L}\\p{N}])${kuerzel}(?![\\p{L}\\p{N}])`, "u").test(text);
}
export function erwaehnungen(a, ps, neueCalls = 0) {
    const k = kapitelVon(a, neueCalls);
    const kopf = [a.titel, a.lead || ""].join(" ");
    const aus = [];
    for (const p of ps.slice().sort((x, y) => y.wert_chf - x.wert_chf)) {
        const i = k.findIndex((x) => trifft(p, `${x.titel} ${x.text}`));
        if (i >= 0)
            aus.push({ p, kapitel: i + 1, titel: k[i].titel });
        else if (trifft(p, kopf))
            aus.push({ p, kapitel: 1, titel: k[0]?.titel || "" });
    }
    return aus;
}
