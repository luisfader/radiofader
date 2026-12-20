import { rotateIllustrations } from "../player/illustrations.js?v=20261220-tracks";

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
  },
  // Luis, 2026-12-20: estas cuatro salen SOLO durante «Tradición» (18:00), una por tonada.
  {
    "src": "./art/tradicion-asado.webp",
    "alt": "Dos parejas comparten un asado en el campo al atardecer, con mate y vino tinto.",
    "tracks": ["tango-tradicion-ay-mendoza"]
  },
  {
    "src": "./art/tradicion-fogon.webp",
    "alt": "Fogón bajo las estrellas: un guitarrero canta y sus amigos lo acompañan con palmas y mate.",
    "tracks": ["tango-tradicion-la-sangre-tiene-un-rio", "tango-tradicion-corazon-de-hojalata"]
  },
  {
    "src": "./art/tradicion-pena.webp",
    "alt": "Una peña folklórica: empanadas y vino en la mesa, y un conjunto de guitarras en el escenario.",
    "tracks": ["tango-tradicion-zorito-zorito"]
  },
  {
    "src": "./art/tradicion-patio.webp",
    "alt": "En un patio de adobe, dos mujeres bailan con pañuelo mientras los amigos las acompañan con palmas.",
    "tracks": ["tango-tradicion-las-dos-reinas"]
  }
], { minutes: 15 });
