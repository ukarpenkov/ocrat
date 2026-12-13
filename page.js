const choice = document.querySelector(".choice");
const selector = choice.querySelector(".switch");
document.querySelector("#install h2").after(selector.cloneNode(true));
document.querySelectorAll("#install h3").forEach(title => title.hidden = true);

function selectOS(os) {
  document.querySelectorAll("[data-os]").forEach(button => {
    button.setAttribute("aria-pressed", String(button.dataset.os === os));
  });
  document.querySelectorAll("[data-build]").forEach(section => {
    section.hidden = section.dataset.build !== os;
  });
}

const platform = navigator.userAgentData?.platform || navigator.platform;
const windows = /^Win/i.test(platform);
// iPadOS can report MacIntel in desktop mode.
const mac = /^Mac/i.test(platform) && navigator.maxTouchPoints < 2;
choice.querySelector("p").hidden = mac || windows;
choice.hidden = false;
selectOS(windows ? "win" : "mac");
document.querySelectorAll("[data-os]").forEach(button => {
  button.addEventListener("click", () => selectOS(button.dataset.os));
});

const status = document.querySelector("#status");
let timer;
function enableCopy(id, text, message) {
  const button = document.querySelector(id);
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = message;
      clearTimeout(timer);
      timer = setTimeout(() => status.textContent = "", 2200);
    } catch {
      window.prompt("Скопируйте вручную", text);
    }
  });
}
enableCopy("#share", new URL("./", location.href).href, "Ссылка скопирована");
enableCopy("#sample", document.querySelector(".result p").innerText, "Текст скопирован");
