/* Radio Fader — ilustraciones de la estación.
 * Cambian cada 15 minutos por defecto, según la hora de la estación.
 * Opciones por escena:
 *   at: ["19:30", "22:00"]  → sale SOLO en esos turnos (no entra en la rotación normal).
 *   tracks: ["es-new-lucecita"] → sale mientras suena ese tema (manda sobre todo lo demás).
 *     Una escena con tracks y sin at sale SOLO con esos temas (no entra en la rotación normal).
 * player.js avisa qué suena con el evento "radiofader:track" (y window.RadioFaderTrack).
 */
export function rotateIllustrations(timeZone, scenes, { minutes = 15 } = {}) {
  const illustration = document.querySelector(".studio-art");
  const studio = { src: illustration.getAttribute("src"), alt: illustration.alt };
  const all = [studio, ...scenes];
  const gallery = all.filter(scene => !scene.at && !scene.tracks);
  const pinned = new Map();
  for (const scene of all) for (const at of scene.at || []) {
    const [h, m] = at.split(":").map(Number);
    pinned.set(Math.floor((h * 60 + m) / minutes), scene);
  }

  const SLOT = minutes * 60 * 1000;
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const stationClock = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", hourCycle: "h23",
  });

  function localParts(timestamp) {
    return Object.fromEntries(stationClock.formatToParts(timestamp).map(({ type, value }) => [type, Number(value)]));
  }

  function localMidnight(calendarDate) {
    // These station zones use whole-hour offsets at midnight.
    const { year, month, day, hour } = localParts(calendarDate);
    const localClock = Date.UTC(year, month - 1, day, hour);
    return calendarDate - (localClock - calendarDate);
  }

  function shuffle(seedBase) {
    const order = [...gallery];
    let seed = Math.imul(seedBase, 0x9e3779b1) || 1;
    for (let index = order.length - 1; index > 0; index--) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const swap = (seed >>> 0) % (index + 1);
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return order;
  }

  // La secuencia de un día: barajadas seguidas, sin repetir imagen en la unión.
  const days = new Map();
  function sequence(date, depth = 0) {
    if (days.has(date)) return days.get(date);
    const midnight = localMidnight(date);
    const slots = Math.round((localMidnight(date + DAY) - midnight) / SLOT);
    const before = depth < 1 ? sequence(date - DAY, depth + 1).list : [];
    let previous = before[before.length - 1];
    const list = [];
    for (let round = 0; list.length < slots; round++) {
      const order = shuffle(date / DAY * 16 + round);
      if (order.length > 1 && order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
      list.push(...order);
      previous = order[order.length - 1];
    }
    list.length = slots;
    for (const [slot, scene] of pinned) if (slot < slots) list[slot] = scene;
    const result = { midnight, list };
    if (depth === 0) days.set(date, result);
    return result;
  }

  let track = window.RadioFaderTrack;

  function pick(timestamp) {
    const byTrack = scenes.find(scene => scene.tracks && scene.tracks.includes(track));
    if (byTrack) return byTrack;
    if (gallery.length === 1 && !pinned.size) return studio;
    const { year, month, day } = localParts(timestamp);
    const date = Date.UTC(year, month - 1, day);
    const { midnight, list } = sequence(date);
    const slot = Math.min(list.length - 1, Math.floor((timestamp - midnight) / SLOT));
    return list[slot];
  }

  let timer;
  let requested;

  function update() {
    clearTimeout(timer);
    const now = Date.now();
    const scene = pick(now);
    if (scene !== requested) {
      requested = scene;
      const next = new Image();
      next.onload = () => {
        if (scene === requested) {
          illustration.alt = scene.alt;
          illustration.src = scene.src;
        }
      };
      next.onerror = () => {
        if (scene === requested) {
          illustration.alt = studio.alt;
          illustration.src = studio.src;
        }
      };
      next.src = scene.src;
    }
    timer = setTimeout(update, SLOT - now % SLOT + 50);
  }

  document.addEventListener("radiofader:track", event => {
    track = event.detail.id;
    update();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
  update();
}
