import("../player/illustrations.js?v=15min").then(({ rotateIllustrations }) => {
  const posters = Array.from(document.querySelectorAll(".poster-gallery img"));
  // La primera locandina ya es la imagen principal que incorpora el rotador.
  const scenes = posters.slice(1).map(poster => ({
    src: poster.getAttribute("src"),
    alt: poster.alt,
  }));
  rotateIllustrations("Europe/Rome", scenes, { minutes: 15 });
});
