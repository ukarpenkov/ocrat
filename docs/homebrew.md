# Homebrew

Приложение распространяется как **cask**: `brew` ставит готовый `.app` из DMG. Formula здесь не подходит — она собирала бы программу из исходников, а Neutralino-бинарник и Swift-адаптер поставляются готовыми.

## Установка

```bash
brew install --cask ukarpenkov/ocrat/ocrat
```

Cask лежит в репозитории [ukarpenkov/homebrew-ocrat](https://github.com/ukarpenkov/homebrew-ocrat). Полное имя `user/repo/cask` заодно добавляет tap, а Homebrew 6+ доверяет только этому cask. Если tap уже добавлен и Homebrew просит доверие:

```bash
brew trust --cask ukarpenkov/ocrat/ocrat
```

`ukarpenkov/ocrat` — это tap, а не cask. Homebrew требует три части — `user/tap/cask`, поэтому `brew install --cask ukarpenkov/ocrat` не сработает (`Invalid cask name`). Двойное `ocrat` здесь нормально: tap `ukarpenkov/ocrat` плюс cask `ocrat`.

Если приложение уже лежит в `/Applications` из ручной установки, `brew` не станет перезаписывать его: `It seems there is already an App at '/Applications/ocrat.app'`. Удалите старую копию или поставьте с `--force`.

Обновление и удаление:

```bash
brew upgrade --cask ocrat
brew uninstall --cask ocrat
brew uninstall --cask --zap ocrat
```

`--zap` дополнительно удаляет данные в `~/Library/Application Support/js.ocrat.app` и пользовательские настройки.

## Как устроена публикация

```
git tag vX.Y.Z
      │
      ▼
.github/workflows/release.yml
      │  собирает macOS и Windows, подписывает и нотаризует (если заданы секреты)
      ▼
GitHub Release
      │  DMG, zip, .exe, установщик, mac-manifest.json, win-manifest.json, ocrat.rb и ocrat.json
      ├──────────────► ukarpenkov/homebrew-ocrat/Casks/ocrat.rb   (сразу, через deploy key)
      │
      └──────────────► sync.yml в tap-репозитории                 (каждые 15 минут, если доступа нет)
```

В release workflow cask генерируется скриптом `packaging/homebrew.mjs` из `mac-manifest.json`: версия, `sha256` DMG и признак нотаризации берутся из собранного пакета. Поэтому отдельно поддерживать cask не нужно — он всегда соответствует последнему релизу.

Если ни deploy key, ни `HOMEBREW_TAP_TOKEN` не заданы, релиз всё равно публикуется, а tap обновится на ближайшем запуске `sync.yml` (до 15 минут). С доступом обновление происходит в том же workflow сразу после публикации релиза.

Windows-поставка через Scoop использует те же релизы и обновляется отдельно; macOS-путь она не меняет. Её устройство описано в [docs/windows.md](windows.md).

Релиз 2.0.1 обновил cask в tap автоматически. На macOS установка 2.0.1 проверена через `brew fetch --cask ukarpenkov/ocrat/ocrat` и `brew upgrade --cask ukarpenkov/ocrat/ocrat`.

## Как выпустить версию

1. Поднять версию сразу в двух местах:

   ```bash
   npm version 2.0.1 --no-git-tag-version
   # затем вручную поправить "version" в neutralino.config.json
   ```

   Workflow проверяет, что тег совпадает с `neutralino.config.json`, и падает при расхождении.

2. Закоммитить изменения и отправить их в `main`:

   ```bash
   git add -A
   git commit -m "Release 2.0.1"
   git push origin main
   ```

3. Поставить тег и отправить его:

   ```bash
   git tag v2.0.1
   git push origin v2.0.1
   ```

4. Дождаться релиза и проверить установку:

   ```bash
   brew update
   brew upgrade --cask ocrat
   ```

## Мгновенное обновление tap

Сейчас настроен deploy key: публичная часть добавлена в `homebrew-ocrat` с правом записи, приватная лежит в секрете `HOMEBREW_TAP_DEPLOY_KEY` репозитория `ocrat`. Release workflow клонирует tap по SSH и обновляет cask сразу после публикации релиза.

Альтернатива — fine-grained PAT:

1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens.
2. Repository access: только `ukarpenkov/homebrew-ocrat`.
3. Permissions: `Contents` — Read and write.
4. В репозитории `ocrat` → Settings → Secrets and variables → Actions → New repository secret: имя `HOMEBREW_TAP_TOKEN`, значение — токен.

Если заданы оба, workflow предпочитает deploy key. Если нет ни одного, cask обновляет `sync.yml` в tap-репозитории по расписанию: он читает публичный релиз через `gh api` и коммитит cask сам.

Ротация deploy key:

```bash
gh api repos/ukarpenkov/homebrew-ocrat/keys
# удалить старый ключ
gh api -X DELETE repos/ukarpenkov/homebrew-ocrat/keys/<id>

ssh-keygen -t ed25519 -N "" -C "ocrat release workflow" -f ocrat_tap
gh api -X POST repos/ukarpenkov/homebrew-ocrat/keys \
  -f title="ocrat release workflow" \
  -f key="$(cat ocrat_tap.pub)" \
  -F read_only=false
gh secret set HOMEBREW_TAP_DEPLOY_KEY --repo ukarpenkov/ocrat < ocrat_tap
```

Приватный ключ и PAT дают право записи в репозиторий, из которого пользователи ставят приложение. Не пересылай их в чат и не коммить; при утечке отзывай сразу.

## Подпись

Пока в репозитории не заданы секреты Developer ID, релиз собирается с ad-hoc подписью. Homebrew навешивает на скачанный cask карантин, поэтому при первом запуске macOS покажет предупреждение, а пользователю придётся открыть System Settings → Privacy & Security → Open Anyway. В этом случае в cask автоматически добавляется `caveats` с этой инструкцией.

Нотаризация не нужна для существования tap: cask ставится и без неё, а `caveats` объясняет первый запуск. Она улучшает первый запуск и снимает предупреждение Gatekeeper, но не влияет на то, найдёт ли Homebrew cask и совпадёт ли `sha256`.

После добавления секретов из [docs/signing.md](signing.md) следующий релиз будет подписан и нотаризован, `caveats` исчезнет, а Gatekeeper перестанет мешать запуску.

Первый запуск без нотаризации:

1. Открыть OCRat из Applications; macOS скажет, что не может проверить приложение.
2. Нажать «Done», не «Move to Trash».
3. Открыть System Settings → Privacy & Security.
4. В разделе Security нажать «Open Anyway» рядом с ocrat.
5. Подтвердить Touch ID или паролем и нажать «Open».

После этого приложение запускается. Следующее обновление через `brew upgrade` может спросить снова, пока сборка не нотаризована.

`--no-quarantine` в Homebrew 7 больше не существует, поэтому обойти проверку флагом нельзя.

## Локальная проверка cask

```bash
npm run build
npm run package:mac
npm run homebrew:cask
ruby -c dist/release/ocrat.rb
```

Файл `dist/release/ocrat.rb` относится к локальной сборке. В tap попадает cask, сгенерированный в release workflow из опубликованного релиза, а не этот локальный файл.

Полная проверка запускается для cask из tap (audit не принимает путь к файлу):

```bash
brew tap ukarpenkov/ocrat
brew trust --cask ukarpenkov/ocrat/ocrat   # один раз
brew style --cask ukarpenkov/ocrat/ocrat
brew livecheck --cask ukarpenkov/ocrat/ocrat
brew fetch --cask ukarpenkov/ocrat/ocrat
brew audit --cask --new ukarpenkov/ocrat/ocrat
```

На ad-hoc сборке 2.0.0 `style`, `livecheck` и `fetch` проходят: стиль чистый, livecheck видит 2.0.0, `sha256` скачанного DMG совпадает с cask. `audit --new` падает ровно на двух пунктах:

- `Signature verification failed` — следствие отсутствия нотаризации;
- `GitHub repository not notable enough (<30 forks, <30 watchers and <75 stars)` — notability для официального репозитория.

Оба пункта не мешают установке из своего tap: Homebrew не ревьюит сторонние tap и не требует прохождения audit. Красный audit — индикатор готовности к `homebrew/cask`, а не поломка tap. Подпись лечится сертификатом Developer ID, notability — ростом проекта; это независимые блокеры, и второй не исчезнет после нотаризации.

## Официальный homebrew/cask

Когда приложение станет заметным, cask можно предложить в `Homebrew/homebrew-cask`. Для новой cask нужны:

- нотаризованная сборка, проходящая Gatekeeper;
- `livecheck` (в шаблоне уже есть, `strategy :github_latest`);
- `zap` (в шаблоне уже есть);
- notability: 225 звёзд, 90 форков или 90 watchers при подаче автором; 75/30/30 при подаче со стороны. Репозиторий младше 30 дней обычно не рассматривают.

Процесс: форк `Homebrew/homebrew-cask`, файл `Casks/o/ocrat.rb`, `brew audit --cask --new --online ocrat`, `brew style --fix --cask ocrat`, PR. CI прогоняет установку и удаление.
