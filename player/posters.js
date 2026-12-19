(() => {
  const gallery = document.querySelector(".poster-gallery");
  const dialog = document.createElement("dialog");
  if (!gallery || typeof dialog.showModal !== "function") return;

  const closeLabels = { es: "Cerrar afiche", it: "Chiudi locandina", en: "Close poster", ru: "Закрыть афишу" };
  const closeLabel = closeLabels[document.documentElement.lang] || "Close poster";
  dialog.className = "poster-dialog";
  dialog.innerHTML = '<form method="dialog"><button type="submit" autofocus>×</button></form><img alt="">';
  const image = dialog.querySelector("img");
  dialog.querySelector("button").setAttribute("aria-label", closeLabel);
  document.body.append(dialog);

  let opener;
  gallery.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    const thumbnail = link.querySelector("img");
    if (!thumbnail) return;
    event.preventDefault();
    opener = link;
    dialog.setAttribute("aria-label", thumbnail.alt);
    image.alt = thumbnail.alt;
    image.src = link.href;
    dialog.showModal();
  });

  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    image.removeAttribute("src");
    opener?.focus({ preventScroll: true });
    opener = null;
  });
})();
