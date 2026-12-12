import fs from "node:fs";

const seconds = value => {
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 3600 + minutes * 60;
};
const days = [0, 1, 2, 3, 4, 5, 6];

export function buildSoundtrack(station, tracks, date) {
  if (!station.soundtrack) return null;
  const config = JSON.parse(fs.readFileSync("stations/soundtrack.json", "utf8"));
  if (date && date < config.startDate) return null;

  const start = seconds(config.from), end = seconds(config.to), length = end - start;
  const cost = track => Math.ceil(track.duration + config.gapSec);
  const playable = tracks.filter(track => track.duration > 0 && !track.program && !track.intlOnly);
  const used = new Map();

  function episode(album, reverse) {
    const ordered = reverse ? [...album].reverse() : album;
    const selected = [];
    let left = length;
    for (const track of ordered) {
      if (cost(track) > left) continue;
      selected.push(track);
      left -= cost(track);
    }
    if (reverse) selected.reverse();

    const inAlbum = new Set(album.map(track => track.id));
    const world = album[0].world;
    const moods = new Set(album.map(track => track.mood));
    const additions = playable.filter(track => !inAlbum.has(track.id) &&
      (track.world === world || (track.voice === "instrumental" && moods.has(track.mood))));
    // Find a close fit using complete tracks, favoring music from the same world.
    const options = Array(left + 1).fill(null);
    options[0] = { score: 0, tracks: [] };
    for (const track of additions) {
      const duration = cost(track);
      const score = track.world === world ? duration : 0;
      for (let time = left; time >= duration; time--) {
        const previous = options[time - duration];
        if (previous && (!options[time] || previous.score + score > options[time].score)) {
          options[time] = { score: previous.score + score, tracks: [...previous.tracks, track] };
        }
      }
    }
    const finish = options.findLastIndex(Boolean);
    const nearby = options.slice(Math.max(0, finish - 5), finish + 1);
    const best = nearby.reduce((a, b) => b && (!a || b.score >= a.score) ? b : a, null);
    let time = start;
    return [...selected, ...best.tracks].map(track => {
      used.set(track.id, track);
      const item = [time, track.id];
      time += track.duration + config.gapSec;
      return item;
    });
  }

  const albums = config.albums.map(key => {
    const album = playable.filter(track => track.id.startsWith(key + "-"));
    if (!album.length) throw new Error(`Missing soundtrack album ${key}`);
    const main = episode(album, false);
    const alternate = album.reduce((total, track) => total + cost(track), 0) > length
      ? episode(album, true) : null;
    const title = album[0].discNames?.[station.lang] || album[0].disc;
    return { title, items: main, ...(alternate && { alternate }) };
  });

  return {
    tracks: [...used.values()],
    part: { days, from: config.from, to: config.to, name: config.name, desc: station.soundtrack, soundtrack: true },
    cycle: { startDate: config.startDate, start, end, name: config.name, albums },
  };
}
