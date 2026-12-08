const themeButton = document.querySelector("#theme");
let changed = false;

function apply(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeButton.setAttribute("aria-pressed", String(dark));
  themeButton.setAttribute("aria-label", dark ? "Тёмная тема" : "Светлая тема");
}

export async function loadTheme() {
  const saved = await Neutralino.storage.getData("theme").catch(() => null);
  if (!changed && saved === "dark") apply(saved);
}

export function bindTheme() {
  themeButton.addEventListener("click", () => {
    changed = true;
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    apply(next);
    if (!window.NL_PORT) return;
    Neutralino.storage.setData("theme", next).catch(() => {});
  });
}
