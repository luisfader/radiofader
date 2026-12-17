/* Посты радио: карточки в странице и окно для чтения поверх плеера.
 * Эфир не прерывается: окно — это <dialog> на той же странице, аудио продолжает играть.
 * Использование: <section class="rf-posts" data-posts="posts/index.json"></section>
 * + <script defer src="../player/posts.js"></script>
 * Ссылка вида #post-<id> открывает пост сразу. */
(() => {
  const box = document.querySelector("[data-posts]");
  if (!box) return;
  const lang = (document.documentElement.lang || "ru").slice(0, 2);
  const T = {
    ru: { head: "Посты радио", read: "Читать", close: "Закрыть", onair: "В эфире", err: "Не удалось загрузить пост." },
    es: { head: "Notas de la radio", read: "Leer", close: "Cerrar", onair: "Al aire", err: "No se pudo cargar la nota." },
    it: { head: "Post della radio", read: "Leggi", close: "Chiudi", onair: "In onda", err: "Impossibile caricare il post." },
  }[lang] || { head: "Posts", read: "Read", close: "Close", onair: "On air", err: "Could not load the post." };

  const index = new URL(box.dataset.posts, location.href);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmtDate = d => {
    try { return new Date(d + "T12:00:00").toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" }); }
    catch { return d; }
  };

  const dialog = document.createElement("dialog");
  dialog.className = "rf-post-dialog";
  dialog.innerHTML =
    '<div class="rf-post-bar"><span class="rf-post-live"><span class="rf-post-dot"></span><span class="rf-post-now"></span></span>' +
    '<form method="dialog"><button type="submit" class="rf-post-close">×</button></form></div>' +
    '<article class="rf-post-body"></article>';
  const body = dialog.querySelector(".rf-post-body");
  const nowEl = dialog.querySelector(".rf-post-now");
  dialog.querySelector(".rf-post-close").setAttribute("aria-label", T.close);
  document.body.append(dialog);

  // Что сейчас в эфире — чтобы было видно, что передача продолжается.
  const title = document.getElementById("title");
  const syncNow = () => {
    const t = title?.textContent.trim();
    nowEl.textContent = t ? `${T.onair}: ${t}` : T.onair;
    dialog.classList.toggle("is-on", document.body.classList.contains("on"));
  };
  if (title) new MutationObserver(() => dialog.open && syncNow()).observe(title, { childList: true, characterData: true, subtree: true });

  let posts = [], opener = null;

  async function open(post, from) {
    opener = from || null;
    body.innerHTML = (post.img ? `<img class="rf-post-cover" src="${esc(new URL(post.img, index).href)}" alt="">` : "") +
      `<p class="rf-post-date">${esc(fmtDate(post.date))}</p><h2>${esc(post.emoji || "")} ${esc(post.title)}</h2><div class="rf-post-text"></div>`;
    dialog.setAttribute("aria-label", post.title);
    syncNow();
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
    if (location.hash !== "#post-" + post.id) history.replaceState(null, "", "#post-" + post.id);
    const text = body.querySelector(".rf-post-text");
    try {
      const r = await fetch(new URL(post.file, index), { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      const html = await r.text();
      // Относительные ссылки и картинки поста — относительно папки постов.
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      tpl.content.querySelectorAll("[href],[src]").forEach(el => {
        for (const a of ["href", "src"]) {
          const v = el.getAttribute(a);
          if (v && !/^(#|[a-z]+:)/i.test(v)) el.setAttribute(a, new URL(v, index).href);
        }
        if (el.tagName === "A") { el.target = "_blank"; el.rel = "noopener"; }
      });
      text.replaceChildren(tpl.content);
    } catch {
      text.textContent = T.err;
    }
  }

  dialog.addEventListener("click", e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => {
    if (location.hash.startsWith("#post-")) history.replaceState(null, "", location.pathname + location.search);
    opener?.focus({ preventScroll: true });
    opener = null;
  });

  box.addEventListener("click", e => {
    const a = e.target.closest("a[data-post]");
    if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const p = posts.find(x => x.id === a.dataset.post);
    if (p) open(p, a);
  });

  const fromHash = () => {
    const id = location.hash.startsWith("#post-") ? location.hash.slice(6) : "";
    const p = id && posts.find(x => x.id === id);
    if (p) open(p);
  };
  addEventListener("hashchange", fromHash);

  fetch(index, { cache: "no-cache" }).then(r => r.json()).then(data => {
    posts = (data.posts || []).filter(p => p.id && p.file && p.title);
    if (!posts.length) return;
    box.innerHTML = `<h3>${esc(T.head)}</h3><ul class="rf-post-list">` + posts.map(p =>
      `<li><a href="#post-${esc(p.id)}" data-post="${esc(p.id)}">` +
      (p.img ? `<img src="${esc(new URL(p.img, index).href)}" alt="" loading="lazy" decoding="async">` : "") +
      `<span class="rf-post-card"><small>${esc(fmtDate(p.date))}</small><b>${esc(p.emoji || "")} ${esc(p.title)}</b>` +
      (p.lead ? `<span>${esc(p.lead)}</span>` : "") + `<em>${esc(T.read)} →</em></span></a></li>`).join("") + "</ul>";
    box.hidden = false;
    fromHash();
  }).catch(() => {});
})();
