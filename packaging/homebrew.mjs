import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readConfig, root } from "./common.mjs";

const args = parseArgs(process.argv.slice(2));
const config = readConfig();
const manifestPath = path.resolve(process.cwd(), args.manifest ?? "dist/release/mac-manifest.json");
const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
  : null;

const version = args.version ?? manifest?.version ?? config.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error(`Invalid version ${version}; expected a semantic version such as 2.0.0`);
}

const dmg = args.dmg
  ? path.resolve(process.cwd(), args.dmg)
  : manifest?.dmg?.file
    ? path.join(path.dirname(manifestPath), manifest.dmg.file)
    : path.join(root, "dist", "release", `ocrat-${version}-mac-arm64.dmg`);

const sha256 = args.sha256 ?? manifest?.dmg?.sha256 ?? (fs.existsSync(dmg) ? sha256File(dmg) : null);
if (!sha256) {
  throw new Error(`Missing ${dmg}; run npm run package:mac first or pass --sha256`);
}
if (!/^[a-f0-9]{64}$/.test(sha256)) {
  throw new Error(`Invalid sha256 ${sha256}`);
}

const notarized = args.notarized === undefined ? Boolean(manifest?.notarized) : parseBoolean(args.notarized, "notarized");
const template = fs.readFileSync(path.join(root, "packaging", "homebrew", "ocrat.rb.tmpl"), "utf8");
const caveats = notarized
  ? ""
  : '\n  caveats "Not notarized by Apple. First launch: System Settings > Privacy & Security > Open Anyway."';

const cask = template
  .replaceAll("__VERSION__", () => version)
  .replaceAll("__SHA256__", () => sha256)
  .replaceAll("__CAVEATS__", () => caveats)
  .replace(/\n\nend\n$/, "\nend\n");

const out = path.resolve(process.cwd(), args.out ?? path.join("dist", "release", "ocrat.rb"));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, cask);
console.log(out);

function parseArgs(argv) {
  const parsed = {};
  const known = new Set(["manifest", "version", "dmg", "sha256", "notarized", "out"]);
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

function parseBoolean(value, name) {
  if (value === "true") return true;
  if (value === "false") return false;
  throw new Error(`Invalid ${name} value ${value}; expected true or false`);
}

function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
