// Оформление «Волн любви»: Наталья, Синея, Вердеград, Лисёнок (выбор запоминается).
(() => {
  const page = document.documentElement;
  const storageKey = "rf-onde-theme";
  const themes = new Set(["natalya", "sineya", "verdegrad", "lisyonok"]);
  try {
    const saved = localStorage.getItem(storageKey);
    if (themes.has(saved)) page.dataset.radioTheme = saved;
  } catch {}
  document.addEventListener("DOMContentLoaded", () => {
    const picker = document.querySelector("#radio-theme");
    picker.value = page.dataset.radioTheme;
    picker.addEventListener("change", () => {
      if (!themes.has(picker.value)) return;
      page.dataset.radioTheme = picker.value;
      try { localStorage.setItem(storageKey, picker.value); } catch {}
    });
  });
})();
