import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { root } from "./common.mjs";

const args = parseArgs(process.argv.slice(2));
const manifestPath = path.resolve(process.cwd(), args.manifest ?? "dist/release/win-manifest.json");
if (!fs.existsSync(manifestPath)) {
  throw new Error(`Missing ${manifestPath}; run npm run package:win first or pass --manifest`);
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const version = manifest.version;
if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`Invalid version ${version}; expected a semantic version such as 2.0.0`);
}

const zipName = `ocrat-${version}-win-x64.zip`;
const setupName = `ocrat-${version}-win-x64-setup.exe`;
if (manifest.zip?.file !== zipName) {
  throw new Error(`Expected zip.file to be ${zipName}, got ${manifest.zip?.file}`);
}
if (manifest.setup?.file !== setupName) {
  throw new Error(`Expected setup.file to be ${setupName}, got ${manifest.setup?.file}`);
}
const sha256 = manifest.zip.sha256;
if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) {
  throw new Error(`Invalid zip.sha256 ${sha256}`);
}
if (typeof manifest.setup.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(manifest.setup.sha256)) {
  throw new Error(`Invalid setup.sha256 ${manifest.setup.sha256}`);
}

const manifestDir = path.dirname(manifestPath);
verifyAsset(manifestDir, zipName, sha256);
verifyAsset(manifestDir, setupName, manifest.setup.sha256);

const template = fs.readFileSync(path.join(root, "packaging", "scoop", "ocrat.json.tmpl"), "utf8");
const scoop = template
  .replaceAll("__VERSION__", () => version)
  .replaceAll("__SHA256__", () => sha256);

let parsed;
try {
  parsed = JSON.parse(scoop);
} catch (error) {
  throw new Error(`The generated Scoop manifest is not valid JSON: ${error.message}`);
}
if (parsed.version !== version || parsed.architecture?.["64bit"]?.hash !== sha256) {
  throw new Error("The generated Scoop manifest does not match the Windows manifest");
}

const out = path.resolve(process.cwd(), args.out ?? path.join("dist", "release", "ocrat.json"));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, scoop);
console.log(out);

function parseArgs(argv) {
  const parsed = {};
  const known = new Set(["manifest", "out"]);
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("--")) throw new Error(`Unknown argument ${argument}`);
    const [rawKey, inline] = argument.slice(2).split("=", 2);
    const key = rawKey.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    if (!known.has(key)) throw new Error(`Unknown option --${rawKey}`);
    const value = inline ?? argv[++index];
    if (value === undefined) throw new Error(`Missing value for --${rawKey}`);
    parsed[key] = value;
  }
  return parsed;
}

function verifyAsset(dir, file, expectedHash) {
  const candidate = path.join(dir, file);
  if (!fs.existsSync(candidate)) return;
  const actualHash = crypto.createHash("sha256").update(fs.readFileSync(candidate)).digest("hex");
  if (actualHash !== expectedHash) {
    throw new Error(`sha256 mismatch for ${candidate}: expected ${expectedHash}, got ${actualHash}`);
  }
}
