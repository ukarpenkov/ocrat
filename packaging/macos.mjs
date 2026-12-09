import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ensureDir, firstExisting, readConfig, root, run } from "./common.mjs";

const config = readConfig();
const version = config.version;
const minimumMacOS = "13.0";
const binaryName = config.cli.binaryName;
const binary = path.join(root, "dist", binaryName, `${binaryName}-mac_arm64`);
if (!fs.existsSync(binary)) {
  throw new Error(`Missing ${binary}. Run neu build --embed-resources on macOS arm64 first.`);
}
const adapter = firstExisting([
  path.join(root, "bin", "ocrat-ocr"),
  path.join(root, "adapters", "macos", ".build", "release", "ocrat-ocr")
]);
if (!adapter) throw new Error("Missing the macOS OCR adapter. Run npm run adapter:mac first.");

const identity = readEnv("MACOS_SIGN_IDENTITY");
const entitlements = readEnv("MACOS_ENTITLEMENTS");
const notary = readNotaryCredentials();
const notarize = Boolean(identity && notary);

if (identity && !notary) {
  console.warn(
    "MACOS_SIGN_IDENTITY is set but the notarization credentials are not: " +
      "the app will be signed but not notarized, so Gatekeeper still blocks it."
  );
}
if (!identity && notary) {
  console.warn("Notarization credentials are set without MACOS_SIGN_IDENTITY; skipping notarization.");
}
if (entitlements && !fs.existsSync(entitlements)) {
  throw new Error(`Missing entitlements file ${entitlements}`);
}

const stage = path.join(root, "dist", "staging", "macos");
fs.rmSync(stage, { recursive: true, force: true });
const app = path.join(stage, "ocrat.app");
const contents = path.join(app, "Contents");
const macos = path.join(contents, "MacOS");
const resources = path.join(contents, "Resources");
ensureDir(macos);
ensureDir(resources);
fs.copyFileSync(binary, path.join(macos, "ocrat"));
fs.chmodSync(path.join(macos, "ocrat"), 0o755);
fs.copyFileSync(adapter, path.join(macos, "ocrat-ocr"));
fs.chmodSync(path.join(macos, "ocrat-ocr"), 0o755);
fs.writeFileSync(path.join(contents, "PkgInfo"), "APPL????");
fs.writeFileSync(path.join(contents, "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>OCRat</string>
  <key>CFBundleDisplayName</key><string>OCRat</string>
  <key>CFBundleIdentifier</key><string>${config.applicationId}</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>ocrat</string>
  <key>CFBundleIconFile</key><string>icon</string>
  <key>LSMinimumSystemVersion</key><string>${minimumMacOS}</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
</dict>
</plist>
`);

fs.copyFileSync(path.join(root, "resources", "icons", "icon.icns"), path.join(resources, "icon.icns"));
run("xattr", ["-cr", app]);

if (identity) {
  sign(path.join(macos, "ocrat-ocr"));
  sign(path.join(macos, "ocrat"));
  sign(app, entitlements);
  run("codesign", ["--verify", "--deep", "--strict", "--verbose=2", app]);
  console.log(`Signed with ${identity}`);
} else {
  run("codesign", ["--force", "--sign", "-", path.join(macos, "ocrat-ocr")]);
  run("codesign", ["--force", "--sign", "-", path.join(macos, "ocrat")]);
  run("codesign", ["--force", "--sign", "-", app]);
  console.log("MACOS_SIGN_IDENTITY is not set: the app is ad-hoc signed and will not pass Gatekeeper.");
}

if (notarize) {
  const notaryZip = path.join(stage, "notarize-app.zip");
  run("ditto", ["-c", "-k", "--keepParent", app, notaryZip]);
  notarizeFile(notaryZip, "app");
  run("xcrun", ["stapler", "staple", app]);
  run("xcrun", ["stapler", "validate", app]);
  fs.rmSync(notaryZip, { force: true });
  run("spctl", ["-a", "-vvv", "-t", "exec", app]);
}

const dmgRoot = path.join(stage, "dmg");
ensureDir(dmgRoot);
run("ditto", [app, path.join(dmgRoot, "ocrat.app")]);
fs.symlinkSync("/Applications", path.join(dmgRoot, "Applications"));
const release = path.join(root, "dist", "release");
ensureDir(release);
const dmg = path.join(release, `ocrat-${version}-mac-arm64.dmg`);
run("hdiutil", ["create", "-volname", "OCRat", "-srcfolder", dmgRoot, "-ov", "-format", "UDZO", dmg]);

if (identity) {
  run("codesign", ["--force", "--timestamp", "--sign", identity, dmg]);
}
if (notarize) {
  notarizeFile(dmg, "dmg");
  run("xcrun", ["stapler", "staple", dmg]);
  run("xcrun", ["stapler", "validate", dmg]);
  run("spctl", ["-a", "-vvv", "-t", "open", "--context", "context:primary-signature", dmg]);
}

const zip = path.join(release, `ocrat-${version}-mac-arm64.app.zip`);
run("ditto", ["--norsrc", "--noextattr", "--noqtn", "--noacl", "-c", "-k", "--keepParent", app, zip], {
  COPYFILE_DISABLE: "1"
});

const manifest = {
  version,
  platform: "macos",
  arch: "arm64",
  minimumMacOS,
  signed: Boolean(identity),
  notarized: Boolean(notarize),
  dmg: { file: path.basename(dmg), sha256: sha256File(dmg) },
  zip: { file: path.basename(zip), sha256: sha256File(zip) }
};
const manifestPath = path.join(release, "mac-manifest.json");
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(dmg);
console.log(zip);
console.log(manifestPath);

function sign(target, entitlementsPath = null) {
  const args = ["--force", "--options", "runtime", "--timestamp", "--sign", identity];
  if (entitlementsPath) args.push("--entitlements", entitlementsPath);
  args.push(target);
  run("codesign", args);
}

function notarizeFile(file, label) {
  const args = ["notarytool", "submit", file];
  if (notary.profile) {
    args.push("--keychain-profile", notary.profile);
  } else {
    args.push(
      "--apple-id",
      notary.appleId,
      "--team-id",
      notary.teamId,
      "--password",
      notary.password
    );
  }
  args.push("--wait", "--output-format", "json");

  console.log(`Notarizing ${label}...`);
  const result = spawnSync("xcrun", args, { encoding: "utf8" });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`notarytool failed for ${label} (exit ${result.status})`);
  }

  let submitted;
  try {
    submitted = JSON.parse(result.stdout);
  } catch {
    throw new Error(`Unable to parse the notarytool output for ${label}: ${result.stdout}`);
  }
  if (submitted.status !== "Accepted") {
    throw new Error(
      `Notarization of ${label} failed: ${submitted.status}. ` +
        `Run "xcrun notarytool log ${submitted.id}" for details.`
    );
  }
}

function readEnv(name) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}

function readNotaryCredentials() {
  const profile = readEnv("MACOS_NOTARY_KEYCHAIN_PROFILE");
  if (profile) return { profile };
  const appleId = readEnv("APPLE_ID");
  const teamId = readEnv("APPLE_TEAM_ID");
  const password = readEnv("APPLE_APP_SPECIFIC_PASSWORD") || readEnv("APPLE_PASSWORD");
  if (appleId && teamId && password) return { appleId, teamId, password };
  return null;
}

function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
