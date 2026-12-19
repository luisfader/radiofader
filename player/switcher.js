// «Cambiar de radio»: botoncito junto al nombre que abre la lista de emisoras.
// Para sumar una emisora, agregar una línea a STATIONS.
(function () {
  const here = document.currentScript ? document.currentScript.src : location.href;
  const STATIONS = [
    { id: "ru", path: "../ru/", name: "Radio Fader", note: "по-русски" },
    { id: "es", path: "../es/", name: "Radio Fader", note: "en español" },
    { id: "it", path: "../it/", name: "Onda alla Fader", note: "in italiano" },
    { id: "onde", path: "../onde/", name: "Волны любви", note: "музыка романа" },
    { id: "faderok", path: "../faderok/", name: "Faderok", note: "только рок" },
    { id: "tango", path: "../tango/", name: "Radio Tango", note: "solo tango" },
    { id: "en", path: "../en/", name: "Fader Waves", note: "in English" },
    // radio aparte (repo luisfader31/luisfadermusica): link absoluto y nota en el idioma de la página
    { id: "instrumental", href: "https://luisfader31.github.io/luisfadermusica/", name: "Radio Fader · instrumental",
      note: { ru: "инструментал", es: "instrumental", it: "strumentale", en: "instrumental" } },
    // radio aparte (repo luisfader31/romantika)
    { id: "romantika", href: "https://luisfader31.github.io/romantika/", name: "Luz romántica",
      note: { ru: "романтика", es: "romántica", it: "romantica", en: "romantic" } },
  ];
  const LABEL = { ru: "Сменить радио", es: "Cambiar de radio", it: "Cambia radio", en: "Change station" };
  const lang = (document.documentElement.lang || "es").slice(0, 2);
  const m = (document.body.dataset.station || "").match(/stations\/([^/]+)/);
  const current = m ? m[1] : null;
  const logo = document.querySelector(".logo");
  if (!logo) return;

  const css = document.createElement("style");
  css.textContent = `
.rf-switch{position:relative;margin-left:6px}
.rf-switch>button{font:inherit;font-size:12px;line-height:1;padding:6px 10px;border-radius:999px;border:1px solid var(--line,#2a2f4d);background:rgba(255,255,255,.06);color:var(--ink,#f3f1ea);cursor:pointer;white-space:nowrap}
.rf-switch>button:hover,.rf-switch>button[aria-expanded=true]{background:rgba(255,255,255,.14)}
.rf-switch ul{position:absolute;z-index:50;top:calc(100% + 6px);left:0;min-width:220px;margin:0;padding:6px;list-style:none;background:var(--card,#171b31);border:1px solid var(--line,#2a2f4d);border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.45)}
.rf-switch ul[hidden]{display:none}
.rf-switch a{display:block;white-space:nowrap;padding:8px 10px;border-radius:8px;color:var(--ink,#f3f1ea);text-decoration:none;font-size:15px}
.rf-switch a:hover{background:rgba(255,255,255,.08)}
.rf-switch a small{color:var(--muted,#a9a8b8);margin-left:6px}
.rf-switch a[aria-current]{color:var(--accent2,#45c7c0);pointer-events:none}
@media (max-width:600px){.rf-switch ul{left:auto;right:0;max-width:calc(100vw - 24px)}}`;
  document.head.appendChild(css);

  const box = document.createElement("div");
  box.className = "rf-switch";
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "📻 " + (LABEL[lang] || LABEL.es);
  btn.setAttribute("aria-haspopup", "true");
  btn.setAttribute("aria-expanded", "false");
  const list = document.createElement("ul");
  list.hidden = true;
  // primero, volver al portal con todas las radios
  const HOME = { ru: "Все радио", es: "Todas las radios", it: "Tutte le radio", en: "All stations" };
  const hli = document.createElement("li");
  const ha = document.createElement("a");
  ha.href = new URL("../", here).href;
  ha.textContent = "🏠 " + (HOME[lang] || HOME.es);
  hli.appendChild(ha);
  list.appendChild(hli);
  for (const s of STATIONS) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = s.href || new URL(s.path, here).href;
    a.textContent = s.name;
    const small = document.createElement("small");
    small.textContent = typeof s.note === "string" ? s.note : (s.note[lang] || s.note.es);
    a.appendChild(small);
    if (s.id === current) a.setAttribute("aria-current", "page");
    li.appendChild(a);
    list.appendChild(li);
  }
  const toggle = open => { list.hidden = !open; btn.setAttribute("aria-expanded", String(open)); };
  btn.addEventListener("click", e => { e.stopPropagation(); toggle(list.hidden); });
  document.addEventListener("click", e => { if (!box.contains(e.target)) toggle(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") toggle(false); });
  box.append(btn, list);
  logo.appendChild(box);
})();
