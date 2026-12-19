/* Fader Waves: bloque fijado («canción de la semana») con su propio reproductor.
 * La canción y la radio nunca suenan a la vez: al darle play a la canción se pausa la radio
 * (con el mismo botón ▶ Listen de la radio), y si la radio vuelve a sonar se pausa la canción.
 * data-until="AAAA-MM-DD": el bloque se muestra hasta ese día inclusive (hora de Moscú). */
(function () {
  for (const box of document.querySelectorAll(".fw-pin")) {
    const until = box.dataset.until;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Moscow" }).format(new Date());
    if (until && today > until) { box.remove(); continue; }
    const audio = box.querySelector("audio"), btn = box.querySelector(".fw-pin-play");
    const bar = box.querySelector(".fw-pin-bar div"), cur = box.querySelector(".cur"), dur = box.querySelector(".dur");
    const track = box.querySelector(".fw-pin-bar");
    const radioBtn = document.getElementById("play");
    const radioOn = () => document.body.classList.contains("on");
    const fmt = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    const paint = () => {
      const playing = !audio.paused;
      btn.textContent = playing ? "❚❚" : "▶";
      btn.setAttribute("aria-label", playing ? "Pause the song" : "Play the song");
      box.classList.toggle("playing", playing);
    };
    btn.addEventListener("click", () => {
      if (audio.paused) {
        if (radioOn() && radioBtn) radioBtn.click(); // primero callamos la radio
        audio.play().catch(() => {});
      } else audio.pause();
    });
    audio.addEventListener("play", paint);
    audio.addEventListener("pause", paint);
    audio.addEventListener("ended", () => { audio.currentTime = 0; paint(); });
    audio.addEventListener("loadedmetadata", () => { dur.textContent = fmt(audio.duration); });
    audio.addEventListener("timeupdate", () => {
      cur.textContent = fmt(audio.currentTime);
      if (audio.duration) bar.style.width = (100 * audio.currentTime / audio.duration) + "%";
    });
    track.addEventListener("click", e => {
      if (!audio.duration) return;
      const r = track.getBoundingClientRect();
      audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * audio.duration;
    });
    // si la radio vuelve a sonar (▶ Listen), la canción se pausa
    new MutationObserver(() => { if (radioOn() && !audio.paused) audio.pause(); })
      .observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }
})();
