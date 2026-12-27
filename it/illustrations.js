import("../player/illustrations.js?v=15min").then(({ rotateIllustrations }) => {
  const posters = Array.from(document.querySelectorAll(".poster-gallery img"));
  // La primera locandina ya es la imagen principal que incorpora el rotador.
  const scenes = posters.slice(1).filter(poster => !poster.hasAttribute("data-maschera-promo")).map(poster => ({
    src: poster.getAttribute("src"),
    alt: poster.alt,
  }));
  scenes.push(
    { src: "../art/natalia-veneziana-radio/01.webp", alt: "Natalia veneziana legge Maschera di Venezia alla finestra di un palazzo veneziano e ascolta Radio Fader in cuffia." },
    { src: "../art/natalia-veneziana-radio/02.webp", alt: "Natalia veneziana legge Maschera di Venezia su una terrazza sul canale e ascolta Radio Fader in cuffia." },
    { src: "../art/natalia-veneziana-radio/03.webp", alt: "Natalia veneziana legge Maschera di Venezia in un'antica biblioteca e ascolta Radio Fader in cuffia." },
    { src: "../art/natalia-veneziana-radio/04.webp", alt: "Natalia veneziana legge Maschera di Venezia in un caffè accanto alla finestra bagnata dalla pioggia e ascolta Radio Fader in cuffia." },
    { src: "../art/natalia-veneziana-radio/05.webp", alt: "Natalia veneziana legge Maschera di Venezia su un balcone al chiaro di luna e ascolta Radio Fader in cuffia." },
  );
  // Locandina del nuovo programma: al minuto 00 e 30 di ogni ora.
  const promo = posters.find(poster => poster.hasAttribute("data-maschera-promo"));
  if (promo) scenes.push({ src: promo.getAttribute("src"), alt: promo.alt, at: Array.from({ length: 48 }, (_, slot) => String(Math.floor(slot / 2)).padStart(2, "0") + (slot % 2 ? ":30" : ":00")) });
  rotateIllustrations("Europe/Rome", scenes, { minutes: 15 });
});
