# ChatCore for Windows 0.1.0

Windows-клиент ChatCore на WinUI 3 и .NET 10. Это pre-release 0.1.0: в этой версии основной фокус — аккаунт, список диалогов, личные сообщения и базовое realtime-подключение.

## Технологии

- Приложение публикуется как обычный unpackaged EXE (`WindowsPackageType=None`); MSIX не создаётся. Установщик EXE собирается отдельно через Inno Setup.

- C# / .NET 10
- WinUI 3 / Windows App SDK 1.8
- Windows 10 1809+ и Windows 11 (x64)
- `HttpClient` + `System.Text.Json` для REST API
- `ClientWebSocket` для realtime
- Windows DPAPI для шифрования сохранённого токена текущим пользователем

## Возможности 0.1.0

- Вход по email или имени пользователя.
- Регистрация по email, имени пользователя и паролю с обязательным подтверждением email шестизначным кодом.
- Повторная отправка кода подтверждения email.
- Запоминание сессии с шифрованием токена через DPAPI.
- Получение списка чатов и истории сообщений.
- Отправка текстовых сообщений.
- Поиск пользователей и создание личного диалога.
- WebSocket-подключение к чату и отдельное подключение Presence.
- Тёмная / светлая тема и RU / EN интерфейс.
- Обработка ошибок сети, API и истёкшей сессии.

## Требования для сборки

- Visual Studio 2026.
- .NET 10 SDK.
- Workload **Разработка приложений для Windows**.
- Windows App SDK 1.8 (пакет восстанавливается через NuGet).

## Запуск

1. Открой `ChatCore.sln`.
2. Выбери `Debug` и `x64`.
3. Установи `ChatCore.App` как Startup Project.
4. Выполни восстановление NuGet-пакетов.
5. Собери Solution и нажми F5.

## Создание установщика EXE

Для создания `ChatCoreInstaller.exe` запусти `Build-Installer.bat` из корня проекта. Нужны .NET 10 SDK, workload разработки Windows-приложений и Inno Setup 6. Готовый установщик появится в `installer-output\ChatCoreInstaller.exe`. Подробности — в [`installer/README.md`](installer/README.md).

Установщик включает self-contained публикацию Windows App SDK, поэтому отдельная установка Windows App Runtime на целевом ПК не требуется. Размер установщика будет больше обычной framework-dependent сборки.

## Регистрация и подтверждение email

- Имя пользователя: 3–24 символа, только латинские `a-z`, цифры `0-9` и `_`.
- Пароль: 10–128 символов.
- После регистрации Worker отправляет шестизначный код на email. До подтверждения вход недоступен.
- Код подтверждается через `/api/v1/auth/verify-email`; повторная отправка — `/api/v1/auth/resend-verification`. После успешного подтверждения Worker возвращает access token и клиент открывает сессию.

## API

Базовый адрес Worker задаётся в `ChatCore.App/Services/ChatCoreApiClient.cs`:

`https://chatcore-api.leonidzarenko325.workers.dev/`

Пути REST API собраны в одном месте — `ChatCore.App/Services/ApiRoutes.cs`. Там же находятся realtime-пути:

- `/api/v1/chats/{chatId}/realtime`
- `/api/v1/realtime/presence`

Подробности и ожидаемые REST-контракты описаны в [`docs/API-INTEGRATION.md`](docs/API-INTEGRATION.md). Перед публичным релизом необходимо выполнить интеграционную проверку на развёрнутом Worker: локальная среда разработки не имеет доступа к Cloudflare Worker и не может подтвердить совпадение всех REST-маршрутов и JSON-полей.

## Безопасность

- Токен не записывается в открытом виде: DPAPI шифрует его для текущего пользователя Windows.
- В проекте нет встроенных API-секретов или паролей.
- TLS-проверка HTTPS/WSS не отключается.
- Не добавляй JWT, внутренние секреты Worker или ключи подписи в Git.

## Пока не входит в 0.1.0

Файловые вложения, голосовые и видеозвонки, групповые административные функции, каналы, боты и расширенная система друзей.
