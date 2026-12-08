import { fail, message } from "./errors.js";
import { IMAGE_EXTENSIONS, assertDecodable, isImageFile, readClipboardImage, readImageFile } from "./images.js";
import { recognizeFile, startAdapterEvents } from "./ocr.js";
import { bindTheme, loadTheme } from "./theme.js";
import { withTempImage } from "./temp.js";

const drop = document.querySelector("#drop");
const preview = document.querySelector("#preview");
const placeholder = document.querySelector("#placeholder");
const recognize = document.querySelector("#recognize");
const result = document.querySelector("#result");
const copy = document.querySelector("#copy");
const errorBox = document.querySelector("#error");

let source = null;
let imageRequest = 0;
let previewUrl = "";
let pasteLock = false;
let working = false;

function showError(error) {
  errorBox.textContent = message(error);
}

function clearError() {
  errorBox.textContent = "";
}

function syncCopy() {
  copy.disabled = result.value.length === 0;
}

function selectedResultText() {
  const start = result.selectionStart;
  const end = result.selectionEnd;
  if (start == null || end == null || start === end) return "";
  return result.value.slice(start, end);
}

async function writeClipboard(text) {
  try {
    await Neutralino.clipboard.writeText(text);
  } catch {
    showError(fail("copy-failed"));
  }
}

function plainCommand(event, code) {
  return (event.metaKey || event.ctrlKey)
    && !event.altKey
    && !event.shiftKey
    && !event.isComposing
    && event.code === code;
}

function installMacEditMenu() {
  if (window.NL_OS !== "Darwin") return;
  // WKWebView receives Cmd+C only when the menu bar owns that shortcut.
  // Paste is intentionally absent: Cmd+V still inserts a screenshot.
  Neutralino.window.setMainMenu([
    {
      text: "OCRat",
      menuItems: [
        { id: "hide", text: "Скрыть OCRat", action: "hide:", shortcut: "h" },
        { id: "hideOthers", text: "Скрыть остальные", action: "hideOtherApplications:" },
        { id: "showAll", text: "Показать все", action: "unhideAllApplications:" },
        { text: "-" },
        { id: "quit", text: "Завершить OCRat", action: "terminate:", shortcut: "q" }
      ]
    },
    {
      text: "Правка",
      menuItems: [
        { id: "undo", text: "Отменить", action: "undo:", shortcut: "z" },
        { id: "redo", text: "Повторить", action: "redo:", shortcut: "Z" },
        { text: "-" },
        { id: "cut", text: "Вырезать", action: "cut:", shortcut: "x" },
        { id: "copy", text: "Копировать", action: "copy:", shortcut: "c" },
        { id: "selectAll", text: "Выделить всё", action: "selectAll:", shortcut: "a" }
      ]
    }
  ]).catch(() => {});
}

async function loadImage(read) {
  const request = ++imageRequest;
  try {
    const image = await read();
    if (!image || request !== imageRequest) return;
    await assertDecodable(image);
    if (request !== imageRequest) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    preview.src = previewUrl = URL.createObjectURL(image);
    source = image;
    preview.hidden = false;
    placeholder.hidden = true;
    recognize.disabled = working;
    clearError();
  } catch (error) {
    if (request === imageRequest) showError(error);
  }
}

async function openFile() {
  let paths;
  try {
    paths = await Neutralino.os.showOpenDialog("Выберите изображение", {
      filters: [
        { name: "Изображения", extensions: IMAGE_EXTENSIONS }
      ]
    });
  } catch {
    throw fail("unreadable");
  }
  const [filePath] = paths;
  if (filePath) return readImageFile(filePath);
}

async function pasteClipboard() {
  if (pasteLock) return;
  pasteLock = true;
  try {
    await loadImage(readClipboardImage);
  } finally {
    pasteLock = false;
  }
}

async function runRecognition() {
  if (working || !source) return;
  const image = source;
  working = true;
  recognize.disabled = true;
  clearError();
  try {
    const text = await withTempImage(image, recognizeFile);
    if (source !== image) return;
    result.value = text;
    syncCopy();
  } catch (error) {
    if (source === image) showError(error);
  } finally {
    working = false;
    recognize.disabled = !source;
  }
}

function bind() {
  bindTheme();
  drop.addEventListener("click", () => loadImage(openFile));
  document.addEventListener("dragover", (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  });
  drop.addEventListener("dragenter", () => drop.classList.add("dragover"));
  drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    drop.classList.remove("dragover");
    loadImage(() => {
      const file = Array.from(event.dataTransfer?.files ?? []).find(isImageFile);
      if (!file) throw fail("not-image");
      return file;
    });
  });
  window.addEventListener("paste", (event) => {
    if (document.activeElement === result) return;
    event.preventDefault();
    pasteClipboard();
  });
  window.addEventListener("keydown", (event) => {
    if (document.activeElement === result && plainCommand(event, "KeyA")) {
      event.preventDefault();
      result.select();
      return;
    }
    if (document.activeElement === result && plainCommand(event, "KeyC")) {
      const text = selectedResultText();
      if (!text) return;
      event.preventDefault();
      writeClipboard(text);
      return;
    }
    if (!plainCommand(event, "KeyV")) return;
    if (document.activeElement === result) return;
    event.preventDefault();
    pasteClipboard();
  });
  result.addEventListener("copy", (event) => {
    const text = selectedResultText();
    if (!text) return;
    event.preventDefault();
    if (event.clipboardData) event.clipboardData.setData("text/plain", text);
    writeClipboard(text);
  });
  recognize.addEventListener("click", runRecognition);
  copy.addEventListener("click", () => writeClipboard(result.value));
  result.addEventListener("input", syncCopy);
}

function closeApp() {
  // Closing from the native close callback hits dispatch_sync on the main queue and aborts.
  const finish = window.NL_OS === "Darwin"
    ? () => Neutralino.app.killProcess()
    : () => Neutralino.app.exit();
  setTimeout(finish, 100);
}

bind();
if (window.NL_PORT) {
  Neutralino.init();
  Neutralino.events.on("windowClose", closeApp);
  startAdapterEvents();
  loadTheme();
  installMacEditMenu();
}
