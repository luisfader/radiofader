/* Radio Fader — плеер «живого эфира».
 * Программа фиксирована (stations/<id>/schedule.json): по часам станции плеер находит,
 * что звучит прямо сейчас и с какой секунды, — как настоящее радио. Каждый слушатель слышит одно и то же.
 * Страница станции задаёт папку станции: <body data-station="../stations/ru/">.
 */
(async function () {
  const here = document.currentScript.src;
  const base = document.body.dataset.station;
  const [S, G] = await Promise.all([
    fetch(base + "station.json").then(r => r.json()),
    fetch(base + "schedule.json").then(r => r.json()),
  ]);
  const T = S.strings, DAY = 86400;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clock = t => { t = Math.floor(((t % DAY) + DAY) % DAY); return String(Math.floor(t / 3600)).padStart(2, "0") + ":" + String(Math.floor(t / 60) % 60).padStart(2, "0"); };
  const mmss = d => Math.floor(d / 60) + ":" + String(Math.floor(d) % 60).padStart(2, "0");

  document.documentElement.lang = S.lang;
  document.title = S.name;
  $("#name").textContent = S.name;
  $("#tagline").textContent = S.tagline;
  $("#tz").textContent = T.timeNote;
  $("#play").textContent = "▶ " + T.listen;
  $("#todayH").textContent = T.today;
  $("#nextH").textContent = T.next;
  $("#vol").setAttribute("aria-label", T.volume);

  // время станции: день недели и секунды от полуночи в её часовом поясе
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: S.timezone, weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  function now() {
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]));
    return { wd: WD[p.weekday], s: +p.hour * 3600 + +p.minute * 60 + +p.second + (Date.now() % 1000) / 1000 };
  }

  const dayItems = wd => G.days.find(d => d.weekday === wd).items;
  const lib = id => G.library[id];
  // у дня может быть своя сетка (передачи только по воскресеньям и т. п.)
  const partsOf = wd => (G.days.find(d => d.weekday === wd) || {}).dayparts || G.dayparts;
  const partAt = (s, wd) => { const P = partsOf(wd); return P.find(p => s >= hms(p.from) && s < hms(p.to)) || P[0]; };
  function hms(x) { const [h, m] = x.split(":").map(Number); return h * 3600 + m * 60; }

  // что звучит в момент n: индекс в программе дня и смещение внутри трека
  function locate(n) {
    const items = dayItems(n.wd);
    let lo = 0, hi = items.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (items[mid][0] <= n.s) lo = mid; else hi = mid - 1; }
    return { wd: n.wd, i: lo, item: items[lo], offset: n.s - items[lo][0] };
  }

  // счётчик слушателей в эфире (player/listeners.js)
  let presence = { setPlaying() {} };
  const ls = document.createElement("script");
  ls.src = new URL("listeners.js", here).href;
  ls.onload = () => { presence = window.RadioFaderListeners(S.id, S.lang); presence.setPlaying(on); };
  document.head.appendChild(ls);

  // botón «Cambiar de radio» (player/switcher.js)
  const sw = document.createElement("script");
  sw.src = new URL("switcher.js?v=20261207c", here).href;
  document.head.appendChild(sw);

  const audio = new Audio();
  audio.preload = "auto";
  let on = false, cur = null, retry = null;

  // auto = переход по окончании трека: новый трек всегда начинается с нуля (после паузы между треками),
  // перематываем только если отстали от эфира больше чем на 12 секунд. При включении — сразу «в эфир».
  const pre = new Audio(); pre.preload = "auto";
  // Тишина на время пауз между треками: телефон с выключенным экраном не «засыпает»,
  // пока звук идёт, а таймеры в фоне могут не сработать — поэтому ждём по timeupdate тишины.
  const SILENCE = (() => {
    const n = 8000, b = new ArrayBuffer(44 + n), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
    new Uint8Array(b, 44).fill(128);
    return URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  })();
  let waitUntil = 0; // Date.now(), когда пора включать следующий трек
  function hold(ms) {
    clearTimeout(retry);
    waitUntil = Date.now() + ms;
    retry = setTimeout(() => tune(true), ms);
    if (!on) return;
    audio.loop = true;
    audio.src = SILENCE;
    audio.play().catch(() => {});
  }
  audio.addEventListener("timeupdate", () => { if (waitUntil && on && Date.now() >= waitUntil) tune(true); });

  function tune(auto) {
    clearTimeout(retry);
    waitUntil = 0;
    const L = locate(now());
    const x = lib(L.item[1]);
    if (L.offset > x.duration - 1) { // пауза между треками (или трек короче каталога): ждём следующий
      const items = dayItems(L.wd), nx = items[L.i + 1];
      hold(Math.max(300, ((nx ? nx[0] : DAY) - now().s) * 1000));
      return;
    }
    cur = L;
    $("#status").textContent = T.loading;
    audio.loop = false;
    audio.src = x.src;
    const seek = () => { const off = now().s - L.item[0]; if (off > (auto ? 12 : 1.5) && off < x.duration) audio.currentTime = off; };
    audio.addEventListener("loadedmetadata", seek, { once: true });
    if (on) audio.play().catch(() => {});
    // заранее подгружаем следующий трек, чтобы он начался без задержки
    const items = dayItems(L.wd), nx = items[L.i + 1];
    if (nx) pre.src = lib(nx[1]).src;
    render();
  }

  audio.addEventListener("playing", () => { $("#status").textContent = ""; });
  audio.addEventListener("ended", () => tune(true));
  audio.addEventListener("error", () => {
    if (!on) return;
    $("#status").textContent = T.error;
    const items = dayItems(cur.wd), nx = items[cur.i + 1];
    if (audio.src === SILENCE) return;
    hold(Math.min(15000, Math.max(1000, ((nx ? nx[0] : DAY) - now().s) * 1000)));
  });

  function toggle(want) {
    if (want === on) return;
    on = want;
    $("#play").textContent = on ? "❚❚ " + T.pause : "▶ " + T.listen;
    document.body.classList.toggle("on", on);
    if (on) tune(); // после паузы возвращаемся в живой эфир
    else { waitUntil = 0; clearTimeout(retry); audio.pause(); }
    presence.setPlaying(on);
  }
  $("#play").addEventListener("click", () => toggle(!on));
  // кнопки на экране блокировки и в шторке уведомлений
  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => toggle(true));
    navigator.mediaSession.setActionHandler("pause", () => toggle(false));
    try { navigator.mediaSession.setActionHandler("stop", () => toggle(false)); } catch { }
  }
  // если система сама остановила звук (звонок и т. п.), кнопка показывает правду
  audio.addEventListener("pause", () => { if (on && !audio.ended && audio.src !== SILENCE && !audio.error && audio.readyState > 2) toggle(false); });
  const vol = $("#vol");
  vol.value = localStorage.getItem("rf-vol") ?? 0.9;
  audio.volume = vol.value;
  vol.addEventListener("input", () => { audio.volume = vol.value; localStorage.setItem("rf-vol", vol.value); });

  function render() {
    const L = cur || locate(now());
    const x = lib(L.item[1]), isPod = !x.voice;
    const part = partAt(L.item[0], L.wd);
    $("#program").textContent = part.name;
    $("#programDesc").textContent = part.desc;
    $("#kind").textContent = isPod ? "🎙 " + T.podcast + (L.item[2] ? " · " + T.rerun : "") : (x.voice === "spot" ? "📻 " + T.spot : x.voice === "song" ? "♪ " + T.song : "𝄞 " + T.instrumental);
    $("#title").textContent = isPod ? "«" + x.title + "»" : x.title;
    $("#from").textContent = isPod ? (x.issue || x.from) : [x.artist, x.from].filter(Boolean).join(" · ");
    $("#desc").textContent = isPod ? (x.desc || "") : "";
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: x.title, artist: isPod ? x.from : (x.artist || x.from), album: S.name });

    const items = dayItems(L.wd);
    $("#next").innerHTML = items.slice(L.i + 1, L.i + 7).map(([t, id, rr]) => {
      const y = lib(id), p = !y.voice;
      return `<li class="${p ? "pod" : ""}"><time>${clock(t)}</time> ${p ? "🎙 «" + esc(y.title) + "»" + (rr ? " · " + T.rerun : "") : esc(y.title) + ` <small>${esc(y.from)}</small>`}</li>`;
    }).join("");

    $("#today").innerHTML = `<caption>${esc(T.weekdays[L.wd])}</caption>` + partsOf(L.wd).map(p =>
      `<tr class="${p === part ? "cur" : ""}"><td>${p.from}–${p.to}</td><td><b>${esc(p.name)}</b><br><small>${esc(p.desc)}</small></td></tr>`).join("");
  }

  function tick() {
    const n = now();
    $("#clock").textContent = clock(n.s);
    if (cur) {
      const x = lib(cur.item[1]);
      const pos = on && !audio.paused ? audio.currentTime : n.s - cur.item[0];
      $("#bar").style.width = Math.min(100, 100 * pos / x.duration) + "%";
      $("#time").textContent = mmss(Math.max(0, pos)) + " / " + mmss(x.duration);
    }
    // без звука держим экран «в эфире» в такт расписанию
    if (!on) { const L = locate(n); if (!cur || L.i !== cur.i || L.wd !== cur.wd) { cur = L; render(); } }
  }
  cur = locate(now());
  render();
  tick();
  setInterval(tick, 1000);
})();
