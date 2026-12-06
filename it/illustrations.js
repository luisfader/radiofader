(() => {
  const illustration = document.querySelector(".studio-art");
  const studio = { src: illustration.getAttribute("src"), alt: illustration.alt };
  const gallery = [
    studio,
    { src: "art/venezia-01.webp", alt: "Natalia veneziana sul balcone di un palazzo, con la maschera d’argento e Rialto sullo sfondo." },
    { src: "art/venezia-02.webp", alt: "Alessio e Laura studiano una vecchia mappa veneziana durante la cena." },
    { src: "art/venezia-03.webp", alt: "Luca e Natalia veneziana conversano accanto a un ponte al crepuscolo." },
    { src: "art/venezia-04.webp", alt: "Alessio e Laura attraversano un canale in gondola all’alba." },
    { src: "art/citta-01.webp", alt: "Franco e Chiara camminano sotto lo stesso ombrello in una strada bagnata dalla pioggia." },
    { src: "art/citta-02.webp", alt: "Chiara trova un biglietto tra le pagine di un libro." },
    { src: "art/citta-03.webp", alt: "Franco aspetta il tram in una strada silenziosa all’alba." },
    { src: "art/citta-04.webp", alt: "Carlotta ascolta in una sala di lettura, con il suo libro rosso accanto." },
    { src: "art/onde-01.webp", alt: "Natalia di Onde d’amore posa vicino alla finestra, con la volpe accanto." },
    { src: "art/onde-02.webp", alt: "Natalia suona il pianoforte in un caffè d’inizio Novecento." },
    { src: "art/onde-03.webp", alt: "Natalia scrive una lettera d’amore alla luce di una lampada." },
    { src: "art/onde-04.webp", alt: "Natalia passeggia tra le rose al tramonto con la sua volpe." },
    { src: "art/presentimento-01.webp", alt: "Natalia suona il violoncello nel cortile della fortezza turchese." },
    { src: "art/presentimento-02.webp", alt: "Natalia attraversa il cortile abitato di Nostra Utopia." },
    { src: "art/presentimento-03.webp", alt: "Natalia osserva l’aurora dalle mura della fortezza." },
    { src: "art/presentimento-04.webp", alt: "Natalia prova al violoncello accanto alla finestra ad arco." },
    { src: "art/mistero-01.webp", alt: "Alicia tiene una lanterna mentre il treno emerge dalla nebbia." },
    { src: "art/mistero-02.webp", alt: "Alicia osserva il suo orologio da tasca in una carrozza del treno." },
    { src: "art/mistero-03.webp", alt: "Irina studia la macchina dei sogni nel suo laboratorio." },
    { src: "art/mistero-04.webp", alt: "Irina rilegge gli appunti mentre frammenti di un sogno si riflettono alla finestra." },
    { src: "art/laguna-01.webp", alt: "Natalia veneziana solleva la maschera in un cortile illuminato dalle lanterne." },
    { src: "art/laguna-02.webp", alt: "Laura e Luca guardano il canale da un approdo veneziano." },
    { src: "art/laguna-03.webp", alt: "Carlotta legge dal suo libro rosso al microfono, davanti alla laguna." },
  ];

  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const romeClock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome",
    year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", hourCycle: "h23",
  });

  function romeParts(timestamp) {
    return Object.fromEntries(romeClock.formatToParts(timestamp).map(({ type, value }) => [type, Number(value)]));
  }

  function romeMidnight(calendarDate) {
    // At 00:00 UTC, Rome is still on the same UTC offset as at local midnight.
    return calendarDate - romeParts(calendarDate).hour * HOUR;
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
    const { year, month, day } = romeParts(timestamp);
    const date = Date.UTC(year, month - 1, day);
    const midnight = romeMidnight(date);
    const slot = Math.floor((timestamp - midnight) / HOUR);
    const order = shuffle(date);

    // In autumn the day has 25 hours. Use a scene different from the one just shown.
    if (slot === gallery.length) return order[1];

    // Avoid showing the same scene twice across midnight, even on a clock-change weekend.
    const yesterday = date - DAY;
    const previousSlots = (midnight - romeMidnight(yesterday)) / HOUR;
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
})();
