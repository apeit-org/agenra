document.body.dataset.siteCursor = "enabled";

const gameFrame = document.querySelector(".game-frame");
const fullscreenToggle = document.getElementById("fullscreen-toggle");
const fullscreenExit = document.getElementById("fullscreen-exit");
const siteCursor = document.querySelector(".site-cursor");
const siteCursorShadow = document.querySelector(".site-cursor-shadow");

function setCursorVisible(visible) {
  siteCursor?.classList.toggle("is-active", visible);
  siteCursorShadow?.classList.toggle("is-active", visible);
}

function updateCursorPosition(x, y) {
  document.documentElement.style.setProperty("--cursor-x", `${x}px`);
  document.documentElement.style.setProperty("--cursor-y", `${y}px`);
}

function syncFullscreenUi() {
  const active = document.fullscreenElement === gameFrame;
  gameFrame?.classList.toggle("is-fullscreen", active);
  fullscreenToggle?.classList.toggle("is-hidden", active);
  fullscreenExit?.classList.toggle("is-hidden", !active);

  if (active && gameFrame) {
    gameFrame.append(siteCursorShadow, siteCursor);
  } else {
    document.body.prepend(siteCursorShadow, siteCursor);
  }
}

window.addEventListener("mousemove", (event) => {
  updateCursorPosition(event.clientX, event.clientY);
  setCursorVisible(true);
});

window.addEventListener("mousedown", () => {
  document.body.classList.add("cursor-pressed");
  setCursorVisible(true);
});

window.addEventListener("mouseup", () => {
  document.body.classList.remove("cursor-pressed");
  setCursorVisible(true);
});

window.addEventListener("mouseleave", () => {
  document.body.classList.remove("cursor-pressed");
  setCursorVisible(false);
});

fullscreenToggle?.addEventListener("click", async () => {
  if (!gameFrame || document.fullscreenElement === gameFrame) {
    return;
  }

  await gameFrame.requestFullscreen?.();
});

fullscreenExit?.addEventListener("click", async () => {
  if (document.fullscreenElement) {
    await document.exitFullscreen?.();
  }
});

document.addEventListener("fullscreenchange", syncFullscreenUi);
syncFullscreenUi();
