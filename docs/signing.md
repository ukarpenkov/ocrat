# Подпись и нотаризация

## Что делает `npm run package:mac`

Скрипт `packaging/macos.mjs` собирает `ocrat.app` и `.dmg` и подписывает их в таком порядке:

1. `ocrat.app/Contents/MacOS/ocrat-ocr` — адаптер распознавания;
2. `ocrat.app/Contents/MacOS/ocrat` — исполняемый файл Neutralino;
3. `ocrat.app` — бандл целиком;
4. `ocrat-<version>-mac-arm64.dmg` — диск с приложением.

Без `MACOS_SIGN_IDENTITY` шаги 1–3 выполняются с ad-hoc подписью (`codesign --sign -`), а DMG не подписывается и не нотаризуется. Такой пакет запускается только после ручного разрешения Gatekeeper.

С `MACOS_SIGN_IDENTITY` и учётными данными Apple:

- все вложенные бинарники подписываются Developer ID с `--options runtime --timestamp`;
- приложение отправляется в `notarytool` и получает тикет, который прикрепляется через `stapler`;
- DMG подписывается, нотаризуется и тоже получает тикет;
- `spctl` проверяет приложение и DMG и роняет сборку, если Gatekeeper их не принимает.

Entitlements не нужны, пока приложение не переведено в App Sandbox. Если они понадобятся, путь к `.plist` передаётся через `MACOS_ENTITLEMENTS`.

## Что нужно от Apple

- Участие в [Apple Developer Program](https://developer.apple.com/programs/) (платное, $99 в год).
- Сертификат **Developer ID Application**, экспортированный в `.p12` вместе с паролем.
- Apple ID, Team ID и app-specific password (или ключ App Store Connect API) для нотаризации.

Проверить установленный сертификат:

```bash
security find-identity -v -p codesigning
```

В выводе нужна строка вида `Developer ID Application: Name (TEAMID)`.

## Локальная сборка с подписью

```bash
export MACOS_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)"
export APPLE_ID="you@example.com"
export APPLE_TEAM_ID="TEAMID"
export APPLE_APP_SPECIFIC_PASSWORD="xxxx-xxxx-xxxx-xxxx"

npm run build
npm run package:mac
```

Вместо трёх переменных `APPLE_*` можно сохранить профиль в связке ключей и передать его имя:

```bash
xcrun notarytool store-credentials "ocrat-notary" \
  --apple-id "you@example.com" \
  --team-id "TEAMID" \
  --password "xxxx-xxxx-xxxx-xxxx"

export MACOS_SIGN_IDENTITY="Developer ID Application: Name (TEAMID)"
export MACOS_NOTARY_KEYCHAIN_PROFILE="ocrat-notary"
```

`APPLE_PASSWORD` поддерживается как устаревшее имя для `APPLE_APP_SPECIFIC_PASSWORD`.

## Проверка результата

```bash
codesign --verify --deep --strict --verbose=2 dist/staging/macos/ocrat.app
spctl -a -vvv -t exec dist/staging/macos/ocrat.app
xcrun stapler validate dist/staging/macos/ocrat.app
xcrun stapler validate dist/release/ocrat-2.0.0-mac-arm64.dmg
```

Ожидаемый ответ `spctl`:

```
dist/staging/macos/ocrat.app: accepted
source=Notarized Developer ID
```

## Манифест сборки

После упаковки рядом с DMG появляется `dist/release/mac-manifest.json`:

```json
{
  "version": "2.0.0",
  "platform": "macos",
  "arch": "arm64",
  "minimumMacOS": "13.0",
  "signed": true,
  "notarized": true,
  "dmg": { "file": "ocrat-2.0.0-mac-arm64.dmg", "sha256": "..." },
  "zip": { "file": "ocrat-2.0.0-mac-arm64.app.zip", "sha256": "..." }
}
```

`packaging/homebrew.mjs` берёт из него версию, `sha256` и признак нотаризации. Если `notarized` равно `false`, в cask добавляется `caveats` с объяснением, как разрешить первый запуск.

## Секреты GitHub Actions

В настройках репозитория (`Settings → Secrets and variables → Actions`) нужны:

| Секрет | Значение |
| --- | --- |
| `MACOS_CERT_P12` | содержимое `.p12` в base64 (`base64 -i cert.p12`) |
| `MACOS_CERT_PASSWORD` | пароль `.p12` |
| `APPLE_ID` | Apple ID разработчика |
| `APPLE_TEAM_ID` | Team ID |
| `APPLE_APP_SPECIFIC_PASSWORD` | app-specific password для нотаризации |

Пока секреты не заданы, release собирается с ad-hoc подписью: это рабочий пакет, но Gatekeeper предупредит пользователя. Как только секреты появятся, следующий тег соберёт подписанный и нотаризованный релиз без изменений в коде.

Секреты задаются вместе: если хотя бы одного не хватает, workflow не подписывает сборку и не нотаризует её.
