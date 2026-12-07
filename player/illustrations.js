export function rotateIllustrations(timeZone, scenes) {
  const illustration = document.querySelector(".studio-art");
  const studio = { src: illustration.getAttribute("src"), alt: illustration.alt };
  const gallery = [studio, ...scenes];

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

  function shuffle(calendarDate) {
    const order = [...gallery];
    let seed = Math.imul(calendarDate / DAY, 0x9e3779b1);
    for (let index = order.length - 1; index > 0; index--) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const swap = (seed >>> 0) % (index + 1);
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return order;
  }

  function pick(timestamp) {
    if (gallery.length === 1) return studio;
    if (gallery.length === 2) return gallery[Math.floor(timestamp / HOUR) & 1];

    const { year, month, day } = localParts(timestamp);
    const date = Date.UTC(year, month - 1, day);
    const midnight = localMidnight(date);
    const slot = Math.floor((timestamp - midnight) / HOUR);
    const order = shuffle(date);
    const index = slot % order.length;
    const lastSlot = (localMidnight(date + DAY) - midnight) / HOUR - 1;
    const lastIndex = lastSlot % order.length;

    // Keep the last scene independent of the swap used to start the day.
    if (slot === lastSlot && lastIndex === 0) return order[1];

    const yesterday = date - DAY;
    const previousSlot = (midnight - localMidnight(yesterday)) / HOUR - 1;
    const previousIndex = previousSlot % order.length || 1;
    const previousLast = shuffle(yesterday)[previousIndex];
    if (order[0] === previousLast) {
      const swap = lastIndex === 1 ? 2 : 1;
      [order[0], order[swap]] = [order[swap], order[0]];
    }
    return order[index];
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
    timer = setTimeout(update, HOUR - now % HOUR);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
  update();
}
