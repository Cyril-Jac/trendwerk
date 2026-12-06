/* Trendwerk – eigenständige App (seit 06.12.2026).
   Läuft vor dem Hauptskript: Login (gleiches Konto wie das Cockpit), Laufdateien aus Supabase statt aus dem Artefakt,
   Datenbank der App (Tabelle tw_doks) hinter derselben Schnittstelle wie früher in Claude (claude.use("db"|"user")).
   Daten liegen geschützt in Supabase (Region Zürich, nur mit Login lesbar); diese Datei enthält keine Daten. */
(function () {
  "use strict";
  const CFG = {
    url: "https://nnfrnhyitpbrbpjnmgfp.supabase.co",
    key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5uZnJuaHlpdHBicmJwam5tZ2ZwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ1NDAxODMsImV4cCI6MjExMDExNjE4M30.z8W82Iud-IjFmLd-Eu-nQHA_sSNrvP7Ti0nDpeOWZe0",
    version: "1.0.0",
  };
  const TEST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("test");
  // Laufdateien, die die Oberfläche lädt (Namen wie im Artefakt)
  const DATEIEN = ["data.json", "steckbriefe.json", "scout.json", "bewegung.json", "tagesbrief.json", "idee.json", "wertung.json",
    "musterdepot.json", "trichter.json", "coach.json", "status.json", "zahlencheck.json", "warteschlange.json", "trichter_backtest.json", "vorlage.json"];
  const SCHREIBBAR = new Set(["ich", "auftraege", "fragen"]);
  const ablage = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
    weg(k) { try { localStorage.removeItem(k); } catch { /* egal */ } },
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let sb = null, sitzung = null, bereitAuf;
  const bereit = new Promise((r) => { bereitAuf = r; });
  const TW = window.TW = { CFG, TEST, bereit, ablage, esc, stand: { dateien: null, doks: null, geladen: null, offline: false },
    cfdStart: [], e: {} };   // e: persönliche Werte (Schwellen, Fristen), ebenfalls nur aus der Datenbank   // CFD-Ausstiegsplan: kommt aus der Datenbank (ich/einstellungen), nicht aus dem öffentlichen Code

  // ---------------------------------------------------------------- Login
  function loginZeigen(fehler = "", modus = "login") {
    let el = document.getElementById("tw-login");
    if (!el) { el = document.createElement("div"); el.id = "tw-login"; document.body.appendChild(el); }
    const email = ablage.get("tw-email") || "";
    el.innerHTML = `<div class="tw-box"><img src="icons/icon-192.png" alt="" class="tw-logo"><h1>Trendwerk</h1>
      ${modus === "login" ? `<p>Gleiches Konto wie im Cockpit. Auf dem iPhone füllt der Schlüsselbund alles aus.</p>
        <form id="tw-f" autocomplete="on"><input type="email" id="tw-email" name="email" autocomplete="username" placeholder="E-Mail" value="${esc(email)}">
        <input type="password" id="tw-pw" name="password" autocomplete="current-password" placeholder="Passwort">
        <button class="knopf" type="submit" id="tw-anmelden">Anmelden</button></form>
        <p class="tw-hin"><a href="#" id="tw-zu-code">Passwort nicht zur Hand? Code aufs Handy</a></p>`
      : `<p>Der Code kommt als Push aufs Handy (ntfy) und heisst dort «Cockpit-Code». Er gilt auch hier.</p>
        <div id="tw-s1"><button class="knopf" id="tw-code-los">Code aufs Handy schicken</button></div>
        <div id="tw-s2" hidden><input id="tw-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="······"><button class="knopf" id="tw-code-ok">Anmelden</button></div>
        <p class="tw-hin"><a href="#" id="tw-zu-pw">Mit Passwort anmelden</a></p>`}
      <p class="tw-fehler" id="tw-fehler">${esc(fehler)}</p><p class="tw-hin">Privat. Du bleibst danach angemeldet.</p></div>`;
    el.hidden = false;
    const f = (t) => { document.getElementById("tw-fehler").textContent = t; };
    const link = (id, m) => { const a = document.getElementById(id); if (a) a.onclick = (e) => { e.preventDefault(); loginZeigen("", m); }; };
    link("tw-zu-code", "code"); link("tw-zu-pw", "login");
    const fo = document.getElementById("tw-f");
    if (fo) fo.onsubmit = async (e) => {
      e.preventDefault(); f(""); const k = document.getElementById("tw-anmelden"); k.disabled = true;
      const mail = document.getElementById("tw-email").value.trim();
      if (!mail || !document.getElementById("tw-pw").value) { f("Bitte E-Mail und Passwort eintragen."); k.disabled = false; return; }
      const { data, error } = await sb.auth.signInWithPassword({ email: mail, password: document.getElementById("tw-pw").value });
      if (error) { f(/invalid/i.test(error.message) ? "E-Mail oder Passwort stimmt nicht." : error.message); k.disabled = false; return; }
      ablage.set("tw-email", mail); angemeldet(data.session);
    };
    const los = document.getElementById("tw-code-los");
    if (los) {
      los.onclick = async () => {
        los.disabled = true; f("");
        try {
          const r = await fetch(`${CFG.url}/functions/v1/cockpit/login-code`, { method: "POST", headers: { "Content-Type": "application/json", apikey: CFG.key } });
          const j = await r.json();
          if (!j.ok) throw new Error(j.fehler || "Fehler");
          ablage.set("tw-email", j.email);
          document.getElementById("tw-s1").hidden = true; document.getElementById("tw-s2").hidden = false;
          setTimeout(() => document.getElementById("tw-code").focus(), 100);
        } catch (e) { f(e.message); los.disabled = false; }
      };
      const pruefen = async () => {
        const code = document.getElementById("tw-code").value.replace(/\D/g, ""), mail = ablage.get("tw-email");
        if (code.length !== 6 || !mail) { f("Bitte 6 Ziffern."); return; }
        document.getElementById("tw-code-ok").disabled = true;
        let { data, error } = await sb.auth.verifyOtp({ email: mail, token: code, type: "email" });
        if (error) ({ data, error } = await sb.auth.verifyOtp({ email: mail, token: code, type: "magiclink" }));
        if (error) { f("Code stimmt nicht oder ist abgelaufen."); document.getElementById("tw-code-ok").disabled = false; return; }
        angemeldet(data.session);
      };
      document.getElementById("tw-code-ok").onclick = pruefen;
      document.getElementById("tw-code").addEventListener("input", (e) => { if (e.target.value.replace(/\D/g, "").length === 6) pruefen(); });
    }
  }
  function angemeldet(s) {
    sitzung = s;
    const el = document.getElementById("tw-login"); if (el) el.hidden = true;
    bereitAuf(true);
  }
  TW.abmelden = async () => {
    try { await sb.auth.signOut(); } catch { /* offline */ }
    ablage.weg("tw-dateien"); location.reload();
  };
  TW.email = () => (sitzung && sitzung.user && sitzung.user.email) || "";

  // ---------------------------------------------------------------- Laufdateien
  let dateienP = null;
  async function dateienLaden() {
    await bereit;
    const karte = {};
    if (TEST) {
      await Promise.all(DATEIEN.map(async (n) => { const r = await fetch("../testdaten/" + n); if (r.ok) karte[n] = await r.text(); }));
      const e = await fetch("../testdaten/einstellungen.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
      einstellungen(e);
      TW.stand.dateien = new Date().toISOString(); TW.stand.geladen = Date.now();
      return karte;
    }
    try {
      const zeit = new Promise((_, nein) => setTimeout(() => nein(new Error("Zeitüberschreitung")), 20000));
      const [{ data, error }, ein] = await Promise.race([Promise.all([
        sb.from("tw_dateien").select("name,roh,inhalt,aktualisiert").in("name", DATEIEN),
        sb.from("tw_doks").select("daten").eq("sammlung", "ich").eq("id", "einstellungen").maybeSingle(),
      ]), zeit]);
      if (error) throw error;
      einstellungen(ein && ein.data ? ein.data.daten : null);
      let neu = "";
      for (const r of data || []) {
        karte[r.name] = r.roh != null ? r.roh : JSON.stringify(r.inhalt);
        if (r.aktualisiert > neu) neu = r.aktualisiert;
      }
      if (!karte["data.json"]) throw new Error("data.json fehlt im Gedächtnis");
      TW.stand.dateien = neu; TW.stand.geladen = Date.now();
      ablage.set("tw-dateien", { neu, karte, cfd: TW.cfdStart.slice(), werte: { ...TW.e } }) || ablage.set("tw-dateien", { neu, karte: { "data.json": karte["data.json"] }, cfd: TW.cfdStart.slice(), werte: { ...TW.e } });
      return karte;
    } catch (e) {
      const alt = ablage.get("tw-dateien");
      if (alt && alt.karte) { einstellungen({ cfd_start: alt.cfd || [], werte: alt.werte || {} }); TW.stand.dateien = alt.neu; TW.stand.offline = true; TW.stand.geladen = Date.now(); return alt.karte; }
      throw e;
    }
  }
  function einstellungen(e) {
    for (const k of Object.keys(TW.e)) delete TW.e[k];
    for (const [k, v] of Object.entries((e && e.werte) || {})) TW.e[k] = v;
    TW.cfdStart.length = 0;
    for (const c of (e && Array.isArray(e.cfd_start) ? e.cfd_start : [])) if (c && c.sym) TW.cfdStart.push({ sym: String(c.sym), name: String(c.name || c.sym) });
  }
  const echtesFetch = window.fetch.bind(window);
  window.fetch = function (eingabe, init) {
    const u = typeof eingabe === "string" ? eingabe : (eingabe && eingabe.url) || "";
    const n = u.split("?")[0].split("#")[0].replace(/^\.\//, "");
    if (DATEIEN.includes(n)) {
      dateienP = dateienP || dateienLaden();
      return dateienP.then((k) => k[n] != null
        ? new Response(k[n], { status: 200, headers: { "Content-Type": "application/json" } })
        : new Response("null", { status: 404, headers: { "Content-Type": "application/json" } }));
    }
    return echtesFetch(eingabe, init);
  };

  // ---------------------------------------------------------------- Datenbank der App (vorher Artefakt-Datenbank)
  // Pfade wie früher: data/users/<uid>/<doc> → Sammlung «ich»; auftraege/<id>; fragen/<id>; verlauf/<datum>; schwarm/lauf.
  function ort(pfad) {
    const t = String(pfad || "").split("/").filter(Boolean);
    if (t[0] === "data" && t[1] === "users") t.splice(0, 3, "ich");
    return t;
  }
  const testDb = new Map();   // nur im Testmodus
  async function zeilen(sammlung) {
    if (TEST) return [...testDb.values()].filter((r) => r.sammlung === sammlung);
    const { data, error } = await sb.from("tw_doks").select("id,daten,erstellt,aktualisiert").eq("sammlung", sammlung).order("erstellt").limit(2000);
    if (error) throw error;
    return data || [];
  }
  async function zeile(sammlung, id) {
    if (TEST) return testDb.get(sammlung + "/" + id) || null;
    const { data, error } = await sb.from("tw_doks").select("id,daten,erstellt,aktualisiert").eq("sammlung", sammlung).eq("id", id).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function setzen(sammlung, id, daten) {
    if (!SCHREIBBAR.has(sammlung)) throw new Error("In «" + sammlung + "» schreiben nur die Läufe");
    const sauber = JSON.parse(JSON.stringify(daten ?? {}));
    if (TEST) { testDb.set(sammlung + "/" + id, { sammlung, id, daten: sauber, erstellt: new Date().toISOString(), aktualisiert: new Date().toISOString() }); return; }
    const { error } = await sb.from("tw_doks").upsert({ sammlung, id, daten: sauber }, { onConflict: "sammlung,id" });
    if (error) throw error;
  }
  const schnappschuss = (rs) => ({ docs: rs.map((r) => ({ id: r.id, exists: true, data: () => r.daten, meta: r })), size: rs.length, empty: !rs.length });
  const dok = (sammlung, id) => ({
    id,
    async get() { const r = await zeile(sammlung, id); return { id, exists: !!r, data: () => (r ? r.daten : undefined), meta: r }; },
    async set(v) { await setzen(sammlung, id, v); },
  });
  const DB = {
    collection(p) {
      const s = ort(p).join("/");
      return { async get() { return schnappschuss(await zeilen(s)); }, doc: (id) => dok(s, String(id)) };
    },
    doc(p) { const t = ort(p); const id = t.pop(); return dok(t.join("/"), id); },
  };
  TW.db = DB;
  TW.testDb = testDb;
  TW.neuesteAenderung = async () => {
    if (TEST) return { dateien: TW.stand.dateien, doks: null };
    const [a, b] = await Promise.all([
      sb.from("tw_dateien").select("aktualisiert").order("aktualisiert", { ascending: false }).limit(1),
      sb.from("tw_doks").select("aktualisiert").order("aktualisiert", { ascending: false }).limit(1),
    ]);
    return { dateien: a.data && a.data[0] ? a.data[0].aktualisiert : null, doks: b.data && b.data[0] ? b.data[0].aktualisiert : null };
  };
  // Schnittstelle wie in Claude: «sample» (Claude live fragen) gibt es ausserhalb von Claude nicht; Fragen gehen an den nächsten Lauf.
  window.claude = {
    async use(name) {
      await bereit;
      if (name === "db") return DB;
      if (name === "user") return { id: async () => (TEST ? "test" : (sitzung && sitzung.user && sitzung.user.id) || null), email: async () => TW.email() };
      return null;
    },
  };

  // ---------------------------------------------------------------- Start
  async function init() {
    if ("serviceWorker" in navigator && !TEST) navigator.serviceWorker.register("sw.js").catch(() => {});
    if (TEST) { angemeldet({ user: { id: "test", email: "test@localhost" } }); return; }
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "trendwerk-auth", detectSessionInUrl: false } });
    TW.sb = sb;
    sb.auth.onAuthStateChange((ev, s) => {
      if (ev === "SIGNED_OUT") { sitzung = null; loginZeigen("Abgemeldet. Bitte neu anmelden."); }
      else if (s) sitzung = s;
    });
    const { data } = await sb.auth.getSession();
    if (data.session) angemeldet(data.session);
    else if (!navigator.onLine && ablage.get("tw-dateien")) angemeldet(null);   // offline mit letztem Stand
    else loginZeigen();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
