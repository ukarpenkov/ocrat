# Windows и Scoop

OCRat для Windows x64 ставится через [Scoop](https://scoop.sh): без Microsoft Store, без MSIX и без обязательных прав администратора. Scoop распаковывает портативный zip `ocrat-<version>-win-x64.zip` в профиль пользователя.

## Установка

Нужен Windows 11 x64 и PowerShell 5.1 или новее.

Если Scoop ещё не установлен, выполните в PowerShell (без запуска от администратора):

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
Invoke-RestMethod -Uri https://get.scoop.sh | Invoke-Expression
```

Scoop хранит сторонние bucket в Git-репозиториях, а в чистой Windows 11 Git нет. Один раз поставьте его через Scoop — тоже в профиль пользователя, без администратора:

```powershell
scoop install git
```

Без Git команда добавления bucket завершается ошибкой:

```text
ERROR Git is required for buckets. Run 'scoop install git' and try again.
```

Затем две команды установки OCRat:

```powershell
scoop bucket add ocrat https://github.com/ukarpenkov/scoop-ocrat
scoop install ocrat
```

Проверка:

```powershell
scoop list ocrat
```

В колонке `Version` должна быть версия из `bucket/ocrat.json`, например `2.0.1`.

Открыть программу можно из меню «Пуск» → **Scoop Apps** → **OCRat** или командой:

```powershell
ocrat
```

Scoop создаёт:

- каталог приложения `%USERPROFILE%\scoop\apps\ocrat\current` с `ocrat.exe` и `ocrat-ocr.exe`;
- shim `%USERPROFILE%\scoop\shims\ocrat.exe`;
- ярлык `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Scoop Apps\OCRat.lnk`.

`ocrat.exe` — приложение Neutralino, `ocrat-ocr.exe` — локальный адаптер распознавания. Приложение ищет адаптер рядом с собой, поэтому оба файла должны лежать в одном каталоге; Scoop так и делает.

## Обновление

```powershell
scoop update
scoop update ocrat
```

Первая команда обновляет Scoop и bucket, вторая ставит версию из `bucket/ocrat.json`.

## Удаление

```powershell
scoop uninstall ocrat
```

Удаляются `ocrat.exe`, `ocrat-ocr.exe`, shim, ярлык и каталог приложения. Данные в `%APPDATA%\js.ocrat.app` остаются: Scoop не считает их частью пакета. Чтобы удалить и их:

```powershell
Remove-Item -Recurse -Force "$env:APPDATA\js.ocrat.app"
```

Scoop может хранить скачанный zip в своём кэше. Удалить именно этот файл:

```powershell
scoop cache rm ocrat
```

## Где лежат данные

| Что | Путь |
| --- | --- |
| Приложение | `%USERPROFILE%\scoop\apps\ocrat\current` |
| Исполняемые файлы | `%USERPROFILE%\scoop\apps\ocrat\current\ocrat.exe`, `%USERPROFILE%\scoop\apps\ocrat\current\ocrat-ocr.exe` |
| Shim | `%USERPROFILE%\scoop\shims\ocrat.exe` |
| Ярлык | `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Scoop Apps\OCRat.lnk` |
| Данные приложения | `%APPDATA%\js.ocrat.app` |
| Временные изображения | `%TEMP%\ocrat` |

`%APPDATA%\js.ocrat.app` — системный каталог данных Neutralino (`dataLocation: "system"`, `storageLocation: "system"`), поэтому он не зависит от версии приложения и переживает `scoop update`. Временный файл изображения удаляется после распознавания; после аварийного завершения в `%TEMP%\ocrat` может остаться файл `frame-<uuid>.tmp`.

Права администратора не нужны: Scoop ставит приложение в профиль пользователя и не пишет в `Program Files` или `HKLM`. Не используйте `scoop install -g`: глобальная установка как раз требует прав администратора. NSIS-установщик `ocrat-<version>-win-x64-setup.exe` — отдельный путь для прямой загрузки: он запрашивает администратора и ставит программу в `Program Files`; Scoop его не использует.

## Первый запуск и SmartScreen

Приложение не подписано. На первом запуске Windows может показать SmartScreen.

English:

> **Windows protected your PC** → **More info** → **Run anyway**.

Русский:

> «Windows защитила ваш компьютер» → «Подробнее» → «Выполнить в любом случае».

Если предупреждения нет, ничего делать не нужно.

Scoop скачивает zip и распаковывает его 7-Zip. 7-Zip по умолчанию не переносит Mark-of-the-Web на извлечённые файлы, поэтому копия, поставленная через Scoop, часто запускается без SmartScreen. Это поведение **не проверено на чистой Windows 11 x64** в рамках этой задачи. Zip, скачанный браузером, получает Mark-of-the-Web, и его `ocrat.exe` может вызвать предупреждение; так же ведёт себя `ocrat-<version>-win-x64-setup.exe`.

Scoop-bucket не снимает Mark-of-the-Web, не вызывает `Unblock-File` и не обходит SmartScreen. Отключать SmartScreen ради установки OCRat не нужно. Если Windows 11 Smart App Control находится в режиме принудительного применения, он может заблокировать неподписанную сборку без кнопки «Run anyway»; это системная политика, а не особенность Scoop.

## Как устроена автоматизация

```
git tag vX.Y.Z
      │
      ▼
.github/workflows/release.yml
      │
      ├─ windows-2022
      │    npm run package:win
      │      → ocrat-X.Y.Z-win-x64.zip
      │      → ocrat-X.Y.Z-win-x64-setup.exe
      │      → win-manifest.json   (version, zip.sha256, setup.sha256)
      │
      └─ publish (ubuntu-latest)
           node packaging/scoop.mjs
             → ocrat.json
           GitHub Release: zip, setup, win-manifest.json, ocrat.json
             │
             ├─► ukarpenkov/scoop-ocrat/bucket/ocrat.json
             │      сразу, через deploy key или fine-grained token
             │
             └─► .github/workflows/sync.yml в scoop-ocrat
                    каждые 15 минут, если доступа нет
```

`win-manifest.json` для версии 2.0.1:

```json
{
  "version": "2.0.1",
  "zip": {
    "file": "ocrat-2.0.1-win-x64.zip",
    "sha256": "0a774b46ba029efad031a2bb5cc09dda92abb488cf373542440890b50f960c54"
  },
  "setup": {
    "file": "ocrat-2.0.1-win-x64-setup.exe",
    "sha256": "b6a557a1845c3488f5fce2a059a20d19b67640f7f9a191ac7f38b283a8d01a6b"
  }
}
```

`packaging/scoop.mjs` подставляет версию и `sha256` zip в шаблон `packaging/scoop/ocrat.json.tmpl`, проверяет JSON и, если zip и setup лежат рядом с манифестом, пересчитывает их hash и падает при расхождении.

Локально:

```powershell
npm run package:win
node packaging/scoop.mjs --manifest dist/release/win-manifest.json --out dist/release/ocrat.json
Get-Content dist/release/ocrat.json -Raw | ConvertFrom-Json
```

Проверить версию в установленном bucket:

```powershell
& "$env:USERPROFILE\scoop\apps\scoop\current\bin\checkver.ps1" `
  -App ocrat `
  -Dir "$env:USERPROFILE\scoop\buckets\ocrat\bucket"
```

В текущем Scoop нет команды `scoop checkver`: это отдельный скрипт `bin/checkver.ps1`, CI вызывает его так же. Ожидаемый вывод — версия из `bucket/ocrat.json`; для релиза 2.0.1 это:

```text
ocrat: 2.0.1
```

Проверить hash zip из bucket-манифеста:

```powershell
$manifest = Invoke-RestMethod https://raw.githubusercontent.com/ukarpenkov/scoop-ocrat/main/bucket/ocrat.json
$version = $manifest.version
$url = "https://github.com/ukarpenkov/ocrat/releases/download/v$version/ocrat-$version-win-x64.zip"
$zip = Join-Path $env:TEMP "ocrat-$version-win-x64.zip"
Invoke-WebRequest -Uri $url -OutFile $zip
(Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
$manifest.architecture.'64bit'.hash
```

Обе строки должны совпадать.

### Секреты

Release workflow предпочитает deploy key, затем fine-grained token, затем ничего.

Deploy key (настроен для этого репозитория):

- публичная часть добавлена в `ukarpenkov/scoop-ocrat` с правом записи;
- приватная часть лежит в секрете `SCOOP_BUCKET_DEPLOY_KEY` репозитория `ukarpenkov/ocrat`;
- в workflow ключ пишется в `$HOME/.ssh/ocrat_scoop` с правами `600`, используется через `GIT_SSH_COMMAND` и удаляется на выходе.

Fine-grained token (альтернатива):

1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.
2. Repository access: только `ukarpenkov/scoop-ocrat`.
3. Permissions: `Contents` — Read and write.
4. В `ukarpenkov/ocrat` → Settings → Secrets and variables → Actions → New repository secret: имя `SCOOP_BUCKET_TOKEN`, значение — токен.

Если заданы оба, используется deploy key. Если нет ни одного, релиз публикуется как обычно, а bucket обновляет `sync.yml` в `scoop-ocrat` по расписанию. GitHub может задержать cron-запуск; интервал в workflow — 15 минут.

### Ротация deploy key

Секреты и приватные ключи не коммитятся и не печатаются. Проверить и удалить старый ключ:

```bash
gh api repos/ukarpenkov/scoop-ocrat/keys
gh api -X DELETE repos/ukarpenkov/scoop-ocrat/keys/<id>
```

Сгенерировать новый ключ и обновить секрет:

```bash
ssh-keygen -t ed25519 -N "" -C "ocrat scoop release workflow" -f ocrat_scoop
gh api -X POST repos/ukarpenkov/scoop-ocrat/keys \
  -f title="ocrat scoop release workflow" \
  -f key="$(cat ocrat_scoop.pub)" \
  -F read_only=false
gh secret set SCOOP_BUCKET_DEPLOY_KEY --repo ukarpenkov/ocrat < ocrat_scoop
rm -f ocrat_scoop ocrat_scoop.pub
```

Ротация токена: отозвать старый PAT в GitHub → Settings → Developer settings → Fine-grained tokens, выпустить новый с теми же правами и выполнить:

```bash
gh secret set SCOOP_BUCKET_TOKEN --repo ukarpenkov/ocrat
```

`gh secret set` без файла спросит значение в интерактивном режиме; оно не попадёт в историю команд.

## Проверка

`.github/workflows/scoop.yml` запускается на `windows-2022` при изменениях в упаковке, на push в `main` и вручную. Он:

1. скачивает zip и setup последнего релиза, пересчитывает SHA-256, собирает `win-manifest.json` и генерирует `ocrat.json`;
2. сверяет версию, URL и hash с живым `bucket/ocrat.json` из `ukarpenkov/scoop-ocrat`;
3. ставит Scoop в профиль пользователя, выполняет `scoop bucket add ocrat https://github.com/ukarpenkov/scoop-ocrat` и запускает `checkver.ps1`;
4. выполняет `scoop install ocrat` из этого bucket, проверяет версию, наличие обоих `.exe`, shim и ярлыка;
5. запускает `ocrat-ocr.exe` на тестовом изображении и проверяет, что адаптер отвечает JSON (`text` или `error`);
6. выполняет `scoop uninstall ocrat` и проверяет, что shim, ярлык и каталог приложения удалены;
7. ставит 1.5.0 из локального bucket, подменяет манифест на последнюю версию и проверяет `scoop update ocrat` до 2.0.1, затем снова удаляет.

Полный релиз 2.0.1 ([run 48421070111](https://github.com/ukarpenkov/ocrat/actions/runs/48421070111)) прошёл: macOS и Windows jobs успешны, релиз опубликован, Homebrew cask и Scoop bucket обновлены автоматически (`f7306ff` в tap, `d25a950` в bucket). После релиза прогон [Scoop на `windows-2022`](https://github.com/ukarpenkov/ocrat/actions/runs/48423198107) проверил 2.0.1:

- JSON `bucket/ocrat.json` и сгенерированного `ocrat.json` разбирается;
- SHA-256 zip, скачанного из GitHub Release, совпадает с `win-manifest.json` и с живым bucket-манифестом: `0a774b46ba029efad031a2bb5cc09dda92abb488cf373542440890b50f960c54`;
- `scoop bucket add ocrat https://github.com/ukarpenkov/scoop-ocrat` клонирует репозиторий и видит `bucket/ocrat.json`;
- `checkver.ps1` вывел `ocrat: 2.0.1`;
- `scoop install ocrat` из этого bucket поставил 2.0.1, Scoop проверил hash (`Checking hash ... OK`), создал shim и ярлык; оба `.exe` лежат в `%USERPROFILE%\scoop\apps\ocrat\current`;
- `ocrat-ocr.exe` запускается рядом с `ocrat.exe` и отвечает валидным JSON; на runner без русского OCR-пакета это `{"error":"language-missing"}`, после ответа процесс завершается с кодом `-1073741819`. Workflow логирует это как предупреждение, потому что ответ уже получен; установку и целостность файлов это не затрагивает;
- `scoop uninstall ocrat` удалил shim, ярлык и каталог приложения;
- установка 1.5.0, затем `scoop update ocrat` после замены манифеста: Scoop скачал 2.0.1, проверил hash, обновил shim и ярлык; повторный `scoop uninstall ocrat` удалил всё, включая старую версию 1.5.0.

На macOS cask 2.0.1 проверен через `brew fetch --cask ukarpenkov/ocrat/ocrat` (Homebrew сверил `sha256` DMG) и `brew upgrade --cask ukarpenkov/ocrat/ocrat`: установлено приложение 2.0.1, `CFBundleShortVersionString` равен `2.0.1`. Подпись остаётся ad-hoc, поэтому первый запуск всё ещё требует **Open Anyway**.

Что **не проверено** в рамках этой задачи:

- интерактивная установка на чистой Windows 11 x64 у обычного пользователя;
- появление SmartScreen и его текст на чистой Windows 11 x64;
- запуск GUI и реальное распознавание текста (в CI адаптер вернул `error: language-missing`, потому что на runner нет русского OCR-пакета);
- установка под учётной записью без прав администратора: CI использует `runneradmin`. Структурно elevation не требуется — CI не использует `scoop install -g`, в манифесте нет `installer` и `post_install`, Scoop пишет в `%USERPROFILE%\scoop`, — но отдельного прогона под non-admin пользователем не было;
- сценарий «чистая Windows без Git»: CI-runner уже содержит Git, поэтому `scoop install git` не проверялся в живом прогоне. Необходимость шага следует из кода Scoop: `add_bucket` без Git завершается ошибкой `Git is required for buckets`.

Scoop-путь не пишет в `Program Files` или `HKLM` и не устанавливает службы: по логам CI установка идёт в `C:\Users\runneradmin\scoop`, данные приложения — в `%APPDATA%\js.ocrat.app`.

## Ограничения

- Сборка не подписана: SmartScreen и Smart App Control могут мешать первому запуску. Подпись — отдельная задача.
- Только Windows x64 и Windows 11; ARM64 и 32-битная Windows не поддерживаются.
- Распознавание использует `Windows.Media.Ocr`, поэтому нужны языковые пакеты Windows для `ru-RU` и `en-US`. Если русский текст не распознаётся, проверьте Settings → Time & language → Language & region.
- `scoop update ocrat` не обновляет запущенную программу: закройте OCRat перед обновлением.
- Приложение не проверяет обновления само; обновление выполняет Scoop.
- Лицензии в репозитории нет, поэтому в манифесте указано `"license": "Proprietary"`. Это не выдуманная лицензия, а явная пометка отсутствия разрешающего LICENSE.

## Связанные документы

- [README.md](../README.md) — установка и сборка.
- [docs/homebrew.md](homebrew.md) — macOS-поставка через Homebrew.
- [docs/signing.md](signing.md) — подпись macOS.
