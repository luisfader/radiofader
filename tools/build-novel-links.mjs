#!/usr/bin/env node
// Arma catalog/novel-links.json: qué tema (por id o por título) sale de qué novela, con los
// enlaces de lectura en litmir en cada idioma. Lo usa player/novel-links.js en todas las radios.
//   node tools/build-novel-links.mjs <carpeta de un clon de luisfader/litmir>
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const litmir = process.argv[2];
if (!litmir) { console.error("uso: node tools/build-novel-links.mjs <carpeta de litmir>"); process.exit(1); }

const read = f => JSON.parse(fs.readFileSync(f, "utf8"));
const { worlds } = read(path.join(root, "catalog/novels.json"));
const lit = read(path.join(litmir, "novels/catalog.json"));
const bySlug = Object.fromEntries((lit.novels || lit).map(n => [n.slug, n]));
const tracks = [...read(path.join(root, "catalog/music.json")).tracks];
const extra = read(path.join(root, "catalog/extra.json"));
for (const t of extra.tracks || []) if (!tracks.some(x => x.id === t.id)) tracks.push(t);

// mismo criterio en player/novel-links.js
const norm = s => String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/ё/g, "е")
  .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const novels = {};
for (const [world, w] of Object.entries(worlds)) {
  const n = bySlug[w.novel];
  if (!n) throw new Error(`${world}: la novela ${w.novel} no está en litmir`);
  const editions = { [n.lang]: { slug: n.slug, title: n.title } };
  for (const [lang, slug] of Object.entries(n.translations || {})) {
    const t = bySlug[slug];
    if (t && !t.hidden) editions[lang] = { slug, title: t.title };
  }
  novels[world] = { emoji: w.emoji || "📖", lang: n.lang, editions, ...(w.music ? { music: w.music } : {}) };
}

const ids = {}, titles = {}, clash = new Set();
for (const t of tracks) {
  if (!novels[t.world] || t.voice === "spot") continue;
  ids[t.id] = t.world;
  const k = norm(t.title);
  if (!k) continue;
  if (titles[k] && titles[k] !== t.world) clash.add(k);
  titles[k] = t.world;
}
for (const k of clash) delete titles[k];

const out = { _doc: "Generado por tools/build-novel-links.mjs a partir de catalog/novels.json: no editar a mano.", novels, ids, titles };
fs.writeFileSync(path.join(root, "catalog/novel-links.json"), JSON.stringify(out) + "\n");
console.log(`${Object.keys(novels).length} novelas, ${Object.keys(ids).length} temas, ${Object.keys(titles).length} títulos` + (clash.size ? `, ${clash.size} títulos repetidos descartados` : ""));
