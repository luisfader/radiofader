/* Radio Fader — «Anuncios»: el recuadro que rota debajo de «A continuación».
 * Lo carga player.js. Va pasando, cada ANUNCIO_MS, entre:
 *   1) lo que viene en la radio: programas especiales (station.json «specials»), podcasts,
 *      programas hablados y todo lo destacado (highlight) — sale solo de la programación;
 *   2) el ranking «Lo más escuchado» de LuisFaderMusica (el mismo Supabase que usa ese sitio);
 *   3) anuncios escritos a mano en station.json «announcements»:
 *      [{ "title": "…", "text": "…", "from": "2026-12-09", "until": "2026-12-15", "days": [3] }]
 *      (from/until y days son opcionales; days = días de la semana de la radio, 0 = domingo).
 *      "untilTime": "21:31" — el último día (until) el anuncio sale solo hasta esa hora de la radio.
 *      Con "onAir": ["id-del-spot", …] el anuncio sale solo mientras suena ese spot (la publicidad
 *      de una novela, por ejemplo), y mientras suena queda fijo: el recuadro no rota.
 *      "board": "id" — el anuncio va a la cartelera de ese tema (Luis, 23-dic: varias carteleras por tema),
 *      definida en station.json «announcementBoards»: [{ "id": "mistero", "title": "Notte di Mistero" }].
 *      Sin «board» va a la principal.
 */
(function () {
  const RF = window.RadioFader;
  if (!RF) return;
  const { S, now, lib, clock, hms, partsOf, hidden, SURPRISE, esc } = RF;
  const DAY = 86400, ANUNCIO_MS = 10000, MAX_EVENTOS = 3;
  const MAX_DOTS = 5; // con más anuncios los puntitos no entran en el celular: va un contador «3 / 12»
  const lang = S.lang === "es" || S.lang === "it" || S.lang === "en" ? S.lang : "ru";

  // Mismo proyecto de Supabase que luisfadermusica/app.js (clave pública, solo lee el ranking ya contado)
  const RANKING = { url: "https://nvhzkbbjskibqotiwqee.supabase.co", key: "sb_publishable_kn8ScAq4TfpjyNsYh0gUdA_Wgp5LsOo" };
  const SITE = "https://luisfader.github.io/luisfadermusica/";
  // Luis (9-dic): por ahora sin link a LuisFaderMusica debajo del ranking. Para volver a mostrarlo: true.
  const LINK_SITE = false;

  const TX = {
    es: {
      head: "Anuncios", soon: "Próximamente", onAir: "Ahora en el aire", today: "Hoy", tomorrow: "Mañana",
      inT: d => "en " + d, top: "Lo más escuchado en LuisFaderMusica", week: "esta semana", ever: "de siempre",
      plays: n => n + (n === 1 ? " escucha" : " escuchas"), site: "Escuchalas en LuisFaderMusica →",
      prev: "Anuncio anterior", nextA: "Anuncio siguiente", pick: n => "Ver el anuncio " + n,
      h: "h", m: "min", special: "Programa especial", pod: "Podcast", talk: "Programa", hl: "Destacado",
    },
    it: {
      head: "Annunci", soon: "Prossimamente", onAir: "Ora in onda", today: "Oggi", tomorrow: "Domani",
      inT: d => "tra " + d, top: "I più ascoltati su LuisFaderMusica", week: "questa settimana", ever: "di sempre",
      plays: n => n + (n === 1 ? " ascolto" : " ascolti"), site: "Ascoltali su LuisFaderMusica →",
      prev: "Annuncio precedente", nextA: "Annuncio successivo", pick: n => "Vedi l'annuncio " + n,
      h: "h", m: "min", special: "Programma speciale", pod: "Podcast", talk: "Programma", hl: "In evidenza",
    },
    en: {
      head: "Announcements", soon: "Coming up", onAir: "On air now", today: "Today", tomorrow: "Tomorrow",
      inT: d => "in " + d, top: "Most played on LuisFaderMusica", week: "this week", ever: "all time",
      plays: n => n + (n === 1 ? " play" : " plays"), site: "Listen on LuisFaderMusica →",
      prev: "Previous announcement", nextA: "Next announcement", pick: n => "Show announcement " + n,
      h: "h", m: "min", special: "Special", pod: "Podcast", talk: "Show", hl: "Don't miss",
    },
    ru: {
      head: "Анонсы", soon: "Скоро в эфире", onAir: "Сейчас в эфире", today: "Сегодня", tomorrow: "Завтра",
      inT: d => "через " + d, top: "Чаще всего слушают на LuisFaderMusica", week: "за неделю", ever: "за всё время",
      plays: n => n + " " + ruPl(n, "прослушивание", "прослушивания", "прослушиваний"), site: "Слушать на LuisFaderMusica →",
      prev: "Предыдущий анонс", nextA: "Следующий анонс", pick: n => "Показать анонс " + n,
      h: "ч", m: "мин", special: "Специальный выпуск", pod: "Подкаст", talk: "Передача", hl: "Не пропустите",
    },
  }[lang];
  function ruPl(n, a, b, c) { const d = n % 10, e = n % 100; return d === 1 && e !== 11 ? a : d >= 2 && d <= 4 && (e < 12 || e > 14) ? b : c; }
  const dur = s => { const h = Math.floor(s / 3600), m = Math.max(1, Math.round((s % 3600) / 60)); return h ? h + " " + TX.h + (m && m < 60 ? " " + m + " " + TX.m : "") : m + " " + TX.m; };
  const cut = (s, n) => (s = String(s || "")).length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s;

  // ── 1) Lo que viene, sacado de la programación ─────────────────────────────
  const specials = new Set((S.specials || []).map(x => x.name));
  // a hora fija = importante (podcasts.fixed y music.fixed: estrenos, clases, capítulos…)
  //   (una canción que suena todos los días a la misma hora no es un anuncio: solo hablados, podcasts y lo de días sueltos)
  const fixedIds = new Set([...((S.podcasts || {}).fixed || []), ...((S.music || {}).fixed || [])]
    .filter(f => { const y = lib(f.id); return y && (!y.voice || y.voice === "talk" || !f.days || f.days.length < 7); }).map(f => f.id));
  function eventos() {
    const G = RF.G, n = now(), out = [], seen = new Set();
    for (let k = 0; k < 7 && out.length < 12; k++) {
      // el día real con fecha (datedDays: cambios de un solo día), como lo que suena en el reproductor
      const wd = (n.wd + k) % 7, date = new Date(Date.parse(n.date) + k * DAY * 1000).toISOString().slice(0, 10);
      const day = RF.dayOf ? RF.dayOf(wd, date) : G.days.find(d => d.weekday === wd);
      if (!day) continue;
      const parts = partsOf(wd, date), specialParts = parts.filter(p => specials.has(p.name));
      const inSpecial = t => specialParts.some(p => t >= hms(p.from) && t < hms(p.to));
      const ev = [];
      for (const p of specialParts) {
        const a = hms(p.from), b = hms(p.to);
        if (k === 0 && b <= n.s) continue;
        ev.push({ t: a, end: b, big: true, kind: TX.special, title: p.name, desc: p.desc, key: "p:" + p.name });
      }
      const items = day.items;
      items.forEach(([t, id, , hl], i) => {
        const y = lib(id);
        if (!y || y.voice === "spot") return;
        const pod = !y.voice, talk = y.voice === "talk";
        const big = !!hl || fixedIds.has(id);
        if (!(big || pod || talk) || inSpecial(t)) return;
        const end = items[i + 1] ? items[i + 1][0] : t + y.duration;
        if (k === 0 && end <= n.s) return;
        const secret = hidden(y, t, n.s) || (k > 0 && /★/.test((y.from || "") + (y.artist || "")));
        ev.push(secret
          ? { t, end, big, kind: TX.hl, title: SURPRISE(), desc: "", key: "s:" + id, surprise: true }
          : { t, end, big, kind: pod ? TX.pod : talk ? TX.talk : TX.hl, title: pod && !/«/.test(y.title) ? "«" + y.title + "»" : y.title, desc: pod || talk ? y.desc || y.issue || "" : [y.artist, y.from].filter(Boolean).join(" · "), key: "i:" + id });
      });
      ev.sort((x, y) => x.t - y.t);
      for (const e of ev) { if (seen.has(e.key)) continue; seen.add(e.key); out.push({ ...e, k, wd, in: k * DAY + e.t - n.s }); }
    }
    // primero lo importante (especiales, a hora fija, destacados); después, el próximo podcast de la rotación
    out.sort((a, b) => a.in - b.in);
    const big = out.filter(e => e.big).slice(0, MAX_EVENTOS), rest = out.find(e => !e.big);
    return rest ? [...big, rest] : big;
  }
  function eventoHTML(e) {
    const live = e.in <= 0;
    const when = e.k === 0 ? TX.today : e.k === 1 ? TX.tomorrow : (S.strings.weekdays || [])[e.wd] || "";
    const kick = live ? `<span class="ad-live">● ${esc(TX.onAir)}</span>` : `${esc(when)} · <b>${clock(e.t)}</b>${e.in < DAY ? ` <span class="ad-in">${esc(TX.inT(dur(e.in)))}</span>` : ""}`;
    return `<p class="ad-kicker">${esc(e.kind)}</p>
      <h4 class="ad-title${e.surprise ? " surprise" : ""}">${esc(e.title)}</h4>
      <p class="ad-when">${kick}</p>
      ${e.desc ? `<p class="ad-desc">${esc(cut(e.desc, 170))}</p>` : ""}`;
  }

  // ── 2) Ranking de LuisFaderMusica ──────────────────────────────────────────
  let ranking = null, rankingAt = 0, catalog = null, names = null, ids = null;
  const here = document.currentScript.src;
  const getJSON = u => fetch(u, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  async function rpc(days) {
    const r = await fetch(RANKING.url + "/rest/v1/rpc/mas_escuchadas", {
      method: "POST", headers: { apikey: RANKING.key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_dias: days, p_limite: 15 }),
    });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }
  // Título como lo muestra esta radio (ya traducido); si la radio no lo pasa, el del catálogo,
  // traducido con stations/<id>/translations.json. En es/it nunca mostramos títulos en ruso.
  const cyr = s => /[А-Яа-яЁё]/.test(s || "");
  const tr = s => (names && names[s]) || s;
  function info(pista) {
    const src = "https://luisfader.github.io/" + pista;
    const y = Object.values(RF.G.library).find(x => x.src === src);
    if (y) return { title: y.title, from: y.from || "" };
    const c = catalog && catalog.find(x => x.src === src);
    if (!c) return null;
    const out = { title: (ids && ids[c.id]) || tr(c.title), from: tr((c.discNames && c.discNames[lang]) || c.disc || c.worldTitle || "") };
    if (S.lang !== "ru" && cyr(out.title)) return null;
    if (S.lang !== "ru" && cyr(out.from)) out.from = "";
    return out;
  }
  async function loadRanking() {
    if (Date.now() - rankingAt < 10 * 60000) return;
    rankingAt = Date.now();
    try {
      if (!catalog) catalog = (await getJSON(new URL("../catalog/music.json", here).href)).tracks || [];
      if (S.lang !== "ru" && !names) { const t = await getJSON(new URL("../stations/" + S.id + "/translations.json", here).href).catch(() => ({})); names = t.names || {}; ids = t.ids || {}; }
      let period = TX.week, rows = await rpc(7);
      if (!rows.length) { period = TX.ever; rows = await rpc(null); }
      const list = rows.map(r => ({ ...info(r.pista), n: +r.escuchas, ok: !!info(r.pista) })).filter(x => x.ok).slice(0, 5)
        .map(x => x.from === x.title ? { ...x, from: "" } : x);
      ranking = list.length ? { period, list } : null;
    } catch (e) { rankingAt -= 8 * 60000; } // sin conexión: reintentamos en 2 min
    build();
  }
  function rankingHTML() {
    return `<p class="ad-kicker">${esc(TX.top)} · ${esc(ranking.period)}</p>
      <ol class="ad-top">${ranking.list.map(x => `<li><span class="ad-t">${esc(x.title)}${x.from ? ` <small>${esc(x.from)}</small>` : ""}</span><span class="ad-n">${esc(TX.plays(x.n))}</span></li>`).join("")}</ol>
      ${LINK_SITE ? `<a class="ad-link" href="${SITE}" target="_blank" rel="noopener">${esc(TX.site)}</a>` : ""}`;
  }

  // ── 3) Anuncios escritos a mano (station.json «announcements») ─────────────
  function propios() {
    const n = now(), hoy = new Intl.DateTimeFormat("en-CA", { timeZone: S.timezone }).format(new Date());
    const track = window.RadioFaderTrack;
    return (S.announcements || []).filter(a => (!a.from || a.from <= hoy) && (!a.until || a.until >= hoy) && (!a.untilTime || a.until > hoy || n.s < hms(a.untilTime)) && (!a.days || a.days.includes(n.wd)))
      .filter(a => !a.onAir || a.onAir.includes(track))
      .map(a => {
        const poster = a.image;
        const html = [
          poster ? `<img class="ad-image" src="${esc(poster.src)}" alt="${esc(poster.alt)}" width="${esc(poster.width)}" height="${esc(poster.height)}" decoding="async">` : "",
          a.kicker ? `<p class="ad-kicker">${esc(a.kicker)}</p>` : "",
          `<h4 class="ad-title">${esc(a.title || "")}</h4>`,
          a.text ? `<p class="ad-desc">${esc(a.text)}</p>` : "",
          a.link ? `<a class="ad-link" href="${esc(a.link)}" target="_blank" rel="noopener">${esc(a.linkText || a.link)}</a>` : "",
        ].join("");
        return { html, live: !!a.onAir, board: a.board, until: (a.until || "9999") + (a.untilTime || "24:00"), key: "a:" + (a.title || "") + (a.from || "") };
      });
  }

  // ── Los recuadros ──────────────────────────────────────────────────────────
  const nextSec = document.querySelector("#next") && document.querySelector("#next").closest("section");
  if (!nextSec) return;
  const col = document.createElement("div");
  col.className = "side-col";
  nextSec.replaceWith(col);
  col.append(nextSec);

  // Una cartelera: título, flechas, puntitos (o contador) y el anuncio que va rotando.
  // steady = todos los anuncios ocupan el mismo lugar: la altura no cambia al rotar.
  function cartelera(title, steady) {
    const sec = document.createElement("section");
    sec.className = steady ? "ads ads-steady" : "ads";
    sec.setAttribute("aria-roledescription", "carousel");
    sec.setAttribute("aria-label", title);
    sec.innerHTML = `<div class="ad-head"><h3>${esc(title)}</h3><div class="ad-nav"><button type="button" class="ad-prev" aria-label="${esc(TX.prev)}">‹</button><span class="ad-dots"></span><button type="button" class="ad-next" aria-label="${esc(TX.nextA)}">›</button></div></div><div class="ad-stage" aria-live="polite"></div>`;
    sec.hidden = true;
    col.append(sec);
    const stage = sec.querySelector(".ad-stage"), dots = sec.querySelector(".ad-dots");
    let slides = [], idx = 0, timer = null, paused = false, lastKey = "";
    function show(anim) {
      if (!slides.length) return;
      const s = slides[idx];
      const key = steady ? slides.map(x => x.key + "|" + x.html).join() : s.key + "|" + s.html;
      if (key !== lastKey) {
        lastKey = key;
        stage.innerHTML = (steady ? slides : [s]).map(x => `<div class="ad-slide${anim && !steady ? " in" : ""}">${x.html}</div>`).join("");
      }
      if (steady) [...stage.children].forEach((el, i) => { el.classList.toggle("off", i !== idx); el.classList.toggle("in", anim && i === idx); });
      dots.innerHTML = slides.length > MAX_DOTS ? `<span class="ad-count">${idx + 1} / ${slides.length}</span>` : slides.length > 1 ? slides.map((_, i) => `<button type="button" class="${i === idx ? "on" : ""}" aria-label="${esc(TX.pick(i + 1))}" data-i="${i}"></button>`).join("") : "";
      sec.querySelector(".ad-nav").hidden = slides.length < 2;
    }
    function go(d) { if (slides.length < 2) return; idx = (idx + d + slides.length) % slides.length; show(true); restart(); }
    function restart() { clearInterval(timer); timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, ANUNCIO_MS); }
    sec.querySelector(".ad-prev").addEventListener("click", () => go(-1));
    sec.querySelector(".ad-next").addEventListener("click", () => go(1));
    dots.addEventListener("click", e => { const b = e.target.closest("button[data-i]"); if (b) { idx = +b.dataset.i; show(true); restart(); } });
    sec.addEventListener("mouseenter", () => { paused = true; });
    sec.addEventListener("mouseleave", () => { paused = false; });
    sec.addEventListener("focusin", () => { paused = true; });
    sec.addEventListener("focusout", () => { paused = false; });
    restart();
    // cambia la lista y sigue en el mismo anuncio, si todavía está
    return function set(list, animNew) {
      const cur = slides[idx] && slides[idx].key;
      slides = list;
      sec.hidden = !slides.length;
      const j = slides.findIndex(s => s.key === cur);
      idx = j >= 0 ? j : animNew ? 0 : Math.min(idx, Math.max(0, slides.length - 1));
      show(!!animNew && j < 0);
    };
  }
  const setMain = cartelera(TX.head, false);
  // carteleras por tema (station.json «announcementBoards»), debajo de la principal
  const boards = (S.announcementBoards || []).map(b => ({ id: b.id, set: cartelera(b.title, true) }));
  const boardIds = new Set(boards.map(b => b.id));

  function build() {
    const mine = propios(), live = mine.filter(a => a.live), rest = mine.filter(a => !a.live);
    // en cada tema, primero lo que se termina antes (lo próximo a estrenarse)
    for (const b of boards) b.set(rest.filter(a => a.board === b.id).sort((x, y) => x.until < y.until ? -1 : x.until > y.until ? 1 : 0).map(a => ({ key: a.key, html: a.html })));
    // está sonando el spot de un anuncio «onAir»: ese anuncio queda solo y fijo en la principal mientras dure
    if (live.length) { setMain(live.map((a, i) => ({ key: "live" + i, html: a.html })), true); return; }
    const ev = eventos().map(e => ({ key: e.key + (e.in <= 0 ? "L" : ""), html: eventoHTML(e) }));
    const own = rest.filter(a => !boardIds.has(a.board)).map(a => ({ key: a.key, html: a.html }));
    const rk = ranking ? [{ key: "rank", html: rankingHTML() }] : [];
    // intercalado: lo que viene, el ranking, los anuncios propios… así nunca hay dos rankings seguidos
    const out = [];
    if (ev[0]) out.push(ev[0]);
    out.push(...rk);
    out.push(...ev.slice(1, 2), ...own, ...ev.slice(2));
    setMain(out);
  }

  // cambia lo que suena (player.js): un spot con anuncio «onAir» lo muestra al instante
  document.addEventListener("radiofader:track", () => build());

  build();
  loadRanking();
  setInterval(() => { build(); loadRanking(); }, 30000); // la cuenta regresiva y lo que viene, al día
})();
