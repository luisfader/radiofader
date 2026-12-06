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
    const { year, month, day } = localParts(timestamp);
    const date = Date.UTC(year, month - 1, day);
    const midnight = localMidnight(date);
    const slot = Math.floor((timestamp - midnight) / HOUR);
    const order = shuffle(date);

    // In autumn the day has 25 hours. Use a scene different from the one just shown.
    if (slot === gallery.length) return order[1];

    // Avoid showing the same scene twice across midnight, even on a clock-change weekend.
    const yesterday = date - DAY;
    const previousSlots = (midnight - localMidnight(yesterday)) / HOUR;
    const previousLast = shuffle(yesterday)[previousSlots > gallery.length ? 1 : previousSlots - 1];
    if (order[0] === previousLast) [order[0], order[1]] = [order[1], order[0]];
    return order[slot];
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
