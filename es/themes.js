(() => {
  const storageKey = "rf-es-theme";
  const themes = new Set(["romantico", "mendocino", "ruso", "europeo", "tanguero"]);
  const page = document.documentElement;

  try {
    const savedTheme = localStorage.getItem(storageKey);
    if (themes.has(savedTheme)) page.dataset.radioTheme = savedTheme;
  } catch {
    // The theme picker still works when storage is disabled.
  }

  document.addEventListener("DOMContentLoaded", () => {
    const picker = document.querySelector("#radio-theme");
    picker.value = page.dataset.radioTheme;
    picker.addEventListener("change", () => {
      if (!themes.has(picker.value)) return;
      page.dataset.radioTheme = picker.value;
      try {
        localStorage.setItem(storageKey, picker.value);
      } catch {
        // Keep the theme active for this visit.
      }
    });
  });
})();
