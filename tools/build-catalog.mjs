#!/usr/bin/env node
/*
 * Строит общий каталог радио (catalog/music.json и catalog/podcasts.json)
 * из двух источников, которые уже ведёт Луис:
 *   1) luisfadermusica/data.js  — все саундтреки (название, длительность, настроение, голос/инструментал)
 *   2) litmir/index.html        — константа PODCASTS («Страницы в эфире», «Pagine in onda», …)
 *
 * Использование:
 *   node tools/build-catalog.mjs <путь к luisfadermusica/data.js> <путь к litmir/index.html> [папка с клонами репозиториев]
 * Без аргументов файлы скачиваются с luisfader.github.io.
 * Если указана папка с клонами (git clone --filter=blob:none --no-checkout …), скрипт проверяет,
 * что каждый MP3 действительно лежит в своём репозитории.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";

const BASE = "https://luisfader.github.io/";
const [dataArg, litmirArg, clonesDir] = process.argv.slice(2);

async function load(arg, url) {
  if (arg) return fs.readFileSync(arg, "utf8");
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " → " + r.status);
  return r.text();
}

const sec = d => { const p = String(d || "0:00").split(":").map(Number); return p.reduce((a, b) => a * 60 + b, 0); };

// ---------- музыка ----------
const dataJs = await load(dataArg, BASE + "luisfadermusica/data.js");
const ctx = { window: {} };
vm.runInNewContext(dataJs, ctx);
const P = ctx.window.PORTAL;

const music = [];
const seen = new Set();
for (const w of P.worlds) {
  // Альбомы радиостанций («radio»: "ru" | "es" | "it") собраны из треков, которые уже есть
  // в catalog/extra.json. В каталог их не берём, иначе у этих треков сменятся id и мир.
  if (w.radio) continue;
  w.discs.forEach((disc, di) => {
    (disc.tracks || []).forEach((t, i) => {
      if (!t.src || seen.has(t.src)) return;
      seen.add(t.src);
      const slug = t.src.replace(/^.*\//, "").replace(/\.mp3$/i, "");
      music.push({
        id: `${w.id}-${di + 1}-${slug}`,
        title: t.t,
        alt: t.o || undefined,            // название на другом языке, если есть
        artist: t.v || undefined,         // исполнитель/персонаж, если указан
        world: w.id,
        worldTitle: w.title,
        disc: (disc.name && (disc.name.ru || disc.name.es)) || w.title,
        discNames: disc.name && typeof disc.name === "object" ? disc.name : undefined,
        worldLang: w.lang,
        voice: (disc.voice || "")[i] === "S" ? "song" : "instrumental",
        mood: (disc.mood || "")[i] || "E", // A любовь, L дождь, F борьба, M тайна, E надежда
        duration: sec(t.d),
        src: t.src.startsWith("http") ? t.src : BASE + "luisfadermusica/" + t.src.replace(/^\.?\//, ""),
      });
    });
  });
}

// ---------- дополнительные треки (загружены прямо в радио: catalog/extra.json) ----------
let blocked = [], extra = {};
if (fs.existsSync("catalog/extra.json")) {
  extra = JSON.parse(fs.readFileSync("catalog/extra.json", "utf8"));
  for (const x of extra.tracks) if (!seen.has(x.src)) { seen.add(x.src); music.push(x); }
  blocked = extra.blocked || [];
}
// catalog/extra.json → blocked: песни, которые Луис запретил везде (по id или названию, без учёта регистра)
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const isBlocked = t => blocked.some(b => b.id === t.id || (b.title && norm(b.title) === norm(t.title)));
for (let i = music.length - 1; i >= 0; i--) if (isBlocked(music[i])) music.splice(i, 1);
// catalog/extra.json → intlOnly: [{id, title, why}] — песни, которые звучат ТОЛЬКО в «Международном часе» (по решению Луиса)
for (const t of music) if ((extra.intlOnly || []).some(x => x.id === t.id)) t.intlOnly = true;
// catalog/extra.json → trackLang: {id: язык} — песня не на языке своего мира (например, сербская песня в русском романе)
for (const t of music) if ((extra.trackLang || {})[t.id]) t.worldLang = extra.trackLang[t.id];

// ---------- подкасты ----------
const litmir = await load(litmirArg, BASE + "litmir/index.html");
const a = litmir.indexOf("const PODCASTS = ");
const b = litmir.indexOf("\n};", a);
if (a < 0 || b < 0) throw new Error("PODCASTS не найден в litmir/index.html");
const PODCASTS = vm.runInNewContext("(" + litmir.slice(a + "const PODCASTS = ".length, b + 2) + ")");
const podcasts = [];
for (const [lang, sec_] of Object.entries(PODCASTS)) {
  for (const it of sec_.items) {
    const file = it.file.replace(/\?.*$/, "");
    podcasts.push({
      id: file.replace(/^.*\//, "").replace(/\.mp3$/, ""),
      lang,
      series: (it.issue || "").split(" · ")[0] || sec_.title,
      title: it.name.replace(/[«»]/g, "").trim(),
      issue: it.issue,
      novel: it.novel,
      duration: sec(it.duration),
      desc: it.desc,
      credit: it.credit,
      src: /^https?:/.test(it.file) ? it.file : BASE + "podcasts/" + it.file, // file puede ser una URL completa (2026-12-20: audio en radiofader/audio/podcasts)
    });
  }
}

// ---------- проверка по клонам ----------
if (clonesDir) {
  const trees = new Map();
  const tree = repo => {
    if (!trees.has(repo)) {
      let set = new Set();
      try { set = new Set(execFileSync("git", ["-C", path.join(clonesDir, repo), "ls-tree", "-r", "--name-only", "HEAD"], { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n")); } catch {}
      trees.set(repo, set);
    }
    return trees.get(repo);
  };
  let missing = 0;
  for (const x of [...music, ...podcasts]) {
    const rel = x.src.replace(/^https:\/\/[^/]+\.github\.io\//, "").replace(/\?.*$/, ""); // cualquier dueño (2026-12-20: audio en robertfader4-pixel/radiofader-*)
    const [repo, ...rest] = rel.split("/");
    if (!tree(repo).has(decodeURIComponent(rest.join("/")))) { missing++; x.missing = true; console.warn("нет файла:", rel); }
  }
  console.log("проверено, отсутствуют:", missing);
}

fs.mkdirSync("catalog", { recursive: true });
const stamp = new Date().toISOString().slice(0, 10);
fs.writeFileSync("catalog/music.json", JSON.stringify({ generated: stamp, source: "luisfadermusica/data.js", tracks: music.filter(x => !x.missing) }, null, 1) + "\n");
fs.writeFileSync("catalog/podcasts.json", JSON.stringify({ generated: stamp, source: "litmir/index.html (PODCASTS)", episodes: podcasts.filter(x => !x.missing) }, null, 1) + "\n");
console.log(`музыка: ${music.length} треков, подкасты: ${podcasts.length} выпусков`);
