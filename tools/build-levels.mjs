// Volumen parejo de una emisora: node tools/build-levels.mjs it   (necesita ffmpeg y red)
// Mide (LUFS) los audios de stations/<id>/schedule.json → library que falten en stations/<id>/levels.json.
// player.js lee ese archivo y baja, solo en esa radio, lo que pasa de target; los MP3 originales no se tocan.
//   lufs:  { "<src>": medida }
//   files: { "<src>": { src: copia más fuerte del mismo audio, lufs } } — para lo que quedaba demasiado bajo,
//          porque el reproductor puede bajar el volumen pero no subirlo.
// Un audio que todavía no está medido suena sin ajuste.
import fs from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
const run = promisify(execFile), id = process.argv[2];
if (!id) throw new Error("uso: node tools/build-levels.mjs <estación>");
const file = `stations/${id}/levels.json`;
const L = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { target: -16, lufs: {}, files: {} };
const { library } = JSON.parse(fs.readFileSync(`stations/${id}/schedule.json`, "utf8"));
const srcs = [...new Set(Object.values(library).map(x => x.src).filter(Boolean))];
const todo = srcs.filter(s => !(s in L.lufs));
console.log(`${srcs.length} audios, ${todo.length} sin medir`);
async function worker() {
  for (let s; (s = todo.shift());) {
    try {
      const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", s, "-map", "0:a:0", "-af", "ebur128", "-f", "null", "-"], { maxBuffer: 1 << 28 });
      const m = stderr.slice(stderr.lastIndexOf("Summary")).match(/I:\s+(-?[\d.]+) LUFS/);
      if (!m) throw new Error("sin medida");
      L.lufs[s] = +m[1];
      if (L.lufs[s] < L.target - 4) console.log("muy bajo", m[1], s);
    } catch (e) { console.log("no se pudo medir", s, e.message.split("\n")[0]); }
  }
}
await Promise.all([1, 2, 3, 4].map(worker));
const sorted = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
fs.writeFileSync(file, JSON.stringify({ ...L, lufs: sorted(L.lufs), files: sorted(L.files) }, null, 1) + "\n");
