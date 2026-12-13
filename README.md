# OCRat

[**Скачать OCRat / Download OCRat**](https://ocrat-download.sociablejade16.chatgpt.site/) · [Release 2.0.1](https://github.com/ukarpenkov/ocrat/releases/tag/v2.0.1)

| Platform | Recommended download | Alternative |
| --- | --- | --- |
| macOS 13+ · Apple Silicon | [DMG](https://github.com/ukarpenkov/ocrat/releases/download/v2.0.1/ocrat-2.0.1-mac-arm64.dmg) | [Zipped app](https://github.com/ukarpenkov/ocrat/releases/download/v2.0.1/ocrat-2.0.1-mac-arm64.app.zip) |
| Windows 11 x64 | [Portable ZIP](https://github.com/ukarpenkov/ocrat/releases/download/v2.0.1/ocrat-2.0.1-win-x64.zip) | [EXE installer (admin required)](https://github.com/ukarpenkov/ocrat/releases/download/v2.0.1/ocrat-2.0.1-win-x64-setup.exe) |

The Mac app is not notarized and the Windows binaries are unsigned. See [first launch instructions](https://ocrat-download.sociablejade16.chatgpt.site/#install).

Local OCR for a screenshot or an image file. The picture stays on the computer.

macOS Apple Silicon (arm64) and Windows x64. Russian and English are read in one pass. Paste a screenshot, choose a file, or drop it on the window. The text can be edited. Copy writes it to the clipboard.

Close, minimize, and zoom are the system window buttons. macOS draws them in the title bar. Windows draws them on the caption bar.

## Copy-paste install messages

### Windows 11 x64

If Scoop is not installed yet:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
```

Then install OCRat:

```powershell
scoop install git
scoop bucket add ocrat https://github.com/ukarpenkov/scoop-ocrat
scoop install ocrat
```

Open **Start → Scoop Apps → OCRat**. If SmartScreen appears on the first launch: **Windows protected your PC → More info → Run anyway**.

Update with `scoop update` and `scoop update ocrat`. Uninstall with `scoop uninstall ocrat`. App data stays in `%APPDATA%\js.ocrat.app`.

If you prefer not to use Scoop, the NSIS installer `ocrat-<version>-win-x64-setup.exe` on the [releases page](https://github.com/ukarpenkov/ocrat/releases/latest) installs for all users and asks for administrator rights.

### macOS Apple Silicon

```bash
brew install --cask ukarpenkov/ocrat/ocrat
```

If Homebrew asks for trust, run `brew trust --cask ukarpenkov/ocrat/ocrat`.

Open OCRat from **Applications**. The build is not notarized yet, so the first launch is blocked: click **Done**, open **System Settings → Privacy & Security**, click **Open Anyway** next to OCRat, confirm, then click **Open**.

Update with `brew upgrade --cask ocrat`. Uninstall with `brew uninstall --cask ocrat`; add `--zap` to remove app data too.

If you prefer a direct download, use `ocrat-<version>-mac-arm64.dmg` or the zipped `.app` on the [releases page](https://github.com/ukarpenkov/ocrat/releases/latest).

## Install

### Homebrew

macOS Apple Silicon:

```bash
brew install --cask ukarpenkov/ocrat/ocrat
```

The cask lives in [ukarpenkov/homebrew-ocrat](https://github.com/ukarpenkov/homebrew-ocrat). Updates, uninstall, and the release automation are described in [docs/homebrew.md](docs/homebrew.md).

The build is ad-hoc signed and not notarized yet, so macOS blocks the first launch. Open OCRat once, then allow it:

1. Click **Done**, not **Move to Trash**.
2. Open **System Settings → Privacy & Security**.
3. In the **Security** section, click **Open Anyway** next to OCRat.
4. Confirm with Touch ID or your password, then click **Open**.

The app opens normally after that. A later `brew upgrade` may ask again until the build is notarized.

### Scoop (Windows x64)

Windows 11 x64, no Microsoft Store, no administrator rights. Install Scoop first if needed:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
```

Scoop uses Git for custom buckets, and a clean Windows 11 does not include Git. Install it once, also per-user:

```powershell
scoop install git
```

Then:

```powershell
scoop bucket add ocrat https://github.com/ukarpenkov/scoop-ocrat
scoop install ocrat
```

Without Git, `scoop bucket add` stops with `ERROR Git is required for buckets. Run 'scoop install git' and try again.`

Open OCRat from the Start menu → **Scoop Apps** → **OCRat**, or run `ocrat`.

Update:

```powershell
scoop update
scoop update ocrat
```

Uninstall:

```powershell
scoop uninstall ocrat
```

Scoop installs `ocrat.exe` and `ocrat-ocr.exe` into `%USERPROFILE%\scoop\apps\ocrat\current`, creates a shim in `%USERPROFILE%\scoop\shims`, and a shortcut in the Start menu. App data stays in `%APPDATA%\js.ocrat.app`; `scoop uninstall` keeps it. The bucket is [ukarpenkov/scoop-ocrat](https://github.com/ukarpenkov/scoop-ocrat).

The Windows build is not code-signed. If SmartScreen appears on the first launch:

> **Windows protected your PC** → **More info** → **Run anyway**.
>
> «Windows защитила ваш компьютер» → «Подробнее» → «Выполнить в любом случае».

Scoop extracts the zip with 7-Zip, which does not propagate the Mark-of-the-Web by default, so the warning often does not appear for a Scoop install. The exact behavior on a clean Windows 11 x64 profile has not been verified yet. The bucket does not remove the Mark-of-the-Web or bypass SmartScreen. Details, paths, automation, and current verification status are in [docs/windows.md](docs/windows.md).

### Direct download

[Latest release](https://github.com/ukarpenkov/ocrat/releases/latest)

- macOS Apple Silicon: `ocrat-<version>-mac-arm64.dmg`, or the zipped `.app`
- Windows x64: `ocrat-<version>-win-x64-setup.exe`, or the portable zip

Builds made without the Developer ID secrets are ad-hoc signed: Gatekeeper warns before a downloaded copy starts. Windows builds are not code-signed either, so a browser-downloaded copy may trigger SmartScreen. See [docs/signing.md](docs/signing.md) and [docs/windows.md](docs/windows.md). The `.app` and the Windows zip include `ocrat-ocr` next to the main executable.

## Stack

- [Neutralinojs](https://neutralino.js.org/) 6.10.0 — window, system webview, filesystem, clipboard, and process API. CLI: `@neutralinojs/neu` 11.8.0.
- UI — HTML, CSS, and JavaScript in `resources/`. Node.js 22 builds and packages the app.
- macOS adapter `ocrat-ocr` — Swift (`adapters/macos`). Apple Vision, Russian and English. macOS 13+.
- Windows adapter `ocrat-ocr.exe` — C++20 and C++/WinRT (`adapters/windows`). `Windows.Media.Ocr`, Russian and English.

## Build

```bash
git clone https://github.com/ukarpenkov/ocrat.git
cd ocrat
```

macOS Apple Silicon needs Node.js 22, Xcode Command Line Tools, and Swift.

```bash
npm ci
npm run adapter:mac
npx neu update
npm run dev
```

`.app` and `.dmg` land in `dist/release/`:

```bash
npm run build
npm run package:mac
```

`package:mac` signs and notarizes when `MACOS_SIGN_IDENTITY` and the `APPLE_*` credentials are set; otherwise it falls back to an ad-hoc signature. The details are in [docs/signing.md](docs/signing.md).

Windows x64 needs Node.js 22, Visual Studio 2022 with C++ and the Windows SDK, CMake, and NSIS.

```powershell
npm ci
pwsh packaging/build-windows-adapter.ps1
npx neu update
npm run build
npm run package:win
```

The portable zip, the NSIS installer, and `win-manifest.json` (version, `zip.sha256`, `setup.sha256`) land in `dist/release/`. The Scoop manifest comes from the same manifest:

```powershell
node packaging/scoop.mjs --manifest dist/release/win-manifest.json --out dist/release/ocrat.json
```

The app uses the checked-in icons. Run `npm run icons` on macOS after changing the icon source.

A tag `v*.*.*` runs [.github/workflows/release.yml](.github/workflows/release.yml): macOS arm64 on `macos-15`, Windows x64 on `windows-2022`. The tag must match the version in `neutralino.config.json`. The workflow publishes the GitHub release, generates the Homebrew cask and the Scoop manifest, updates [ukarpenkov/homebrew-ocrat](https://github.com/ukarpenkov/homebrew-ocrat), and updates [ukarpenkov/scoop-ocrat](https://github.com/ukarpenkov/scoop-ocrat) directly or through its scheduled sync. The Windows checks run in [.github/workflows/scoop.yml](.github/workflows/scoop.yml).
