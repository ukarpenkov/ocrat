import { fail } from "./errors.js";

const isWindows = window.NL_OS === "Windows";
const ADAPTER_NAME = isWindows ? "ocrat-ocr.exe" : "ocrat-ocr";
const TIMEOUT_MS = 120000;

let proc = null;
let pending = null;
let busy = false;

function quoteAdapter(filePath) {
  if (isWindows) {
    if (/["\r\n%^!]/.test(filePath)) throw fail("adapter-missing");
    return `"${filePath}"`;
  }
  if (/['\r\n]/.test(filePath)) throw fail("adapter-missing");
  return `'${filePath}'`;
}

async function resolveAdapter() {
  const executable = window.NL_ARGS?.[0];
  if (!executable) throw fail("adapter-missing");
  const { filesystem } = Neutralino;
  try {
    const executablePath = await filesystem.getAbsolutePath(executable);
    const { parentPath } = await filesystem.getPathParts(executablePath);
    const adapterPath = await filesystem.getJoinedPath(parentPath, ADAPTER_NAME);
    if (!(await filesystem.getStats(adapterPath)).isFile) throw fail("adapter-missing");
    return quoteAdapter(adapterPath);
  } catch {
    throw fail("adapter-missing");
  }
}

function stopProcess() {
  const current = proc;
  proc = null;
  if (current) Neutralino.os.updateSpawnedProcess(current.id, "exit").catch(() => {});
}

function onSpawned({ detail: { id, action, data } }) {
  if (id !== proc?.id) return;
  if (action === "exit") {
    proc = null;
    pending?.reject(fail("ocr-failed"));
  } else if (action === "stdOut" && pending) {
    pending.output += data;
    const newline = pending.output.indexOf("\n");
    if (newline !== -1) pending.resolve(pending.output.slice(0, newline));
  }
}

export function startAdapterEvents() {
  Neutralino.events.on("spawnedProcess", onSpawned);
}

export async function recognizeFile(filePath) {
  if (busy) throw fail("busy");
  busy = true;
  let timer;
  let payload;
  try {
    proc ??= await Neutralino.os.spawnProcess(await resolveAdapter());
    if (proc.pid <= 0) throw fail("adapter-missing");
    const line = await new Promise((resolve, reject) => {
      pending = { resolve, reject, output: "" };
      timer = setTimeout(() => reject(fail("ocr-failed")), TIMEOUT_MS);
      Neutralino.os.updateSpawnedProcess(
        proc.id,
        "stdIn",
        `${JSON.stringify({ image: filePath })}\n`
      ).catch(reject);
    });
    payload = JSON.parse(line);
    if (typeof payload?.error !== "string" && typeof payload?.text !== "string") {
      throw fail("ocr-failed");
    }
  } catch (error) {
    stopProcess();
    throw error;
  } finally {
    clearTimeout(timer);
    pending = null;
    busy = false;
  }
  if (typeof payload.error === "string") throw fail(payload.error);
  return payload.text;
}
