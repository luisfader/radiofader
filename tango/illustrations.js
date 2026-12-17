import { rotateIllustrations } from "../player/illustrations.js";

// Nátasha siempre es espectadora; nunca baila.
rotateIllustrations("Europe/Moscow", [
  {
    "src": "./art/natasha-milonga.webp",
    "alt": "Nátasha observa la milonga desde su mesa, sin bailar."
  },
  {
    "src": "./art/alicia-bandoneon.webp",
    "alt": "Alicia escucha el bandoneón en un antiguo salón junto a la estación."
  },
  {
    "src": "./art/roberto-arrabal.webp",
    "alt": "Roberto frente a un café de tango al anochecer."
  },
  {
    "src": "./art/natalia-fader-cafe.webp",
    "alt": "Natalia Fader escucha tangos junto a la ventana de un café mendocino."
  },
  {
    "src": "./art/natalia-madrilena-vinilos.webp",
    "alt": "Natalia madrileña elige un disco de tango junto al tocadiscos."
  }
], { minutes: 15 });
