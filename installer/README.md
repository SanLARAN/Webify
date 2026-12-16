# Установщик Webify для Windows x64

`Webify-Setup.exe` объединяет локальный интерфейс на Rust и WebView2, анимированную модель Yste и пакет Windows Installer для текущего пользователя. Браузер берётся из готового ZIP той же версии. Программа использует папку `%LOCALAPPDATA%\Programs\Webify` по умолчанию и предлагает выбрать другую. Профиль браузера и модели хранятся отдельно в `%LOCALAPPDATA%\Webify`.

![Установщик с Yste](preview.png)

## Сборка

Выполняйте команды из корня репозитория в PowerShell. Нужны Rust с инструментами MSVC для x64, Windows SDK с компилятором ресурсов, Visual C++ Build Tools, .NET SDK 10 и Node.js. Для тестов интерфейса нужен Microsoft Edge.

```powershell
rustup toolchain install stable-x86_64-pc-windows-msvc
./installer/build.ps1 -Test
```

Скрипт берёт шесть файлов из `dist/Webify-Windows-x64.zip`. Если архива ещё нет, запустите `./tools/package.ps1 -Test -Setup` с зависимостями для сборки браузера. При первом запуске WiX устанавливается локально в `target/wix`. Для следующих сборок с заполненным кэшем доступен флаг `-Offline`.

Публикуйте `dist/Webify-Setup.exe` и `dist/Webify-Windows-x64.zip` в одном выпуске. Для автообновлений браузера по-прежнему требуются отдельные Webify.exe и Webify.exe.sig. Для каждого нового выпуска повышайте версию в Cargo.toml. Она определяет код продукта MSI.

## Дополнительные проверки

```powershell
./installer/payload.ps1 -TestPackage
./installer/test-msi.ps1
```

Тест устанавливает отдельный продукт WebifySetupTest с временными ярлыками, проверяет их цели и хеши файлов, удаляет тестовый продукт и проверяет сохранность постороннего файла. Встроенный тест `native_install_in_custom_folder` проверяет путь с кириллицей и отключённые ярлыки. Тест `verify_installed_assets` требует уже установленных локальных моделей и `target/llama-vulkan.zip`. Их запускают отдельно через Cargo с флагом `--include-ignored` после подготовки пакета для теста.

Исходники модели каски и анимации находятся в `tools/scene/hardhat.js` и `tools/scene/setup.js`. Статичный кадр в `site/portrait.png` используется при недоступном WebGL. Интерфейс работает без внешних веб-ресурсов. Опциональная установка локального чата загружает файлы с GitHub и Hugging Face и сверяет SHA-256 перед размещением.
