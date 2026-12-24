#!/usr/bin/env node
/*
 * Строит фиксированную недельную программу станции.
 *   node tools/build-schedule.mjs ru
 * Читает stations/<id>/station.json и catalog/*.json,
 * пишет stations/<id>/schedule.json (для плеера) и stations/<id>/schedule.md (для людей).
 * Генерация детерминирована (seed в station.json): одинаковые входные данные → одинаковая программа.
 */
import fs from "node:fs";
import { buildSoundtrack } from "./soundtrack.mjs";
import { execFileSync } from "node:child_process";

const id = process.argv[2] || "ru";
const dir = `stations/${id}`;
const S = JSON.parse(fs.readFileSync(`${dir}/station.json`, "utf8"));
const date = process.argv[3];
const dated = S.datedOverrides?.[date];
const datedWeekday = dated ? new Date(date + "T00:00:00Z").getUTCDay() : null;
const music = JSON.parse(fs.readFileSync("catalog/music.json", "utf8")).tracks;
const pods = JSON.parse(fs.readFileSync("catalog/podcasts.json", "utf8")).episodes;
const DAY = 86400;
const soundtrack = buildSoundtrack(S, music, date);
const hm = s => { const [h, m, sec = 0] = s.split(":").map(Number); return h * 3600 + m * 60 + sec; };
const clock = t => { t = Math.round(t) % DAY; return String(Math.floor(t / 3600)).padStart(2, "0") + ":" + String(Math.floor(t / 60) % 60).padStart(2, "0"); };
const mmss = d => Math.floor(d / 60) + ":" + String(Math.round(d) % 60).padStart(2, "0");

// детерминированный ГСЧ
let seed = S.seed >>> 0;
const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pickWeighted = (arr, w) => { const ws = arr.map(w); const sum = ws.reduce((a, b) => a + b, 0); let r = rnd() * sum; for (let i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };

// ---------- фонотека станции ----------
const M = S.music;
// треки передач (track.program): звучат только в своей передаче (daypart.program), в начале часа
// music.excludeTracks тоже действует на треки передач (2026-12-19: «Misterio triste» — только в «Ностальгии» ru)
const progTracks = music.filter(t => t.program && !(M.excludeTracks || []).includes(t.id));
// music.allowShort: id треков, которым можно быть короче minDuration (Луис, 2026-12-14: «Tristeza y alegría», 1:07)
// music.rotateProgramTracks: id треков передач (track.program), которые всё же звучат в общей ротации (Луис, 2026-12-15: «Спасибо, друзья!»)
const pool = music.filter(t => (!t.program || (M.rotateProgramTracks || []).includes(t.id)) &&
  (t.duration >= (M.minDuration || 0) || (M.allowShort || []).includes(t.id)) &&
  !(M.excludeWorlds || []).includes(t.world) &&
  !(M.excludeTracks || []).includes(t.id) &&
  !(t.intlOnly && S.dayparts.some(p => p.intl)) && // intlOnly: не в общей ротации, даже если мир песни разрешён (includeWorlds)
  (M.worldLangs.includes(t.worldLang) || (M.includeWorlds || []).includes(t.world) || (M.includeTracks || []).includes(t.id) || (M.instrumentalsFromAllWorlds && t.voice === "instrumental")));
// «Международный час»: песни на языках, которых нет ни на одной станции (не es/it/ru)
const HOME = M.homeLangs || ["es", "it", "ru"];
const intlPool = music.filter(t => !t.program && t.voice === "song" && !HOME.includes(t.worldLang) &&
  t.duration >= (M.minDuration || 0) && !(M.excludeWorlds || []).includes(t.world) && !(M.excludeTracks || []).includes(t.id));
// музыка на «чужих» языках может звучать и весь день (music.intlAllDay)
// track.intlOnly — только в «Международном часе»; track.days — только в эти дни недели
if (M.intlAllDay) for (const t of intlPool) if (!t.intlOnly && !pool.includes(t)) pool.push(t);
// выпуски в фиксированное время (S.podcasts.fixed: [{id, days, at}]) — не в общей ротации
// фиксированное время: выпуск (podcasts.fixed) или песня (music.fixed) — начинается ровно в срок
// S.podcasts.rotations: [{at: ["12:40", "21:40"], episodes: [id…], startDate}] — выпуски передачи чередуются (Луис, 2026-12-23: «Filosofia in onda»).
// В день n от startDate в час k звучит episodes[(n + k) % N]; в базовой неделе n — день недели (с понедельника).
// Новый выпуск: добавить id в конец episodes.
// r.step (по умолчанию 1) — на сколько выпусков сдвигается каждый день; step = at.length — выпуски идут строго подряд, эфир за эфиром.
// r.dates: {"ГГГГ-ММ-ДД": [id…]} — выпуски этого дня вручную, по порядку r.at ([] — в этот день передачи нет).
// r.afterByDay: {"3": [{type, id}]} — что звучит после последнего эфира дня в этот день недели. r.shows[id].min — длина передачи в сетке, мин (Луис, 2026-12-23: «Mundo Literario»).
const rotationFixed = (S.podcasts.rotations || []).flatMap(r => {
  const N = r.episodes.length, mod = n => ((n % N) + N) % N;
  const dayN = wd => dated && wd === datedWeekday ? Math.round((Date.parse(date) - Date.parse(r.startDate)) / 864e5) : (wd + 6) % 7;
  // r.rerunAt — повтор той же ночью (после полуночи); r.before — заставка; r.shows[id].after — что звучит сразу после выпуска
  // (Луис, 2026-12-23: «Notte di Mistero»). В базовой неделе повтор берётся от предыдущего дня недели.
  const extra = id => ({ ...(r.before && { before: r.before }), ...(r.shows?.[id]?.after && { after: r.shows[id].after }) });
  const nightEp = wd => r.episodes[mod(dated && wd === datedWeekday ? dayN(wd) - 1 : dayN((wd + 6) % 7))];
  return [0, 1, 2, 3, 4, 5, 6].flatMap(wd => [
    ...r.at.flatMap((at, k) => {
      const byDate = dated && wd === datedWeekday ? r.dates?.[date] : null;
      const id = byDate ? byDate[k] : r.episodes[mod(dayN(wd) * (r.step || 1) + k)];
      if (!id) return [];
      const dayAfter = k === r.at.length - 1 ? r.afterByDay?.[wd] : null;
      return [{ id, days: [wd], at, highlight: r.highlight, ...extra(id), ...(dayAfter && { after: [...(extra(id).after || []), ...dayAfter] }) }];
    }),
    ...(r.rerunAt ? [{ id: nightEp(wd), days: [wd], at: r.rerunAt, highlight: r.highlight, rerun: true, ...extra(nightEp(wd)) }] : []),
  ]);
});
// r.part — передача в сетке дня: {to, rerunTo, name, desc, rerunDesc, …}; {show} = shows[id].desc выпуска этого дня
const rotationSpecials = (S.podcasts.rotations || []).filter(r => r.part).flatMap(r => rotationFixed.filter(f => r.episodes.includes(f.id)).map(f => {
  const { to, rerunTo, desc, rerunDesc, ...part } = r.part;
  const min = r.shows[f.id].min, end = min && +f.at.slice(0, 2) * 60 + +f.at.slice(3) + min;
  return { ...part, days: f.days, from: f.at, to: f.rerun ? rerunTo : end ? `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}` : to, desc: (f.rerun ? rerunDesc : desc).replace("{show}", r.shows[f.id].desc) };
}));
const rotationIds = (S.podcasts.rotations || []).flatMap(r => r.episodes);
const fixedPodcasts = [...(S.podcasts.fixed || []), ...rotationFixed].flatMap(f => {
  // f.since: "ГГГГ-ММ-ДД" — в вариантах на более ранние даты этого выпуска ещё нет (Луис, 2026-12-24: «Культурное путешествие» каждый день)
  if (dated && f.since && date < f.since) return [];
  const change = dated?.podcasts?.find(x => x.id === f.id && x.at === f.at && f.days.includes(datedWeekday));
  if (!change) return [soundtrack && f.soundtrackAt ? { ...f, at: f.soundtrackAt } : f];
  // без moveTo — выпуск в этот день не звучит (Луис, 2026-12-18: в пт 23:00 вместо повтора «ангелов» — введение о Египте)
  if (!change.moveTo) return [{ ...f, days: f.days.filter(wd => wd !== datedWeekday) }];
  return [
    { ...f, days: f.days.filter(wd => wd !== datedWeekday) },
    { ...f, days: [datedWeekday], at: change.moveTo },
  ];
});
// datedOverrides[дата].podcastsAdd: [{id, at, highlight}] — выпуск только в этот день (Луис, 2026-12-13: премьера подкаста о «Сияющем горизонте»)
for (const x of dated?.podcastsAdd || []) fixedPodcasts.push({ ...x, days: [datedWeekday], dated: true });
const fixedSpots = S.fixedSpots || [];
const FIX = [
  ...fixedPodcasts.map(f => ({ ...f, p: pods.find(p => p.id === f.id), type: "podcast" })),
  // datedOverrides[дата].musicSkip: [{id, at}] — фиксированная песня (music.fixed) в этот день не звучит в своё время (Луис, 2026-12-15: подкаст о Мендосе в 21:00, София с «Статуя плачет» — сразу после него)
  ...(M.fixed || []).flatMap(f => (dated?.musicSkip || []).some(x => x.id === f.id && x.at === f.at && f.days.includes(datedWeekday)) ? [{ ...f, days: f.days.filter(wd => wd !== datedWeekday) }] : [f])
    .map(f => ({ ...f, p: music.find(t => t.id === f.id), type: "song" })),
  ...(dated?.songs || []).map(song => ({ ...song, days: [datedWeekday], p: song, type: "song", dated: true })),
  ...fixedSpots.map(f => ({ ...f, days: f.days || [0, 1, 2, 3, 4, 5, 6], p: f, type: "spot" })),
  ...(dated?.spots || []).flatMap(spot => {
    const p = spot.src ? spot : fixedSpots.find(x => x.id === spot.id);
    return [].concat(spot.at).map(at => ({ id: spot.id, at, days: [datedWeekday], p, type: "spot", dated: true, ...(spot.approx && { approx: spot.approx }) }));
  }),
].map(f => ({ ...f, at: hm(f.at) })).filter(f => f.p);
// S.podcasts.split: длинный выпуск разрезан на части (свои MP3), между частями — песни по списку between
//   { "<id выпуска>": { "parts": [{ "src": "...", "duration": 255.5 }, …], "between": ["<id трека>", …] } }
//   partStart/partTotal: нумерация частей, когда роман разбит на несколько выпусков (Луис, 2026-12-20: «L'incubo di Marcella», главы 6–10 из 10)
//   partLabel: как называть части в программе вместо strings.part (Луис, 2026-12-20: «capitolo» в «Radioromanzo»)
// в эфире: часть 1, песня, часть 2, песня, … — выпуск занимает одно место, как обычно
const SPLIT = S.podcasts.split || {};
const splitEp = p => {
  const sp = SPLIT[p.id]; if (!sp) return p;
  const n = sp.parts.length, seq = [];
  sp.parts.forEach((pt, k) => {
    seq.push({ type: "podcast", p: { ...p, id: `${p.id}~${k + 1}`, title: `${p.title} · ${sp.partLabel || S.strings.part || "часть"} ${(sp.partStart || 1) + k} ${S.strings.partOf || "из"} ${sp.partTotal || n}`, duration: pt.duration, src: pt.src } });
    // элемент between может быть массивом id — несколько треков подряд в одной паузе (Луис, 2026-12-20: «Misterio argentino» + «Malambo»)
    if (k < n - 1) for (const sid of [].concat(sp.between[k % sp.between.length])) {
      const song = music.find(t => t.id === sid);
      if (!song) throw new Error(`split ${p.id}: нет трека ${sid}`);
      seq.push({ type: "song", p: song });
    }
  });
  return { ...p, splitSeq: seq, duration: seq.reduce((a, x) => a + x.p.duration, 0) + (seq.length - 1) * (S.rules.gapSec ?? 3) };
};
// f.highlight: true — в программе на сайте выделяется золотым жирным (4-й элемент пункта = 1)
// f.before: [{type:"song"|"spot", id}] — звучит подряд прямо перед фиксированным элементом (он всё равно начинается ровно в f.at)
const GAP0 = S.rules.gapSec ?? 3;
// f.after: [{type:"song"|"spot", id}] — звучит подряд сразу после фиксированного элемента
// спот в before/after ищется среди позывных (S.spots), спотов trackIntros и S.programSpots
// S.programSpots: [{id, music, duration, src}] — споты-заставки передач, звучат только в before/after (Луис, 2026-12-16: заставка «Таинственной ночи»)
const seqItem = b => ({ type: b.type, p: b.type === "spot" ? [...(S.spots?.items || []), ...(S.trackIntros || []).map(i => i.spot), ...(S.programSpots || [])].find(x => x.id === b.id) : music.find(t => t.id === b.id) });
for (const f of FIX) {
  // фиксированный выпуск из podcasts.split: в эфире части с песнями между ними (Луис, 2026-12-10: «La pioggia nera» в 01:00)
  const split = f.type === "podcast" && SPLIT[f.p.id] ? splitEp(f.p).splitSeq : null;
  if (!f.before && !f.after && !split) continue;
  const pre = (f.before || []).map(seqItem).filter(b => b.p);
  const post = (f.after || []).map(seqItem).filter(b => b.p);
  const preDur = pre.reduce((n, b) => n + b.p.duration + GAP0, 0);
  const postDur = post.reduce((n, b) => n + GAP0 + b.p.duration, 0);
  const main = split || [{ type: f.type, p: f.p }];
  const mainDur = main.reduce((n, x) => n + x.p.duration, 0) + (main.length - 1) * GAP0;
  f.seq = [...pre, ...main, ...post]; f.at -= preDur; f.real = f.p; f.p = { ...f.p, duration: preDur + mainDur + postDur };
}
const pushFix = (items, fx, t, part, wd) => {
  if (!fx.seq) {
    items.push({
      t, type: fx.type, id: fx.p.id, part: part.name,
      hl: !!fx.highlight, rerun: fx.type === "podcast" && !!fx.rerun,
    });
    return t + fx.p.duration + GAP0;
  }
  for (const x of fx.seq) {
    const podcast = x.type === "podcast";
    items.push({
      t, type: x.type, id: x.p.id, part: part.name,
      hl: !!fx.highlight && (x.p === fx.real || (podcast && x.p.id.startsWith(fx.real.id + "~"))),
      rerun: podcast && !!fx.rerun,
    });
    if (x.type === "song") lastPlayed.set(x.p.id, wd * DAY + t);
    t += x.p.duration + GAP0;
  }
  return t;
};
const eps = pods.filter(p => S.podcasts.langs.includes(p.lang) && !(S.podcasts.exclude || []).includes(p.id) && !rotationIds.includes(p.id) && !FIX.some(f => f.id === p.id)).map(splitEp);
const bigMin = S.podcasts.bigEpisodeMin || 600;
const bigEps = eps.filter(p => p.duration >= bigMin);
const shortEps = eps.filter(p => p.duration < bigMin);

const parts = S.dayparts.map(p => ({ ...p, a: hm(p.from), b: hm(p.to) }));
const bigSlots = parts.reduce((n, p) => n + (p.big || 0), 0);
const shortSlots = parts.reduce((n, p) => n + (p.podcasts || 0) - (p.big || 0), 0);

const sepSec = S.rules.songSeparationMin * 60;
const GAP = S.rules.gapSec ?? 3; // тишина между любыми двумя элементами эфира, сек
const [minSongs, maxSongs] = S.rules.songsBetweenPodcasts;
const SP = S.spots && S.spots.items && S.spots.items.length ? S.spots : null;
const calmSpots = SP ? (SP.items.filter(x => x.mood === "calm").length ? SP.items.filter(x => x.mood === "calm") : SP.items) : [];
let calmI = 0, dayI = 0;
// рекламные блоки (S.adBlocks): в заданное время — реклама, N песен, реклама, N песен… (каждая реклама раз в день)
const AB = (S.adBlocks || []).map(b => ({ ...b, at: hm((soundtrack && b.soundtrackAt) || b.at), songs: music.filter(t => t.voice === "song" && (b.songWorlds || []).includes(t.world)) }));
// S.extraSpots: один набор или список наборов, у каждого свой everyMin/offsetMin и своя очередь
const XSL = [].concat(S.extraSpots || []).filter(x => x.items && x.items.length).map(x => ({ ...x, i: 0 }));
// S.hourSpots: спот в начале каждого часа (между треками сразу после hh:00); позывной этого часа звучит после следующей песни/выпуска
const HS = S.hourSpots && S.hourSpots.items && S.hourSpots.items.length ? { ...S.hourSpots, i: 0 } : null;
const afterHourSong = new Set();
const lastPlayed = new Map();   // id → абсолютное время (сек от начала недели)
// rules.maxPerDay: одна и та же песня — не больше N раз за сутки (считаются все песни дня, включая фиксированные)
const MAXD = S.rules.maxPerDay || Infinity;
let dayItems = [], dayScan = 0;
const dayCnt = new Map();
const playsToday = id => { while (dayScan < dayItems.length) { const x = dayItems[dayScan++]; if (x.type === "song") dayCnt.set(x.id, (dayCnt.get(x.id) || 0) + 1); } return dayCnt.get(id) || 0; };
// «вечерние/ночные» песни (по названию: vespertino, noche, notte, вечер, ночь, luna…) не звучат утром
// (Луис, 2026-12-09: «Susurros vespertinos» в 07:11 — «не должно быть утром»). rules.notMorning {from,to,re} — переопределить
const NM = { from: "05:00", to: "12:00", re: "vesperti|nocturn|notturn|ночн|вечер|лунн|сумер|закат|crepusc|tramont|atardec|(?:noches?|notte|stanotte|night|nuit|luna|lune|ночь|ночи|ночью|луна|луной|луне|луну|луны|sera|tarde|evening|soir)(?!\\p{L})", ...(S.rules.notMorning || {}) };
const nmRe = new RegExp("(?<!\\p{L})(" + NM.re + ")", "iu"), nmA = hm(NM.from), nmB = hm(NM.to);
const isEvening = t => t.voice !== "talk" && nmRe.test(t.title || "");
// «утренние» песни (по названию: утро, рассвет, madrugada, amanecer, la mañana, alba, mattino…) звучат только утром
// (Луис, 2026-12-10). «mañana» = «завтра» не считается: только «la/nuestra/esta/cada mañana». Если в названии есть и ночь — решает ночь.
// rules.morningOnly {from,to,re} — переопределить
const MO = { from: "05:00", to: "12:00", re: "утр|рассвет|заря|зари|зарёй|madrugad|amanec|despert|alba|aurora|alborada|(?:la|nuestra|esta|cada|una) mañana|buen(?:os)? d[ií]as?|mattin|buongiorno|morning|sunrise|dawn|matin|réveil", ...(S.rules.morningOnly || {}) };
const moRe = new RegExp("(?<!\\p{L})(" + MO.re + ")", "iu"), moA = hm(MO.from), moB = hm(MO.to);
const isMorning = t => t.voice !== "talk" && moRe.test(t.title || "") && !nmRe.test(t.title || "");
// rules.eveningOnly {from,to,re}: песни, которые звучат только вечером (по умолчанию 18:00–24:00, re пустой — правило выключено)
// (Луис, 2026-12-13: «Il castigo» — «пусть звучит вечером»)
const EO = { from: "18:00", to: "24:00", re: "", ...(S.rules.eveningOnly || {}) };
const eoRe = EO.re ? new RegExp("(?<!\\p{L})(" + EO.re + ")", "iu") : null, eoA = hm(EO.from), eoB = hm(EO.to);
const inEvening = s => eoA <= eoB ? (s >= eoA && s < eoB) : (s >= eoA || s < eoB);
const isEveningOnly = t => !!eoRe && t.voice !== "talk" && eoRe.test(t.title || "");
let NOW = -1; // секунда суток, для которой сейчас выбирается песня
let ABS = -1; // абсолютная секунда недели, для которой сейчас выбирается песня
// rules.trackRules [{ids, from, to, days, maxPerDay, farFrom, farMin}]: правила для отдельных песен по id —
// окно времени (from–to), максимум раз в сутки, selfMin — минут между своими повторами и «подальше от» других песен (farMin минут в обе стороны).
// (Луис, 2026-12-13: новая версия «El tango de la confusión» — только днём и подальше от оригинала)
const TRULES = (S.rules.trackRules || []).map(r => ({ ...r, a: r.from ? hm(r.from) : null, b: r.to ? hm(r.to) : null, far: (r.farMin || 0) * 60 }));
const inWin = (s, a, b) => a <= b ? (s >= a && s < b) : (s >= a || s < b);
const farOk = (ids, far) => ids.every(o => Math.abs(ABS - (lastPlayed.get(o) ?? -1e9)) >= far);
const trOk = t => TRULES.every(r => {
  if (r.ids.includes(t.id)) {
    if (r.a != null && !inWin(NOW, r.a, r.b)) return false;
    if (r.days && !r.days.includes(Math.floor(ABS / DAY) % 7)) return false; // r.days — только в эти дни недели (0 = воскресенье)
    if (r.maxPerDay != null && playsToday(t.id) >= r.maxPerDay) return false;
    if (r.selfMin && ABS - (lastPlayed.get(t.id) ?? -1e9) < r.selfMin * 60) return false;
    if (r.farFrom && !farOk(r.farFrom, r.far)) return false;
  }
  if (r.farFrom && r.farFrom.includes(t.id) && !farOk(r.ids, r.far)) return false;
  return true;
});
const capOk = t => trOk(t) && playsToday(t.id) < MAXD && !(NOW >= nmA && NOW < nmB && isEvening(t)) && !((NOW < moA || NOW >= moB) && isMorning(t)) && !(isEveningOnly(t) && !inEvening(NOW));
// rules.varietyPower: чем больше, тем сильнее редко звучавшие песни вытесняют частые (по неделе)
const VP = S.rules.varietyPower || 1;
const freshW = t => 1 / Math.pow(1 + (VP > 1 ? 1 : 0.3) * (plays.get(t.id) || 0), VP);
const plays = new Map();
// rules.dailyTracks: id песен, которые должны прозвучать хотя бы раз в сутки — пока сегодня не звучали, их вес ×40 (Луис, 2026-12-15: «ponelas en rotación, al menos una vez al día»)
const DAILY = new Set(S.rules.dailyTracks || []);
// rules.dailyMin: {id: N} — песня должна прозвучать хотя бы N раз в сутки: пока не набрала N, её вес ×40 (Луис, 2026-12-17: «Ты — моя волна» — два раза в день)
const DMIN = S.rules.dailyMin || {};
const dailyBoost = t => (DMIN[t.id] ? playsToday(t.id) < DMIN[t.id] : DAILY.has(t.id) && !playsToday(t.id)) ? 40 : 1;
const recentWorlds = [];

// вес по настроению: первое настроение части — главное (утро: E, день: F, вечер: A …)
const moodW = (part, m) => { if (m === "*") return 1; const i = part.moods.indexOf(m); return i < 0 ? 0.3 : [8, 3, 1.5, 1, 1][i]; };
function chooseSong(part, absT, slot) {
  NOW = absT % DAY; ABS = absT;
  // pattern, например "IIIIS": четыре инструментала, потом песня — по кругу
  if (part.tracks) {
    // передача со своим списком (например, «Olor a tango»)
    const own = part.tracks.map(id => music.find(t => t.id === id)).filter(Boolean);
    let c = own.filter(t => capOk(t) && (absT - (lastPlayed.get(t.id) ?? -1e9)) >= 3600);
    if (!c.length) c = own.filter(capOk);
    if (!c.length) c = own;
    if (c.length) return pickWeighted(c, t => 1 / (1 + 0.3 * (plays.get(t.id) || 0)) / (part.freshToday ? Math.pow(1 + 2 * playsToday(t.id), 2) : 1) * dailyBoost(t)); // part.freshToday: lo que menos sonó hoy, primero («La Guardia Vieja», Luis, 2026-12-12); rules.dailyTracks también vale en estas listas (Luis, 2026-12-20: «Pasiones (Presentimiento)» todos los días en «Tango instrumental»)
  }
  if (part.intl && intlPool.length) {
    // свой разнос повторов внутри часа (песен мало, повторы допустимы)
    const sep = (part.sepMin ?? 30) * 60;
    const wdNow = Math.floor(absT / DAY), todays = intlPool.filter(t => !t.days || t.days.includes(wdNow));
    const due = todays.filter(t => t.days && !lastPlayed.has(t.id + "@" + wdNow));
    if (due.length) { const x = due[0]; lastPlayed.set(x.id + "@" + wdNow, absT); return x; }
    let c = todays.filter(t => capOk(t) && (absT - (lastPlayed.get(t.id) ?? -1e9)) >= sep);
    if (!c.length) c = todays.filter(capOk);
    if (!c.length) c = todays;
    return pickWeighted(c, t => moodW(part, t.mood) * freshW(t) * (t.intlOnly ? dailyBoost(t) ** 2 : 1)); // песни только для этого часа из rules.dailyTracks — каждый день (Луис, 2026-12-23: «Играм и ја»)
  }
  const wantInstr = part.pattern ? part.pattern[slot % part.pattern.length] === "I" : rnd() < part.instrumental;
  const blockedWorld = recentWorlds.length >= S.rules.maxSameWorldInRow &&
    recentWorlds.slice(-S.rules.maxSameWorldInRow).every(w => w === recentWorlds.at(-1)) ? recentWorlds.at(-1) : null;
  const ok = (t, sep) => capOk(t) && (absT - (lastPlayed.get(t.id) ?? -1e9)) >= sep && t.world !== blockedWorld;
  // part.onlyInstrumental — только инструменталы («Час инструментала», Луис, 2026-12-14): разнос повторов ослабляется, но песен не берём
  const P = part.onlyInstrumental ? pool.filter(t => t.voice === "instrumental") : pool;
  let c = P.filter(t => ok(t, sepSec) && (t.voice === "instrumental") === wantInstr);
  if (!c.length) c = P.filter(t => ok(t, sepSec));
  if (!c.length) c = P.filter(t => ok(t, sepSec / 2));
  if (part.onlyInstrumental && !c.length) c = P.filter(t => ok(t, 3600));
  if (!c.length) c = P.filter(capOk);
  if (!c.length) c = P.filter(trOk);
  if (!c.length) c = P;
  return pickWeighted(c, t => moodW(part, t.mood) * freshW(t) * dailyBoost(t));
}

const days = [];
const dayPartsByDay = [];
for (let wd = 0; wd < 7; wd++) {
  // подкасты дня: каждый выпуск звучит раз в сутки, порядок сдвигается по дням недели
  const rot = (arr, k) => arr.length ? arr.map((_, i) => arr[(i + k) % arr.length]) : [];
  const bigQ = rot(bigEps, wd), firstRun = rot(shortEps, wd * 3);
  // повтор коротких выпусков в том же порядке: между эфиром и повтором проходит ~7 часов
  const shortQ = S.podcasts.repeatShort ? [...firstRun, ...firstRun] : firstRun;
  const items = [];
  dayItems = items; dayScan = 0; dayCnt.clear();
  const seenToday = new Set();
  let t = 0, nextSpot = 0, nextHour = 0;
  // S.featured: песни передачи (track.program) в окне from–to, через одну с обычными песнями
  // featured.days — только в эти дни; featured.tracks — ещё и обычные треки по id (в ротации остаются);
  // featured.spread — песни передачи равномерно по всему окну (k-я не раньше a + (b−a)·k/n), а не через одну подряд
  const ftToday = (S.featured || []).filter(f => !f.days || f.days.includes(wd)).map(f => {
    const q = [...(f.program ? progTracks.filter(x => x.program === f.program) : []), ...(f.tracks || []).map(id => music.find(x => x.id === id)).filter(Boolean)];
    const a = hm(f.from), b = hm(f.to);
    // обычный трек из featured.tracks не звучит в ротации в этот день до окна
    for (const x of q) if (!x.program && !((lastPlayed.get(x.id) ?? -1e9) > wd * DAY + a)) lastPlayed.set(x.id, wd * DAY + a);
    return { a, b, spread: !!f.spread, n: q.length, done: 0, q: q.map((_, i) => q[(i + wd) % q.length]), prevFt: false };
  });
  const abToday = AB.filter(b => !b.days || b.days.includes(wd)).map(b => ({ ...b }));
  const fixToday = FIX.filter(f => f.days.includes(wd)).map(f => ({ ...f })).sort((x, y) => x.at - y.at); // ближайший — первым
  // песня с фиксированным временем не звучит в ротации незадолго до своего часа (премьера — значит премьера)
  for (const f of fixToday) if (f.type === "song" && !((lastPlayed.get(f.id) ?? -1e9) > wd * DAY + f.at)) lastPlayed.set(f.id, wd * DAY + f.at);
  for (const f of FIX) if (f.type === "song" && f.days.includes((wd + 1) % 7) && f.at < 3 * 3600) lastPlayed.set(f.id, Math.max(lastPlayed.get(f.id) ?? -1e9, (wd + 1) * DAY + f.at)); // и накануне поздно вечером
  // песни между частями фиксированного выпуска (podcasts.split) тоже не звучат в ротации незадолго до него
  const splitSongs = f => f.type === "podcast" && f.real && SPLIT[f.real.id] ? f.seq.filter(x => x.type === "song").map(x => x.p.id) : [];
  for (const f of fixToday) for (const sid of splitSongs(f)) if (!((lastPlayed.get(sid) ?? -1e9) > wd * DAY + f.at)) lastPlayed.set(sid, wd * DAY + f.at);
  for (const f of FIX) if (f.days.includes((wd + 1) % 7) && f.at < 3 * 3600) for (const sid of splitSongs(f)) lastPlayed.set(sid, Math.max(lastPlayed.get(sid) ?? -1e9, (wd + 1) * DAY + f.at));
  // дополнительные спо́ты (S.extraSpots): раз в everyMin минут, со сдвигом offsetMin от позывных каждые 20 минут
  const nextXs = XSL.map(x => x.offsetMin * 60);
  // песня после спота начала часа не звучит в ротации незадолго до своего часа
  if (HS) for (const f of HS.after || []) if (!f.days || f.days.includes(wd)) lastPlayed.set(f.id, Math.max(lastPlayed.get(f.id) ?? -1e9, wd * DAY + f.hour * 3600));
  // специальные передачи дня (S.specials: {days:[0], from, to, …}) вырезают кусок из обычной сетки
  let dayParts = parts;
  // special.dates: ["ГГГГ-ММ-ДД"] — передача только в эти дни (через datedOverrides той же даты; Луис, 2026-12-16: «Таинственная ночь» в чт 17.12)
  const specials = [...rotationSpecials, ...(S.specials || [])].filter(x => x.days.includes(wd) && (!x.dates || (dated && wd === datedWeekday && x.dates.includes(date))));
  if (soundtrack) specials.push(soundtrack.part);
  for (const sp of specials) {
    const a = hm(sp.from), b = hm(sp.to), out = [];
    for (const p of dayParts) {
      if (p.b <= a || p.a >= b) { out.push(p); continue; }
      // выпуски части делятся между кусками до и после передачи пропорционально длине
      const l1 = Math.max(0, a - p.a), l2 = Math.max(0, p.b - b), share = l1 + l2 ? l1 / (l1 + l2) : 0;
      const pc1 = Math.round((p.podcasts || 0) * share), bg1 = Math.min(pc1, Math.round((p.big || 0) * share));
      if (p.a < a) out.push({ ...p, b: a, to: sp.from, podcasts: pc1, big: bg1 });
      if (b < p.b) out.push({ ...p, a: b, from: sp.to, podcasts: (p.podcasts || 0) - pc1, big: (p.big || 0) - bg1 });
    }
    out.push({ ...sp, a, b, special: true });
    dayParts = out.sort((x, y) => x.a - y.a);
  }
  dayPartsByDay[wd] = dayParts;
  for (const [pi, part] of dayParts.entries()) {
    // передача с чередованием начинается ровно в срок: песни перед ней подгоняются, как перед фиксированным выпуском
    const endOnTime = dated?.endOnTime && wd === datedWeekday && part.b === DAY;
    const beforeSoundtrack = dayParts[pi + 1]?.soundtrack;
    const hard = endOnTime || dayParts[pi + 1]?.interleave || beforeSoundtrack ? part.b : Infinity;
    if (part.soundtrack) {
      if (t > part.a + 0.001) throw new Error(`An item overlaps Саундтрек! on weekday ${wd}: ${JSON.stringify(items.at(-1))}`);
      for (const [t, id] of soundtrack.cycle.albums[0].items) items.push({ t, id, type: "song", part: part.name });
      t = part.b;
      continue;
    }
    const list = [];
    for (let k = 0; k < (part.big || 0) && bigQ.length; k++) list.push(bigQ.shift());
    for (let k = 0; k < (part.podcasts || 0) - (part.big || 0) && shortQ.length; k++) list.push(shortQ.shift());
    // большой выпуск — в середине части, короткие — вокруг
    if (list.length > 1 && part.big) list.splice(Math.floor(list.length / 2), 0, list.shift());
    const len = part.b - part.a;
    let k = 0, since = 0, slot = 0;
    // part.interleave: выпуски передачи чередуются с песнями (блок, песня, блок, песня…); иначе все подряд в начале часа
    const progQ = part.program ? [part.program, ...(part.alsoPrograms || [])].flatMap(pg => progTracks.filter(x => x.program === pg)) : [];
    const opening = fixToday.find(f => f.dated && !f.done && f.at === part.a && f.at === t);
    if (opening) {
      opening.done = true;
      t = pushFix(items, opening, t, part, wd);
    }
    if (!part.interleave) for (const s of progQ.splice(0)) {
      items.push({ t, type: "song", id: s.id, part: part.name });
      lastPlayed.set(s.id, wd * DAY + t); t += s.duration + GAP;
    }
    let afterProg = false;
    // «Международный час» перед фиксированным: заранее подбираем цепочку песен на «чужих» языках (и позывной, если пора),
    // которая заканчивается ровно к сроку, — без инструменталов и без ru/es/it (правило Луиса, 2026-12-09)
    let plan = [];
    const planIntl = (t0, pend) => {
      const sep = (part.sepMin ?? 30) * 60;
      const cand0 = intlPool.filter(x => !x.days || x.days.includes(wd)), capped = cand0.filter(capOk);
      const cand = capped.length >= 6 ? capped : cand0; // лимит в день (rules.maxPerDay), если песен хватает
      const fresh = x => (wd * DAY + t0 - (lastPlayed.get(x.id) ?? -1e9)) >= sep;
      const order = cand.map(x => ({ x, r: rnd() })).sort((u, v) => (fresh(v.x) - fresh(u.x)) || (u.r - v.r)).map(u => u.x);
      const due = order.findIndex(x => x.intlOnly && fresh(x) && capOk(x) && dailyBoost(x) > 1); // песню только для этого часа, которая сегодня ещё не звучала, пробуем первой
      if (due > 0) order.unshift(...order.splice(due, 1));
      let best = null, steps = 0;
      const go = (tt, seq, used, spotDone, stale) => {
        if (++steps > 200000) return false;
        const r = pend.at - tt;
        if (r >= 0 && r < 15) { best = seq; return true; }
        if (r < 0 || seq.length > 8) return false;
        if (SP && !spotDone && tt >= nextSpot && seq.length && seq[seq.length - 1].type !== "spot") {
          const sp = SP.items[dayI % SP.items.length];
          return go(tt + sp.duration + GAP, [...seq, { type: "spot", p: sp }], used, true, stale);
        }
        for (const x of order) {
          if (used.has(x.id) || (!stale && !(fresh(x) && capOk(x))) || x.duration + GAP > r) continue;
          if (go(tt + x.duration + GAP, [...seq, { type: "song", p: x }], new Set([...used, x.id]), spotDone, stale)) return true;
        }
        return false;
      };
      if (!go(t0, [], new Set(), false, false)) { steps = 0; go(t0, [], new Set(), false, true); }
      return best;
    };
    while (t < part.b) {
      if (progQ.length && !afterProg) {
        const s = progQ.shift();
        items.push({ t, type: "song", id: s.id, part: part.name });
        lastPlayed.set(s.id, wd * DAY + t); t += s.duration + GAP; afterProg = true;
        continue;
      }
      const ab = abToday.find(b => !b.done && t >= b.at);
      if (ab) {
        ab.done = true;
        const ads = ab.ads.map((_, k) => ab.ads[(k + wd) % ab.ads.length]);
        ads.forEach((ad, k) => {
          items.push({ t, type: "spot", id: ad.id, part: part.name }); t += ad.duration + GAP;
          if (k === ads.length - 1 && !ab.songsAfterLast) return;
          for (let n = 0; n < (ab.songsBetween || 2); n++) {
            const abs = wd * DAY + t; NOW = t; ABS = abs;
            let c = ab.songs.filter(x => capOk(x) && (abs - (lastPlayed.get(x.id) ?? -1e9)) >= sepSec);
            if (!c.length) c = ab.songs.filter(capOk);
            if (!c.length) c = ab.songs;
            const sg = pickWeighted(c, x => 1 / (1 + 0.3 * (plays.get(x.id) || 0)));
            lastPlayed.set(sg.id, abs); plays.set(sg.id, (plays.get(sg.id) || 0) + 1);
            items.push({ t, type: "song", id: sg.id, part: part.name }); t += sg.duration + GAP;
          }
        });
        // позывной — не сразу после блока
        if (SP) nextSpot = Math.max(nextSpot, (Math.floor(t / (SP.everyMin * 60)) + 1) * SP.everyMin * 60);
        since = 0;
        continue;
      }
      // фиксированный выпуск начинается ровно в срок: перед ним ставим только то, что успевает закончиться
      const pend = fixToday.find(f => !f.done && f.at > t && (f.at <= part.b || f.dated));
      const remPend = pend ? pend.at - t : Infinity;
      const rem = Math.min(remPend, hard - t);
      const fx = fixToday.find(f => !f.done && t >= f.at) || (pend && remPend < 15 ? pend : null);
      if (fx) {
        fx.done = true;
        if (t < fx.at) t = fx.at; // ровно в срок: если чуть раньше — короткая пауза (до ~15 с)
        t = pushFix(items, fx, t, part, wd); since = 0;
        continue;
      }
      if (part.intl && intlPool.length && !plan.length && pend && remPend === rem && rem < 1500 && !pend.planTried) {
        pend.planTried = true;
        plan = planIntl(t, pend) || [];
        if (!plan.length) console.warn(`день ${wd}, «${part.name}»: не удалось подогнать песни к ${Math.floor(pend.at / 3600)}:${String(Math.floor(pend.at % 3600 / 60)).padStart(2, "0")}`);
      }
      if (plan.length) {
        const x = plan.shift();
        if (x.type === "spot") {
          dayI++;
          items.push({ t, type: "spot", id: x.p.id, part: part.name });
          t += x.p.duration + GAP;
          nextSpot = (Math.floor(t / (SP.everyMin * 60)) + 1) * SP.everyMin * 60;
          continue;
        }
        lastPlayed.set(x.p.id, wd * DAY + t); plays.set(x.p.id, (plays.get(x.p.id) || 0) + 1);
        recentWorlds.push(x.p.world); if (recentWorlds.length > 5) recentWorlds.shift();
        items.push({ t, type: "song", id: x.p.id, part: part.name });
        t += x.p.duration + GAP; since++; afterProg = false;
        continue;
      }
      // спот начала часа (S.hourSpots): первым после hh:00, между треками
      if (HS && !progQ.length && !afterProg && t >= nextHour) {
        // item.hours: [часы] — спот звучит только в эти часы; у каждой группы спотов своя очередь
        // (Луис, 2026-12-14: «Постановление номер один» — раз в два часа, в остальные часы — новогодний спот про кафе и рестораны)
        const hh = Math.floor(t / 3600) % 24;
        const hc = HS.items.filter(y => !y.hours || y.hours.includes(hh));
        const hk = hc.map(y => y.id).join("|");
        HS.q ??= {};
        const x = hc.length ? hc[(HS.q[hk] || 0) % hc.length] : null;
        if (!x) nextHour = (Math.floor(t / 3600) + 1) * 3600;
        else if (x.duration + GAP <= rem) {
          HS.q[hk] = (HS.q[hk] || 0) + 1;
          items.push({ t, type: "spot", id: x.id, part: part.name, hour: true });
          t += x.duration + GAP;
          // hourSpots.after: [{hour, id}] — в этот час сразу после спота звучит эта песня (позывной — уже после неё)
          const af = (HS.after || []).find(f => f.hour === Math.floor(t / 3600) % 24 && (!f.days || f.days.includes(wd)));
          const afs = af && music.find(m => m.id === af.id);
          if (afs) { items.push({ t, type: "song", id: afs.id, part: part.name }); lastPlayed.set(afs.id, wd * DAY + t); t += afs.duration + GAP; afterHourSong.add(afs.id); }
          nextHour = (Math.floor(t / 3600) + 1) * 3600;
          continue;
        }
      }
      const prevHour = items.length && items[items.length - 1].hour;
      // никогда не вплотную к другому спо́ту/рекламе: если рядом позывной или блок — ждём следующую песню
      const xk = afterProg ? -1 : XSL.findIndex((_, k) => t >= nextXs[k]);
      if (xk >= 0) {
        const X = XSL[xk], x = X.items[X.i % X.items.length];
        const end = t + x.duration + GAP, prev = items[items.length - 1];
        const near = (prev && prev.type === "spot") || (SP && end >= nextSpot) || abToday.some(b => !b.done && b.at <= end) || end > Math.min(remPend + t, hard);
        if (!near) {
          X.i++;
          items.push({ t, type: "spot", id: x.id, part: part.name });
          t = end;
          nextXs[xk] += X.everyMin * 60;
          continue;
        }
      }
      // позывной перед фиксированным временем — только если после него остаток всё ещё закрывается песнями
      const spotKeepsFix = r => { if (!(pend && remPend === r)) return true; const q = r - (S.spots.items[0].duration || 20) - GAP; return q >= 300 || q < 15 || pool.some(y => y.duration + GAP <= q && y.duration + GAP >= q - 15); };
      if (SP && !progQ.length && !afterProg && !prevHour && t >= nextSpot && (S.spots.items[0].duration || 20) + GAP <= rem && spotKeepsFix(rem)) { // позывной станции каждые N минут, между треками
        const night = part.instrumental >= (S.spots.calmFrom ?? 0.6);
        const set = night ? calmSpots : SP.items;
        const sp = set[(night ? calmI++ : dayI++) % set.length];
        items.push({ t, type: "spot", id: sp.id, part: part.name });
        t += sp.duration + GAP;
        nextSpot = (Math.floor(t / (SP.everyMin * 60)) + 1) * SP.everyMin * 60;
        continue;
      }
      const target = list.length ? part.a + len * (k + 0.5) / list.length : Infinity;
      const due = k < list.length && since >= minSongs && (t >= target - 120 || since >= maxSongs + 3);
      // выпуск не перекрывает фиксированное время: ждёт, пока оно пройдёт (и тогда может чуть дольше заходить в следующую часть)
      // и фиксированное время позже конца части тоже (длинный выпуск может до него дотянуться)
      const nextFix = pend || fixToday.filter(f => !f.done && f.at > t).sort((x, y) => x.at - y.at)[0];
      const crossesFix = nextFix && t + list[k]?.duration + GAP > nextFix.at;
      if (due && crossesFix) part.deferred = true;
      const podcastEnd = t + (list[k]?.duration ?? 0) + GAP;
      if (due && !crossesFix && (!beforeSoundtrack || podcastEnd <= hard) && t + list[k].duration <= part.b + (part.deferred ? 1200 : 300)) {
        const p = list[k++];
        if (p.splitSeq) {
          const rr = seenToday.has(p.id);
          for (const x of p.splitSeq) {
            items.push({ t, type: x.type, id: x.p.id, part: part.name, rerun: x.type === "podcast" && rr });
            if (x.type === "song") { lastPlayed.set(x.p.id, wd * DAY + t); plays.set(x.p.id, (plays.get(x.p.id) || 0) + 1); }
            t += x.p.duration + GAP;
          }
        } else {
          items.push({ t, type: "podcast", id: p.id, part: part.name, rerun: seenToday.has(p.id) });
          t += p.duration + GAP;
        }
        seenToday.add(p.id);
        since = 0;
        continue;
      }
      const abs = wd * DAY + t;
      // после блока передачи — всегда песня (не инструментал)
      let s = chooseSong(afterProg ? { ...part, instrumental: 0, pattern: null } : part, abs, slot++);
      const ft = !part.intl && ftToday.find(f => t >= f.a - 60 && t < f.b && f.q.length);
      if (ft && (!(beforeSoundtrack || (pend && remPend === rem)) || ft.q[0].duration + GAP <= rem) && !ft.prevFt && (!ft.spread || t >= ft.a + (ft.b - ft.a) * ft.done / ft.n - 60)) {
        const x = ft.q.shift(); ft.prevFt = true; ft.done++;
        lastPlayed.set(x.id, abs); plays.set(x.id, (plays.get(x.id) || 0) + 1);
        items.push({ t, type: "song", id: x.id, part: part.name });
        t += x.duration + GAP; since++; afterProg = false;
        continue;
      }
      if (ft) ft.prevFt = false;
      if (rem < 480) {
        // в «Международном часе» подгоняем только песнями на «чужих» языках: без инструменталов и без ru/es/it (правило Луиса)
        const fitPool = part.intl && intlPool.length ? intlPool.filter(x => !x.days || x.days.includes(wd)) : pool;
        // подгоняем последние песни перед выпуском: одна закрывает зазор, либо оставляет место ещё для одной
        const fresh = x => capOk(x) && (abs - (lastPlayed.get(x.id) ?? -1e9)) >= sepSec / 2;
        let fit = fitPool.filter(x => fresh(x) && x.duration + GAP <= rem && x.duration + GAP >= rem - 15);
        if (!fit.length) fit = fitPool.filter(x => capOk(x) && x.duration + GAP <= rem && x.duration + GAP >= rem - 15); // точно в срок важнее свежести
        // перед фиксированным: остаток после песни либо большой (ещё несколько песен), либо закрывается одной песней точно — иначе оно началось бы раньше
        const closes = r => !(pend && remPend === rem) || r >= 300 || fitPool.some(y => capOk(y) && y.duration + GAP <= r && y.duration + GAP >= r - 15);
        if (!fit.length) fit = fitPool.filter(x => fresh(x) && x.duration + GAP <= rem - 120 && closes(rem - x.duration - GAP));
        if (!fit.length && pend && remPend === rem) fit = fitPool.filter(x => fresh(x) && x.duration + GAP < rem - 15 && closes(rem - x.duration - GAP));
        if (!fit.length && pend && remPend === rem) fit = fitPool.filter(x => capOk(x) && x.duration + GAP < rem - 15 && closes(rem - x.duration - GAP));
        if (fit.length) s = pickWeighted(fit, x => moodW(part, x.mood) * (S.rules.varietyPower ? freshW(x) : 1));
        else if (s.duration + GAP <= rem - 90) { /* выбранная песня тоже подходит */ }
        else if (!(pend && remPend === rem)) break; // до передачи осталось меньше песни: она начнётся чуть раньше
        else { pend.done = true; if (pend.at - t <= 20) t = pend.at; t = pushFix(items, pend, t, part, wd); since = 0; continue; }
      }
      // S.trackIntros: [{track, spot}] — спот звучит прямо перед этим треком, где бы тот ни стоял (если помещается)
      const intro = (S.trackIntros || []).find(x => x.track === s.id);
      if (intro && intro.spot.duration + GAP + s.duration + GAP <= rem) { items.push({ t, type: "spot", id: intro.spot.id, part: part.name }); t += intro.spot.duration + GAP; }
      lastPlayed.set(s.id, abs); plays.set(s.id, (plays.get(s.id) || 0) + 1);
      recentWorlds.push(s.world); if (recentWorlds.length > 5) recentWorlds.shift();
      items.push({ t, type: "song", id: s.id, part: part.name });
      t += s.duration + GAP; since++; afterProg = false;
    }
    if (k < list.length) console.warn(`день ${wd}, «${part.name}»: не поместилось ${list.length - k} выпуск(ов)`);
  }
  days.push({ weekday: wd, items });
}

// S.music.swaps: разовая замена трека в готовой сетке, без пересчёта остального дня
// {day, at:"HH:MM", from:id, to:id}: первый from не раньше at; следующие элементы сдвигаются на разницу длительностей до ближайшего фиксированного/конца часа
for (const w of (S.music.swaps || [])) {
  const d = days.find(x => x.weekday === w.day); if (!d) continue;
  const at = hm(w.at), i = d.items.findIndex(x => x.t >= at && x.id === w.from);
  const to = music.find(x => x.id === w.to), fr = music.find(x => x.id === w.from);
  if (i < 0 || !to || !fr) { console.warn("swap не найден:", w.from, "→", w.to); continue; }
  d.items[i].id = to.id; pool.includes(to) || pool.push(to);
  const delta = to.duration - fr.duration;
  const stop = d.items.findIndex((x, k) => k > i && FIX.some(f => f.days.includes(w.day) && Math.abs(f.at - x.t) < 1));
  for (let k = i + 1; k < (stop < 0 ? d.items.length : stop); k++) d.items[k].t += delta;
}

// rules.closeGaps: N — пауза перед фиксированным элементом не длиннее N секунд (Luis, 2026-12-22: Fader Waves):
// одна из шести предыдущих песен меняется на чуть более длинную того же типа, песни после неё сдвигаются
if (S.rules.closeGaps) for (const d of days) {
  const I = d.items, dur = new Map(pool.map(x => [x.id, x])), ruled = new Set(TRULES.flatMap(r => r.ids));
  const len = x => (dur.get(x.id) || music.find(m => m.id === x.id))?.duration;
  for (let j = 1; j < I.length; j++) {
    const prev = I[j - 1], L = len(prev); if (prev.type !== "song" || !L) continue;
    const extra = I[j].t - prev.t - L - GAP0; if (extra + GAP0 <= S.rules.closeGaps) continue;
    let done = false;
    for (let k = j - 1; k >= Math.max(1, j - 6) && I[k].type === "song" && !done; k--) {
      const old = dur.get(I[k].id); if (!old || ruled.has(old.id) || FIX.some(f => (f.seq || []).some(q => q.p.id === old.id) && Math.abs(f.at + f.p.duration - I[k].t) < 1800 && I[k].t < f.at + f.p.duration)) continue;
      if (I.filter(x => x.id === old.id).length < 2) continue; // песня дня не пропадает
      const near = (id, min) => I.some((x, n) => n !== k && x.id === id && Math.abs(x.t - I[k].t) < min * 60);
      const c = pool.filter(x => x.voice === old.voice && !ruled.has(x.id) && x.duration > old.duration && x.duration - old.duration <= extra + .01
        && x.duration - old.duration >= extra + GAP0 - S.rules.closeGaps && !near(x.id, x.voice === "song" ? 45 : 60)
        && I.filter(y => y.id === x.id).length < (S.rules.maxPerDay || 99) && I[k - 1].id !== x.id);
      if (!c.length) continue;
      const to = c.sort((a, b) => I.filter(y => y.id === a.id).length - I.filter(y => y.id === b.id).length)[0], delta = to.duration - old.duration;
      I[k].id = to.id; for (let n = k + 1; n < j; n++) I[n].t += delta;
      done = true;
    }
    if (!done) console.warn(`closeGaps: день ${d.weekday}, ${clock(I[j].t)} — пауза ${Math.round(extra + GAP0)} с осталась`);
  }
}

// ---------- запись ----------
// если подкастов для части нет (пока не записаны), берём описание без них: descNoPodcasts
for (const p of parts) if (p.descNoPodcasts && !days.some(d => d.items.some(i => i.part === p.name && i.type === "podcast"))) p.desc = p.descNoPodcasts;
const used = new Set(days.flatMap(d => d.items.map(i => i.id)));
const library = {};
if (soundtrack) {
  for (const x of soundtrack.tracks) library[x.id] = {
    title: x.title, artist: x.artist, from: x.discNames?.[S.lang] || x.disc,
    voice: x.voice, duration: x.duration, src: x.src,
  };
}
for (const x of [...pool, ...intlPool, ...FIX.filter(f => f.type === "song").map(f => f.real || f.p), ...FIX.flatMap(f => (f.seq || []).filter(x => x.type === "song").map(x => x.p)), ...progTracks, ...music.filter(t => (S.specials || []).some(sp => (sp.tracks || []).includes(t.id)))]) if (used.has(x.id)) library[x.id] = { title: x.title, artist: x.artist, from: (x.discNames && x.discNames[S.lang]) || x.disc, voice: x.voice, duration: x.duration, src: x.src };
// речь в передачах (voice "talk") показывается как выпуск, а не как песня
for (const x of progTracks) if (x.voice === "talk" && library[x.id]) library[x.id] = { title: x.title, from: x.series, issue: x.issue, desc: x.desc, duration: x.duration, src: x.src };
for (const b of AB) for (const x of b.ads) if (used.has(x.id)) library[x.id] = { title: S.name, from: (b.label || S.strings.spot) + " · " + x.music, voice: "spot", duration: x.duration, src: x.src };
for (const b of AB) for (const x of b.songs) if (used.has(x.id) && !library[x.id]) library[x.id] = { title: x.title, artist: x.artist, from: (x.discNames && x.discNames[S.lang]) || x.disc, voice: x.voice, duration: x.duration, src: x.src };
for (const X of XSL) for (const x of X.items) if (used.has(x.id)) library[x.id] = { title: S.name, from: S.strings.spot + " · " + x.music, voice: "spot", duration: x.duration, src: x.src };
for (const id of afterHourSong) { const x = music.find(m => m.id === id); if (x && used.has(id) && !library[id]) library[id] = { title: x.title, artist: x.artist, from: (x.discNames && x.discNames[S.lang]) || x.disc, voice: x.voice, duration: x.duration, src: x.src }; }
for (const x of [...(S.trackIntros || []).map(i => i.spot), ...(S.programSpots || [])]) if (used.has(x.id)) library[x.id] = { title: S.name, from: S.strings.spot + " · " + x.music, voice: "spot", duration: x.duration, src: x.src };
if (HS) for (const x of HS.items) if (used.has(x.id)) library[x.id] = { title: S.name, from: S.strings.spot + " · " + x.music, voice: "spot", duration: x.duration, src: x.src };
if (SP) for (const x of SP.items) if (used.has(x.id)) library[x.id] = { title: S.name, from: S.strings.spot + " · " + x.music, voice: "spot", duration: x.duration, src: x.src };
for (const { p } of FIX.filter(f => f.type === "spot")) if (used.has(p.id)) library[p.id] = { title: p.title, from: S.name, voice: "spot", duration: p.duration, src: p.src };
for (const p of [...eps, ...FIX.filter(f => f.type === "podcast").map(f => f.real || f.p)]) if (used.has(p.id)) library[p.id] = { title: p.title, from: p.series, issue: p.issue, desc: p.desc, duration: p.duration, src: p.src };
for (const x of FIX.flatMap(f => (f.seq || []).filter(y => y.type === "podcast").map(y => y.p))) if (used.has(x.id)) library[x.id] = { title: x.title, from: x.series, issue: x.issue, desc: x.desc, duration: x.duration, src: x.src };
for (const e of eps) for (const { type, p: x } of e.splitSeq || []) if (used.has(x.id)) library[x.id] = type === "podcast"
  ? { title: x.title, from: x.series, issue: x.issue, desc: x.desc, duration: x.duration, src: x.src }
  : library[x.id] || { title: x.title, artist: x.artist, from: (x.discNames && x.discNames[S.lang]) || x.disc, voice: x.voice, duration: x.duration, src: x.src };
// créditos («Слова… · Музыка…») y recuadro «about» de una canción: el reproductor los muestra
// solo mientras suena, no en la grilla ni en «Далее» (Luis, 2026-12-18: «Ясная Матронушка»)
for (const x of music) if (library[x.id] && library[x.id].voice === x.voice && (x.credits || x.about)) {
  if (x.credits) library[x.id].credits = x.credits;
  if (x.about) library[x.id].about = x.about;
}

// переводы названий для станции (stations/<id>/translations.json): названия, исполнители, диски
// «ids»: título traducido por id de pista (Luis, 2026-12-15: instrumentales con nombre en español o ruso → italiano en Onda alla Fader),
// para no tocar canciones distintas que se llaman igual (p. ej. la canción «Aquella vez» de Corazonada).
const TRJ = fs.existsSync(`${dir}/translations.json`) ? JSON.parse(fs.readFileSync(`${dir}/translations.json`, "utf8")) : {};
const TR = TRJ.names || {}, TRID = TRJ.ids || {};
for (const [id, x] of Object.entries(library)) if (TRID[id]) x.title = TRID[id];
// «descs»: descripción por id (Luis, 2026-12-19: Fader Waves, la clase de inglés con descripción en inglés)
for (const [id, d] of Object.entries(TRJ.descs || {})) if (library[id]) library[id].desc = d;
for (const x of Object.values(library)) for (const k of ["title", "artist", "from", "issue"]) if (x[k] && TR[x[k]]) x[k] = TR[x[k]];
if (S.lang !== "ru") for (const x of Object.values(library)) for (const k of ["title", "artist", "from"]) if (x[k] && /[а-яё]/i.test(x[k])) console.warn(`без перевода (${k}): ${x[k]} → добавьте в ${dir}/translations.json`);

const out = {
  station: S.id, name: S.name, timezone: S.timezone,
  note: "Сгенерировано tools/build-schedule.mjs — не редактировать вручную",
  dayparts: parts.map(p => ({ from: p.from, to: p.to, name: p.name, desc: p.desc })),
  days: days.map(d => ({ weekday: d.weekday, ...(dayPartsByDay[d.weekday] !== parts ? { dayparts: dayPartsByDay[d.weekday].map(p => ({ from: p.from, to: p.to, name: p.name, desc: p.desc })) } : {}), items: d.items.map(i => i.hl ? [i.t, i.id, i.rerun ? 1 : 0, 1] : i.rerun ? [i.t, i.id, 1] : [i.t, i.id]) })),
  library,
  ...(soundtrack && { soundtrack: soundtrack.cycle }),
};
for (const spot of FIX.filter(f => f.type === "spot")) {
  for (const wd of spot.days) {
    if (dated && wd !== datedWeekday) continue; // в варианте на дату важен только этот день
    // spot.approx: N — достаточно попасть в ±N минут от времени (Луис, 2026-12-13: воскресный спот, «равномерно по дню», точная минута не важна)
    const tol = spot.approx ? spot.approx * 60 : 0;
    if (!days[wd].items.some(item => item.id === spot.id && Math.abs(item.t - spot.at) <= tol)) {
      throw new Error(`Спот ${spot.id} не запланирован в день ${wd} на ${clock(spot.at)}`);
    }
  }
}

if (dated) {
  const day = out.days[datedWeekday];
  process.stdout.write(JSON.stringify({
    day,
    library: Object.fromEntries(day.items.map(([, id]) => [id, library[id]])),
  }));
  process.exit(0);
}

if (S.datedOverrides) {
  out.datedDays = {};
  const previous = soundtrack && fs.existsSync(`${dir}/schedule.json`)
    ? JSON.parse(fs.readFileSync(`${dir}/schedule.json`, "utf8")) : null;
  for (const dayDate of Object.keys(S.datedOverrides)) {
    const historical = soundtrack && dayDate < soundtrack.cycle.startDate && previous?.datedDays?.[dayDate];
    const variant = historical ? { day: historical, library: previous.library }
      : JSON.parse(execFileSync(process.execPath, [process.argv[1], id, dayDate], { encoding: "utf8" }));
    out.datedDays[dayDate] = variant.day;
    for (const [id, item] of Object.entries(variant.library)) {
      if (!library[id]) library[id] = item;
    }
  }
}

fs.writeFileSync(`${dir}/schedule.json`, JSON.stringify(out) + "\n");

const W = S.strings.weekdays;
// подписи для schedule.md: strings.md в station.json (по умолчанию — по-русски)
const D = Object.assign({ title: "программа передач", library: "Фонотека станции", tracks: "треков", songs: "песен", instrumentals: "инструменталов", music: "музыки", podcasts: "подкастов", grid: "Сетка", time: "Время", show: "Передача", what: "Что звучит", h: "ч", min: "мин" }, S.strings.md || {});
const hhmm = m => Math.floor(m / 60) + " " + D.h + " " + Math.round(m % 60) + " " + D.min;
let md = `# ${S.name} — ${D.title}\n\n${S.tagline}. ${S.strings.timeNote}.\n\n`;
md += `${D.library}: ${pool.length} ${D.tracks} (${pool.filter(x => x.voice === "song").length} ${D.songs}, ${pool.filter(x => x.voice === "instrumental").length} ${D.instrumentals}), ${hhmm(pool.reduce((a, x) => a + x.duration, 0) / 60)} ${D.music}; ${D.podcasts}: ${eps.length}.\n\n`;
md += `## ${D.grid}\n\n| ${D.time} | ${D.show} | ${D.what} |\n|---|---|---|\n`;
for (const p of parts) md += `| ${p.from}–${p.to} | **${p.name}** | ${p.desc} |\n`;
for (const d of [1, 2, 3, 4, 5, 6, 0].map(i => days[i])) {
  md += `\n## ${W[d.weekday]}\n`;
  let cur = "";
  for (const i of d.items) {
    if (i.part !== cur) { cur = i.part; md += `\n**${cur}**\n\n`; }
    if (soundtrack && i.part === soundtrack.part.name) {
      if (i.t === soundtrack.cycle.start) md += `- ${soundtrack.part.from}–${soundtrack.part.to} · ${soundtrack.part.desc}\n`;
      continue;
    }
    const x = library[i.id];
    if (i.type === "spot") { md += `- ${clock(i.t)} 📻 _${x.from}_\n`; continue; }
    md += i.type === "podcast"
      ? `- ${clock(i.t)} 🎙 **${x.from || S.strings.podcast}: «${x.title}»**${i.rerun ? " (" + S.strings.rerun + ")" : ""} (${mmss(x.duration)})\n`
      : `- ${clock(i.t)} ${x.voice === "song" ? "♪" : "𝄞"} ${x.title}${x.artist ? " — " + x.artist : ""} · _${x.from}_ (${mmss(x.duration)})\n`;
  }
}
fs.writeFileSync(`${dir}/schedule.md`, md);

const songs = days[1].items.filter(i => i.type === "song").length;
console.log(`позывных в понедельник: ${days[1].items.filter(i => i.type === "spot").length}`);
console.log(`фонотека: ${pool.length}, подкасты: ${eps.length} (больших ${bigEps.length}/${bigSlots} мест, коротких ${shortEps.length}${S.podcasts.repeatShort ? "×2" : ""}/${shortSlots} мест)`);
console.log(`в понедельник: ${songs} треков, ${days[1].items.filter(i => i.type === "podcast").length} подкастов; использовано разных треков за неделю: ${[...used].filter(x => library[x] && library[x].voice && library[x].voice !== "spot").length}`);
