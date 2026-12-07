import("../player/illustrations.js").then(({ rotateIllustrations }) => {
  rotateIllustrations("Europe/Rome", [
    { src: "../it/art/onde-02.webp", alt: "Natalia suona il pianoforte in un caffè d’inizio Novecento." },
    { src: "../it/art/onde-03.webp", alt: "Natalia scrive una lettera d’amore alla luce di una lampada." },
    { src: "../it/art/onde-04.webp", alt: "Natalia passeggia tra le rose al tramonto con la sua volpe." },
  ]);
});
