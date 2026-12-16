/* Radio Fader — «Эта музыка из романа…»: cuando suena música de una novela de Robert Fader,
 * debajo del reproductor aparece un recuadro con los enlaces a esa novela (litmir, otros idiomas
 * y la música completa). Los datos salen de catalog/novel-links.json (tools/build-novel-links.mjs).
 *
 * Sirve para todas las radios, también las de otros repos (se carga con la URL absoluta):
 *   - Radio Fader / Radio Fader II: escucha el evento «radiofader:track» (id del tema).
 *   - Otras radios: <script src="https://luisfader.github.io/radiofader/player/novel-links.js"
 *       data-title="#song" data-after=".controls" defer></script>
 *     mira el texto del título que suena y lo busca por nombre.
 * El idioma es el de <html lang>, y el recuadro se rehace si la página lo cambia.
 */
(function () {
  const me = document.currentScript;
  if (!me || window.RadioFaderNovelLinks) return;
  window.RadioFaderNovelLinks = true;
  const cfg = me.dataset;
  const DATA = new URL("../catalog/novel-links.json?v=" + (cfg.v || "1"), me.src).href;
  const LITMIR = "https://luisfader.github.io/litmir/#/";

  const T = {
    ru: { head: "📚 Эта музыка — из романа", read: "📖 Читать роман", music: "🎧 Вся музыка романа", also: "🌍 Роман на других языках:" },
    es: { head: "📚 Esta música es de la novela", read: "📖 Leer la novela", music: "🎧 Toda la música de la novela", also: "🌍 La novela en otros idiomas:" },
    it: { head: "📚 Questa musica viene dal romanzo", read: "📖 Leggi il romanzo", music: "🎧 Tutta la musica del romanzo", also: "🌍 Il romanzo in altre lingue:" },
    en: { head: "📚 This music is from the novel", read: "📖 Read the novel", music: "🎧 All the music from the novel", also: "🌍 The novel in other languages:" },
  };
  const FLAG = { ru: "🇷🇺", es: "🇪🇸", it: "🇮🇹", en: "🇬🇧", fr: "🇫🇷", de: "🇩🇪", pt: "🇵🇹", sr: "🇷🇸", cs: "🇨🇿", pl: "🇵🇱", tr: "🇹🇷", vec: "🦁", eo: "💚" };
  const SHOWN = ["ru", "es", "it", "en"]; // idiomas que se ofrecen como «otros idiomas»

  const norm = s => String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/ё/g, "е")
    .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const lang = () => (document.documentElement.lang || "ru").slice(0, 2).toLowerCase();

  const css = document.createElement("style");
  css.textContent = `
.rf-novel{margin:14px 0 4px;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,200,120,.35);
  background:linear-gradient(135deg,rgba(255,190,110,.13),rgba(255,120,170,.10));color:inherit;font-size:.95em;line-height:1.35;text-align:left;
  animation:rf-novel-in .4s ease}
.rf-novel[hidden]{display:none}
.rf-novel-h{font-size:.85em;opacity:.8;letter-spacing:.02em}
.rf-novel-t{font-weight:700;font-size:1.12em;margin:3px 0 9px}
.rf-novel-links{display:flex;flex-wrap:wrap;gap:8px}
.rf-novel a{color:inherit;text-decoration:none}
.rf-novel-links a{display:inline-block;padding:6px 11px;border-radius:999px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22);font-weight:600}
.rf-novel-links a:hover,.rf-novel-links a:focus-visible{background:rgba(255,255,255,.24)}
.rf-novel-alt{margin-top:9px;font-size:.85em;opacity:.9}
.rf-novel-alt a{margin-right:10px;text-decoration:underline;text-underline-offset:2px}
@keyframes rf-novel-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}`;
  document.head.appendChild(css);

  let D = null, cur = null, box = null;
  fetch(DATA, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => { D = j; render(); }).catch(() => {});

  function worldOf(c) {
    if (!D || !c) return null;
    if (c.id && D.ids[c.id]) return D.ids[c.id];
    if (c.title) return D.titles[norm(c.title)] || null;
    return null;
  }

  function place() {
    if (box && box.isConnected) return box;
    box = document.createElement("aside");
    box.className = "rf-novel";
    box.hidden = true;
    box.setAttribute("aria-live", "polite");
    const after = document.querySelector(cfg.after || ".onair .controls") || document.querySelector(".now");
    if (after) after.insertAdjacentElement("afterend", box);
    else document.body.appendChild(box);
    return box;
  }

  function render() {
    const b = place(), w = worldOf(cur), n = w && D.novels[w];
    if (!n) { b.hidden = true; b.innerHTML = ""; return; }
    const L = lang(), S = T[L] || T.en;
    const main = n.editions[L] ? L : n.lang, ed = n.editions[main];
    const others = SHOWN.filter(l => l !== main && n.editions[l]);
    b.innerHTML =
      `<div class="rf-novel-h">${esc(S.head)}</div>` +
      `<div class="rf-novel-t">${n.emoji} «${esc(ed.title)}»</div>` +
      `<div class="rf-novel-links"><a href="${LITMIR + encodeURIComponent(ed.slug)}" target="_blank" rel="noopener">${esc(S.read)}</a>` +
      (n.music ? `<a href="${esc(n.music)}" target="_blank" rel="noopener">${esc(S.music)}</a>` : "") + `</div>` +
      (others.length ? `<div class="rf-novel-alt">${esc(S.also)} ` + others.map(l =>
        `<a href="${LITMIR + encodeURIComponent(n.editions[l].slug)}" target="_blank" rel="noopener" lang="${l}">${FLAG[l] || ""} ${esc(n.editions[l].title)}</a>`).join("") + `</div>` : "");
    b.hidden = false;
  }

  // Radio Fader y Radio Fader II: el reproductor avisa qué tema suena
  document.addEventListener("radiofader:track", e => { cur = { id: e.detail && e.detail.id }; render(); });
  if (window.RadioFaderTrack) cur = { id: window.RadioFaderTrack };

  // Otras radios: miramos el título que se muestra
  if (cfg.title) {
    const watch = () => {
      const el = document.querySelector(cfg.title);
      if (!el) return setTimeout(watch, 500);
      const upd = () => { const t = el.textContent.trim(); if (!cur || cur.title !== t) { cur = { title: t }; render(); } };
      new MutationObserver(upd).observe(el, { childList: true, characterData: true, subtree: true });
      upd();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();
  }

  // la página cambió de idioma
  new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
