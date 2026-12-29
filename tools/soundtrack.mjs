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
  const playable = tracks.filter(track => track.duration > 0 && !track.program && !track.intlOnly &&
    !(config.excludeTracks || []).includes(track.id));
  const albumsInOrder = station.soundtrackAlbums || config.albums;
  const albumTracks = albumsInOrder.map(key => {
    const album = playable.filter(track => track.id.startsWith(key + "-"));
    if (!album.length) throw new Error(`Missing soundtrack album ${key}`);
    return album;
  });
  const supplements = station.soundtrackAlbums
    ? albumTracks.flat().filter(track => !station.music.excludeTracks?.includes(track.id))
    : playable;
  const used = new Map();

  // Find a close fit using complete tracks, favoring music from the same world.
  function fit(candidates, limit, score = () => 0) {
    const options = Array(limit + 1).fill(null);
    options[0] = { score: 0, tracks: [] };
    for (const track of candidates) {
      const duration = cost(track);
      const weight = score(track);
      for (let time = limit; time >= duration; time--) {
        const previous = options[time - duration];
        if (previous && (!options[time] || previous.score + weight > options[time].score)) {
          options[time] = { score: previous.score + weight, tracks: [...previous.tracks, track] };
        }
      }
    }
    const finish = options.findLastIndex(Boolean);
    const nearby = options.slice(Math.max(0, finish - 5), finish + 1);
    return nearby.reduce((a, b) => b && (!a || b.score >= a.score) ? b : a, null).tracks;
  }

  function episode(album, reverse, preferred = new Set()) {
    const ordered = reverse ? [...album].reverse() : album;
    let left = length;
    let selected;
    if (station.soundtrackAlbums && ordered.reduce((total, track) => total + cost(track), 0) > length) {
      selected = fit(ordered, length, track => Number(preferred.has(track.id)));
      left -= selected.reduce((total, track) => total + cost(track), 0);
    } else {
      selected = ordered.filter(track => {
        if (cost(track) > left) return false;
        left -= cost(track);
        return true;
      });
    }
    if (reverse) selected.reverse();

    const inAlbum = new Set(album.map(track => track.id));
    const world = album[0].world;
    const moods = new Set(album.map(track => track.mood));
    const additions = supplements.filter(track => !inAlbum.has(track.id) &&
      (station.soundtrackAlbums || track.world === world || (track.voice === "instrumental" && moods.has(track.mood))));
    let filler = fit(additions, left, track => track.world === world ? cost(track) :
      station.soundtrackAlbums && track.voice === "instrumental" && moods.has(track.mood) ? 1 : 0);
    // Avoid ending the hour with silence: allow any instrumental, and in an alternate episode
    // give up one track that already aired in the main one.
    const spent = list => list.reduce((total, track) => total + cost(track), 0);
    if (!station.soundtrackAlbums && left - spent(filler) > 30) {
      const wider = supplements.filter(track => !inAlbum.has(track.id) && (track.world === world || track.voice === "instrumental"));
      const refill = () => fit(wider, left, track => track.world === world ? cost(track) : moods.has(track.mood) ? 1 : 0);
      filler = refill();
      const repeated = selected.findIndex(track => reverse && !preferred.has(track.id));
      if (left - spent(filler) > 30 && repeated >= 0) {
        left += cost(selected[repeated]);
        selected.splice(repeated, 1);
        filler = refill();
      }
    }
    let time = start;
    return [...selected, ...filler].map(track => {
      used.set(track.id, track);
      const item = [time, track.id];
      time += track.duration + config.gapSec;
      return item;
    });
  }

  const albums = albumTracks.map(album => {
    const main = episode(album, false);
    const aired = new Set(main.map(([, id]) => id));
    const omitted = new Set(album.filter(track => !aired.has(track.id)).map(track => track.id));
    const alternate = omitted.size ? episode(album, true, omitted) : null;
    const title = album[0].discNames?.[station.lang] || album[0].disc;
    return { title, items: main, ...(alternate && { alternate }) };
  });

  return {
    tracks: [...used.values()],
    part: { days, from: config.from, to: config.to, name: config.name, desc: station.soundtrack, soundtrack: true },
    cycle: { startDate: config.startDate, start, end, name: config.name, albums },
  };
}
