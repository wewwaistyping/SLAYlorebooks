# 💅📖 SLAYlorebooks

![SLAYlorebooks: a lorebook editor for SillyTavern](https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/hero.webp)

**[English](#what-it-does)** · **[Русский](#russian)** · **[Changelog](CHANGELOG.md)** · **[Telegram](https://t.me/wewwajai)**

A SillyTavern extension that replaces the entry list in the World Info / Lorebooks panel with two panes: a list with folders on the left, one open entry on the right. Large lorebooks stop lagging, and keys can be read, built and tested in place.

The file format is unchanged: a lorebook edited in SLAYlorebooks opens in plain SillyTavern without the extension.

![The list and an open entry](https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/editor-en.webp)

## What it does

### Lorebook picker

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/memory-en.webp" width="480" alt="The Memory tab of the lorebook picker"></p>

Replaces SillyTavern's drop-down: search by name and two tabs.

- **"Lorebooks" and "Memory".** Memory lorebooks live on their own tab, grouped by character, newest chat first. By default anything with `LTM` in its name counts as memory (that is how MemoryBooks names its lorebooks).
- **Your own tags.** In "Extensions → SLAYlorebooks" you can list, comma-separated, the words that send a lorebook to the Memory tab.
- **By hand.** "Select", tick, "To memory" or "To lorebooks" moves any lorebook to the other tab. Only its place in this list changes; the file and its name stay as they were.
- **Deleting several lorebooks.** "Select", tick, "Delete…". First you see the list of what will be deleted, with notes (open now, on for all chats, bound to the chat or the character) and a "Download their copies as one archive first" checkbox. Then you type the number of lorebooks, and only after that they are deleted.
- SillyTavern's field with the lorebooks that are on for all chats is always visible. The other global settings (scan depth, budget and so on) open with the "WI settings" button.

### List

- **Folders.** An entry whose title starts with `===` becomes a folder header; the entries after it belong to that folder. Folders collapse.
- **Search** across titles, keys and content.
- **Filters:** constants, by keyword, @D, empty, disabled.
- **Sorting:** custom order, priority as in ST, order, title, size, UID.
- **Exact token counts**, computed in the background by ST's tokenizer. Until a count is ready the number is prefixed with "≈".
- The coloured dot next to an entry turns it on or off with one click.
- ↑↓ keys move the selection; the list width is draggable.
- **Window width on PC.** Drag the left or right edge of the window; the width is remembered in the browser. "Extensions → SLAYlorebooks" has the size presets, a switch for dragging and a window size reset.

### Editor

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/keys-en.webp" width="480" alt="Keys of an entry shown as words with their endings"></p>

- Title, mode, position, depth, order, probability, keys, secondary keys, content with a token counter, recursion flags.
- Rare settings (groups, timers, character filter, scanning) open through the "All ST settings" button: that is ST's own form for a single entry.
- **Readable keys.** A regex is shown as "Волк ‹а|у|ом|е›". The "regex" button shows keys as stored in the file. Click a key to edit it, × removes it.
- **Key builder.** A word plus a declension type gives a regex in the `(?:^|[^а-яА-ЯёЁ])…(?:[^а-яА-ЯёЁ]|$)` style. The builder warns if such a key already exists.
- **All keys to regex.** The "Аа→ regex" button above the keys turns every plain key of the entry into a regex with endings at once. Click a key to change its endings; a yellow dot means the word does not tell its declension. "Undo" reverts the whole step.
- **Folding.** A long key list folds into one line when you click the "Keys" heading; the yellow "Worth checking" box folds to a line with the count. The choice is remembered for every entry.
- **Links.** Who this entry mentions, who mentions it, and whether recursion would actually pull them in (dotted means "it would not").
- **"+ Entry"** creates an entry after the selected one, inheriting its position, order and recursion flags.
- **"Duplicate"** puts a copy right after the entry. **"Delete"** asks first.
- **MemoryBooks.** The entries it created have its "Regenerate memory" button (or "Regenerate side prompt") right in the form.

### Order and transfer

- **Drag and drop** in the "Custom order" sort: entries, checked entries, whole folders.
- **↑↓ buttons** in the editor move an entry one step, crossing folder boundaries. On a folder header they move the whole folder. This is the phone replacement for dragging.
- **"Folder" selector** in the editor moves the entry to the end of a folder.
- **"order follows the list".** When the checkbox is on, order is renumbered automatically (1000, 999, … top to bottom) after every move, new entry and duplicate. It turns itself on only in lorebooks where order already runs consecutively; elsewhere it asks first.
- **"To lorebook…"** moves or copies an entry to the end of another lorebook. The entry is copied whole, including other extensions' fields. If the target's order runs consecutively, the numbering continues.

### Bulk edit

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/bulk-en.webp" width="760" alt="Bulk edit"></p>

Checkboxes on entries and folders, Shift+click selects a range, Esc clears the selection. Once two entries are ticked, the settings for all of them open on the right; on a phone the "Edit selected" button opens them. There you have folder, position in the list, another lorebook, mode, position and depth, probability, recursion flags, enable, disable, delete.

### Tester

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/tester-en.webp" width="760" alt="Tester"></p>

Paste a text or take the last chat messages and see what fires, on which word, and through which recursion chain.

- **"This lorebook" and "All active lorebooks"** are the quick check. It honours keys, secondary keys, recursion, `@@activate` and `@@dont_activate`, the character filter (characters, tags and personas), delay and scan depth (when the text comes from the chat). Probability, groups and budget are shown but not rolled.
- **"As in ST: full check"** runs ST's real scan as a dry run; messages and timers are untouched. It scans only the lorebooks active in the chat and receives the whole chat, with typed text appended as the newest message. Entries that matched by keys but did not make it into the prompt get a probable reason. Probability is rolled anew on every run, hence the "Again" button.

### Check

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/check-en.webp" width="480" alt="The Check tab"></p>

Lists entries that will not fire or will fire differently than intended: broken regex, a regex that can freeze the tab, empty keys, the same key in several entries, chance 0%, an entry tied to deleted characters, and more. Can check all lorebooks at once. Report only: it fixes nothing by itself.

### On a phone

One pane instead of two: the list, and a tap opens the entry.

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/phone-en.webp" width="760" alt="The list, the editor and the tester on a phone"></p>

## Requirements

- SillyTavern 1.19.0 or newer. Version 1.0.0 was tested on 1.19.0 and 1.20.1 in Chrome on desktop, and on an iPhone.
- The interface is in English and Russian and follows SillyTavern's language: Russian if SillyTavern is set to Russian (or no language is picked and the browser is Russian), English otherwise.
- The key builder declines Russian words. For Latin words it offers "as is" and "+ s for plural".

## Install

**From SillyTavern.** Extensions → Install extension, paste the repository URL:

```
https://github.com/wewwaistyping/SLAYlorebooks
```

**By hand.** Put the folder into `SillyTavern/public/scripts/extensions/third-party/` so that `third-party/SLAYlorebooks/manifest.json` exists, then reload SillyTavern. An extra nesting level (`SLAYlorebooks/SLAYlorebooks/`) is the usual reason the extension does not show up.

SLAYlorebooks is on by default. Open the lorebook panel (the book icon) and pick a lorebook. The book button next to the lorebook selector brings the native list back; the same switch is in "Extensions → SLAYlorebooks".

## What happens to your files

- Opening and browsing a lorebook writes nothing.
- SLAYlorebooks reads the lorebook straight from the file and saves it with the same request ST uses (`/api/worldinfo/edit`), 0.7 s after an edit. On a phone: after 2 s, or at once when you leave the field.
- Only the fields you edited change. Reordering changes `displayIndex`, and with "order follows the list" on, `order` too. The "All ST settings" form fills in missing template fields on save, exactly like the native editor; if you change nothing there, the entry stays as it was.
- If someone else saves the lorebook (MemoryBooks, for example), SLAYlorebooks takes their version and lays its own unsaved entries on top. If another extension took its copy of the lorebook before you edited it and then saved that old copy (this is how MemoryBooks writes a memory), your edits and new entries go back into the file. This works for the lorebook open in the panel and for the ones you have just left. The exception is MemoryBooks side prompts with history: edits made while those are generating can still be lost.
- If a save fails, SLAYlorebooks retries and refuses to switch lorebooks until the edits have reached the server.
- The line under the tabs shows whether your edits have reached the file: "Saved", "Unsaved edits…" or "Not saved".
- A lorebook with broken entries (keys that are not a list, text that is not a string) still opens, and nothing in the file changes until you edit it.

Deleting an entry cannot be undone; there is no edit history. Export the lorebook before bulk changes. Deleting lorebooks is permanent too: the "Download their copies as one archive first" checkbox saves them to a zip before they go.

## If something broke

"Extensions → SLAYlorebooks → Show the report", then "Copy the report" or "Download the report", and send it to me with a couple of words about what you did. It holds the last 200 lorebook actions of this visit and of the previous one: entry numbers, sizes and what happened, plus the versions, the browser and the list of other extensions. No texts, keys or titles. The journal stays in your browser, is never sent on its own, and can be switched off in the same place.

## Limitations

- SLAYlorebooks relies on ST internals, not only the public API, so a new SillyTavern release may break it. On versions older than 1.19.0 SillyTavern refuses to load the extension and says why.
- In group chats the quick tester modes do not evaluate the character filter. The "As in ST" mode handles it the way SillyTavern does.
- No drag and drop on touch screens; the ↑↓ buttons replace it.

## How it works

- The UI lives in a shadow DOM. SillyTavern's page has hundreds of `:has()` CSS rules that make any DOM change cost tens of milliseconds; inside the shadow root the same change costs about one.
- The panel is absolutely positioned and isolated with `contain: strict`, so edits inside it never re-lay out SillyTavern's page.
- A custom `<lbw-select>` element replaces `<select>`: in Chrome any `<select>` inside a shadow root slowed down every layout.
- Exact token counts are kept in the browser's localStorage, keyed by tokenizer, so after a page reload the tokens are not counted on the server again.
- While SLAYlorebooks is on, ST skips building its hidden entry list on lorebook switch. Before the native export, rename, duplicate and delete buttons, SLAYlorebooks saves its edits and loads the lorebook into the native editor.
- SillyTavern loads a single file, `bundle.js`. The sources are `index.js` and `src/`; after editing them, `node build.mjs` rebuilds it (it needs webpack, which SillyTavern itself ships).

Version history: [CHANGELOG.md](CHANGELOG.md). License: [AGPL-3.0](LICENSE).

---

<a name="russian"></a>

# На русском

Расширение для SillyTavern. Заменяет список записей в панели лорбуков на две панели: слева список с папками, справа одна открытая запись. Большие лорбуки перестают тормозить, а ключи можно читать, собирать и проверять прямо на месте.

Формат файлов не меняется: лорбук, отредактированный в SLAYlorebooks, открывается в обычной таверне и без расширения.

![Список и открытая запись](https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/editor-ru.webp)

## Что умеет

### Выбор лорбука

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/memory-ru.webp" width="480" alt="Вкладка Память в выборе лорбука"></p>

Вместо выпадающего списка таверны: поиск по названию и две вкладки.

- **"Лорбуки" и "Память".** Лорбуки памяти лежат на отдельной вкладке и сгруппированы по персонажам, внутри группы свежий чат сверху. По умолчанию памятью считается всё, в названии чего есть `LTM` (так называет свои лорбуки MemoryBooks).
- **Свои приписки.** В "Расширения → SLAYlorebooks" можно перечислить через запятую слова, по которым лорбук попадает в память.
- **Вручную.** "Выбрать", галочки, "В память" или "В лорбуки" переносят любой лорбук на другую вкладку. Меняется только место в этом списке, файл и название остаются как были.
- **Удаление нескольких лорбуков.** "Выбрать", галочки, "Удалить…". Сначала показывается список того, что удалится, с пометками (открыт сейчас, включён для всех чатов, привязан к чату или персонажу) и галочкой "Сначала скачать их копии одним архивом". Потом нужно ввести число лорбуков, и только после этого они удаляются.
- Поле таверны с лорбуками, включёнными для всех чатов, всегда на виду. Остальные общие настройки (глубина сканирования, бюджет и прочее) открывает кнопка "Настройки WI".

### Список

- **Папки.** Запись, чьё название начинается с `===`, становится заголовком папки, следующие записи лежат в ней. Папки можно сворачивать.
- **Поиск** по названию, ключам и тексту.
- **Фильтры:** константы, по ключам, @D, пустые, выключенные.
- **Сортировки:** свой порядок, приоритет как в ST, order, название, размер, UID.
- **Токены** точные, их считает токенизатор ST в фоне. Пока число не готово, перед ним стоит "≈".
- Цветная точка у записи включает и выключает её одним нажатием.
- Клавиши ↑↓ двигают выбор, ширину списка можно тянуть мышью.
- **Ширина окна на ПК.** Окно можно тянуть за левый или правый край, ширина запоминается в браузере. В "Расширения → SLAYlorebooks" можно выбрать размер, отключить перетаскивание и сбросить размер окна.

### Редактор

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/keys-ru.webp" width="480" alt="Ключи записи: слово и его окончания"></p>

- Название, режим, позиция, глубина, порядок, шанс, ключи, вторичные ключи, текст со счётчиком токенов, флаги рекурсии.
- Редкие настройки (группы, таймеры, фильтр персонажей, сканирование) открывает кнопка "Все настройки ST": это родная форма ST для одной записи.
- **Читаемые ключи.** Regex показывается как "Волк ‹а|у|ом|е›". Кнопка "regex" показывает ключи как они записаны в файле. Клик по ключу открывает его правку, × удаляет.
- **Конструктор ключа.** Слово и тип склонения дают regex в стиле `(?:^|[^а-яА-ЯёЁ])…(?:[^а-яА-ЯёЁ]|$)`. Конструктор предупреждает, если такой ключ уже есть.
- **Все ключи в regex.** Кнопка "Аа→ regex" над ключами делает regex со склонениями из всех обычных ключей записи сразу. Нажмите на ключ, чтобы сменить окончания; жёлтая точка значит, что склонение не угадать по слову. "Вернуть как было" отменяет всё разом.
- **Сворачивание.** Длинный список ключей сворачивается в одну строку нажатием на заголовок "Ключи", жёлтая плашка "Стоит проверить" сворачивается до строки с числом. Выбор запоминается для всех записей.
- **Связи.** Показывают, кого запись упоминает и кто упоминает её, и подтянет ли рекурсия на самом деле (пунктир значит "не подтянет").
- **"+ Запись"** создаёт запись после выбранной с её позицией, order и флагами рекурсии.
- **"Дублировать"** ставит копию сразу после записи. **"Удалить"** сначала спрашивает.
- **MemoryBooks.** У записей, которые она создала, прямо в форме есть её кнопка "Перегенерировать память" (или side prompt).

### Порядок и перенос

- **Перетаскивание мышью** в сортировке "Свой порядок": записи, отмеченные записи, папки целиком.
- **Кнопки ↑↓** в редакторе двигают запись на одну позицию и через границу папки. У заголовка папки двигают папку целиком. Это замена перетаскиванию на телефоне.
- **Выбор "Папка"** в редакторе переносит запись в конец папки.
- **"order по месту в списке".** Когда галочка включена, order пересчитывается сам (1000, 999, … сверху вниз) после каждой перестановки, новой записи и дубля. Сама она включается только там, где order уже идёт подряд, в остальных лорбуках спрашивает разрешение.
- **"В лорбук…"** переносит или копирует запись в конец другого лорбука. Запись копируется целиком, со служебными полями других расширений. Если в целевом лорбуке order идёт подряд, нумерация продолжается.

### Массовая правка

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/bulk-ru.webp" width="760" alt="Массовая правка"></p>

Галочки у записей и папок, Shift+клик выделяет диапазон, Esc снимает выделение. Как только отмечены две записи, справа открываются настройки сразу для всех, на телефоне их открывает кнопка "Править выбранные". Там папка, место, другой лорбук, режим, позиция и глубина, шанс, флаги рекурсии, включить, выключить, удалить.

### Тестер

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/tester-ru.webp" width="760" alt="Тестер"></p>

Вставляете текст или берёте последние сообщения чата и видите, что сработает, на каком слове и через какую цепочку рекурсии.

- **"Этот лорбук" и "Все активные лорбуки"** – быстрая проверка. Учитывает ключи, вторичные ключи, рекурсию, `@@activate` и `@@dont_activate`, фильтр персонажей (сами персонажи, теги и персоны), delay и глубину сканирования (если текст взят из чата). Шанс, группы и бюджет показывает, но не разыгрывает.
- **"Как в ST: полная проверка"** запускает настоящее сканирование ST вхолостую, сообщения и таймеры не меняются. Сканирует только лорбуки, активные в чате, и получает весь чат, а набранный текст идёт новым сообщением поверх него. Для записей, которые совпали по ключам, но не попали в промпт, пишет вероятную причину. Шанс разыгрывается заново при каждом прогоне, для этого есть кнопка "Ещё раз".

### Проверка

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/check-ru.webp" width="480" alt="Вкладка Проверка"></p>

Показывает записи, которые не сработают или сработают не так, как задумано: сломанный regex, regex, на котором может зависнуть вкладка, пустые ключи, один и тот же ключ в нескольких записях, шанс 0%, привязка к удалённым персонажам и другое. Умеет проверить все лорбуки разом. Только отчёт: сама ничего не исправляет.

### На телефоне

Вместо двух панелей одна: список, по нажатию открывается запись.

<p align="center"><img src="https://raw.githubusercontent.com/wewwaistyping/SLAYlorebooks/readme-media/phone-ru.webp" width="760" alt="Список, редактор и тестер на телефоне"></p>

## Требования

- SillyTavern 1.19.0 или новее. Версия 1.0.0 проверена на 1.19.0 и 1.20.1 в Chrome на ПК и на айфоне.
- Интерфейс на русском и английском. Язык задаёт таверна: при русском (или если язык не выбран, а браузер русский) всё на русском, при любом другом на английском.

## Установка

**Через таверну.** Extensions → Install extension, вставить адрес репозитория:

```
https://github.com/wewwaistyping/SLAYlorebooks
```

**Вручную.** Положить папку в `SillyTavern/public/scripts/extensions/third-party/`, чтобы получилось `third-party/SLAYlorebooks/manifest.json`, и перезагрузить таверну. Лишняя вложенность (`SLAYlorebooks/SLAYlorebooks/`) – частая причина, почему расширение не видно.

SLAYlorebooks включается сам. Откройте панель лорбуков (иконка книги) и выберите лорбук. Кнопка с книгой рядом с выбором лорбука возвращает родной список, то же самое есть в "Расширения → SLAYlorebooks".

## Что происходит с вашими файлами

- Открытие и просмотр лорбука ничего не записывают.
- SLAYlorebooks читает лорбук прямо из файла и сохраняет его тем же запросом, что ST (`/api/worldinfo/edit`), через 0,7 с после правки. На телефоне: через 2 с или сразу, как только выходишь из поля.
- Меняются только поля, которые вы правили. Перестановка записей меняет `displayIndex`, а при включённой галочке "order по месту" ещё и `order`. Форма "Все настройки ST" при сохранении дописывает записи недостающие поля из шаблона ST, как и родной редактор; если в ней ничего не менять, запись остаётся как была.
- Если лорбук сохранил кто-то другой (например, MemoryBooks), SLAYlorebooks берёт его версию и накладывает сверху свои несохранённые записи. Если другое расширение взяло копию лорбука раньше, чем вы его поправили, и сохранило эту старую копию (так пишет память MemoryBooks), ваши правки и новые записи возвращаются в файл. Это работает для лорбука, открытого в панели, и для тех, из которых вы только что ушли. Исключение: дополнительные промпты MemoryBooks с историей, там правки, сделанные во время генерации, могут пропасть.
- Если сохранить не вышло, SLAYlorebooks повторяет попытку и не даёт переключить лорбук, пока правки не уйдут на сервер.
- В строке под вкладками видно, дошли ли правки до файла: "Сохранено", "Есть правки…" или "Не сохранено".
- Лорбук со сломанными записями (ключи не списком, текст не строкой) всё равно открывается, и в файле ничего не меняется, пока вы сами что-то не поправите.

Удаление записи отменить нельзя, истории правок нет. Перед массовыми изменениями лучше сделать экспорт лорбука. Удаление лорбуков тоже навсегда: галочка "Сначала скачать их копии одним архивом" сохраняет их в zip перед удалением.

## Если что-то сломалось

"Расширения → SLAYlorebooks → Показать отчёт", потом "Скопировать отчёт" или "Скачать отчёт", и пришлите его мне с парой слов о том, что вы делали. В нём 200 последних действий с лорбуками за этот заход и за прошлый: номера записей, размеры и что произошло, а ещё версии, браузер и список других расширений. Текстов, ключей и названий там нет. Журнал лежит в вашем браузере, сам никуда не отправляется, выключается там же.

## Ограничения

- SLAYlorebooks опирается на внутренние функции ST, а не только на публичный API, поэтому новая версия таверны может его сломать. На версии старше 1.19.0 таверна не запустит расширение и покажет причину.
- В групповых чатах быстрые режимы тестера не проверяют фильтр персонажей. Режим "Как в ST" учитывает его как сама таверна.
- На сенсорных экранах нет перетаскивания, вместо него кнопки ↑↓.

## Как устроено

- Интерфейс живёт в Shadow DOM. На странице таверны сотни CSS-правил с `:has()`, из-за них любое изменение страницы стоит десятки миллисекунд, внутри shadow root – около одной.
- Панель позиционирована абсолютно и изолирована через `contain: strict`, поэтому правки в ней не пересчитывают страницу таверны.
- Вместо `<select>` используется свой элемент `<lbw-select>`: в Chrome любой `<select>` внутри shadow root замедлял каждую раскладку.
- Точные токены запоминаются в localStorage браузера с привязкой к токенизатору, поэтому после перезагрузки страницы токены не пересчитываются на сервере заново.
- Пока SLAYlorebooks включён, ST не строит свой скрытый список при смене лорбука. Перед родными кнопками экспорта, переименования, дубля и удаления SLAYlorebooks сохраняет правки и загружает лорбук в родной редактор.
- Таверна загружает один файл `bundle.js`. Исходники лежат в `index.js` и `src/`; после правок его пересобирает `node build.mjs` (нужен webpack, он есть в самой таверне).

История версий: [CHANGELOG.md](CHANGELOG.md). Лицензия: [AGPL-3.0](LICENSE).
