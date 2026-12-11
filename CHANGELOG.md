# История версий · Version history

## 0.5.8 — 2026-12-11

- Выбор лорбука: вместо выпадающего списка таверны поиск и две вкладки, "Лорбуки" и "Память". Лорбуки памяти (по умолчанию с `LTM` в названии, как у MemoryBooks) сгруппированы по персонажам, свежий чат сверху.
- В "Расширения → SLAYlorebooks" можно задать свои приписки для вкладки "Память". Любой лорбук переносится на другую вкладку вручную: "Выбрать", галочки, "В память" или "В лорбуки". Файл и название при этом не меняются.
- Удаление нескольких лорбуков сразу: "Выбрать", галочки, "Удалить…". Перед удалением показывается список с пометками, где лорбук используется, можно скачать копии одним zip-архивом, и нужно ввести число лорбуков.
- Поле таверны с лорбуками, включёнными для всех чатов, больше не спрятано за кнопкой и видно всегда. Кнопка теперь называется "Настройки WI" и открывает остальные общие настройки.
- Кнопка "Create" и удаление нескольких лорбуков больше не ждут, пока таверна заново скачает все настройки с пресетами и темами. На телефоне пауза после создания и удаления пропала.
- Галочки видны в любой теме и на айфоне: раньше при светлом акцентном цвете темы галочка на iOS была белой на белом.
- Lorebook picker: search and two tabs, "Lorebooks" and "Memory", replace SillyTavern's drop-down. Memory lorebooks (by default those with `LTM` in the name, as MemoryBooks names them) are grouped by character, newest chat first.
- "Extensions → SLAYlorebooks" has a field for your own Memory tags. Any lorebook can be moved to the other tab by hand: "Select", tick, "To memory" or "To lorebooks". The file and its name do not change.
- Deleting several lorebooks at once: "Select", tick, "Delete…". Before deleting you see the list with notes on where each lorebook is used, can download copies as one zip archive, and have to type the number of lorebooks.
- SillyTavern's field with the lorebooks that are on for all chats is no longer hidden behind a button and is always visible. The button is now called "WI settings" and opens the other global settings.

- The "Create" button and deleting several lorebooks no longer wait for SillyTavern to download all settings, presets and themes included, once more. On a phone the pause after creating and deleting is gone.
- Ticks are visible in any theme and on an iPhone: with a light theme accent colour the tick on iOS used to be white on white.

## 0.5.7 — 2026-12-02

- Цветная точка у записи в списке включает и выключает запись одним нажатием.
- Ключи и вторичные ключи сворачиваются нажатием на заголовок: вместо списка остаётся одна строка с ключами. Жёлтая плашка "Стоит проверить" сворачивается до строки с числом предупреждений. Оба выбора запоминаются для всех записей, по умолчанию всё открыто.
- "Все настройки ST": выпадающие списки (фильтр персонажей, триггеры) открываются поверх окна, а не под ним.
- "Вернуть как было" после "Аа→ regex" возвращает оба ключа, если они отличались только регистром (Fox и fox).
- "order по месту": лорбук, где order уже шли подряд от своего числа (100, 99, 98…), при перестановке нумеруется от этого числа, а не от 1000.
- Если пока открыто окно "Все настройки ST" другое расширение перезаписало лорбук, правки из окна переносятся в свежую версию, а старая копия больше не затирает файл.
- The coloured dot next to an entry in the list turns the entry on or off with one click.
- Keys and secondary keys fold by clicking their heading: one line of keys stays in place of the list. The yellow "Worth checking" box folds to a line with the number of warnings. Both choices are remembered for every entry; everything is open by default.
- "All ST settings": drop-down lists (character filter, triggers) open above the window, not underneath it.
- "Undo" after "Аа→ regex" brings back both keys when they differed only in case (Fox and fox).
- "Order follows the list": a lorebook whose orders already counted down from its own number (100, 99, 98…) is renumbered from that number on reorder, not from 1000.
- If another extension rewrites the lorebook while the "All ST settings" window is open, the edits made in the window go into the fresh version, and the old copy no longer overwrites the file.

## 0.5.6 — 2026-11-21

- MemoryBooks: у записей, которые она создала, в форме есть кнопка "Перегенерировать память" (или side prompt). Раньше эта кнопка была только в родном списке таверны, который расширение прячет. Нажатие передаётся самой MemoryBooks, её проверки и окно подтверждения остаются.
- Когда другое расширение перезаписывает открытый лорбук и перезагружает редактор (MemoryBooks после каждой памяти), панель больше не сбрасывает поиск, фильтр и галочки. Меняется только то, что изменилось в файле.
- Форма записи показывает новый текст сразу после того, как запись заменили снаружи.
- MemoryBooks: entries it created have a "Regenerate memory" (or side prompt) button in the form. It used to exist only in SillyTavern's native list, which the extension hides. The click goes to MemoryBooks itself, so its checks and its approval window stay.
- When another extension rewrites the open lorebook and reloads the editor (MemoryBooks after each memory), the panel no longer resets the search, the filter and the ticks. Only what changed in the file changes.
- The entry form shows the new text right after the entry is replaced from outside.

## 0.5.5 — 2026-11-19

- Кнопка "Аа→ regex" над ключами и вторичными ключами: все обычные ключи записи разом становятся regex со склонениями. Уже готовые regex и ключи с макросами не меняются. Нажатие на такой ключ открывает выбор окончаний, жёлтая точка отмечает слова, где склонение не угадать. "Вернуть как было" отменяет всё.
- В конструкторе новый тип "на -ь, как Ночь": раньше такие слова склонялись как "Конь". Слова на -о и -е (Небо, Море) больше не получают лишних окончаний.
- "Аа→ regex" button above the keys and the secondary keys: every plain key of the entry becomes a regex with endings at once. Keys that are already regex and keys with macros stay as they are. Clicking such a key shows the endings to choose from; a yellow dot marks words whose declension cannot be guessed. "Undo" reverts the whole step.
- The builder has a new type for words in -ь like Ночь, which used to decline like Конь. Words in -о and -е (Небо, Море) no longer get wrong endings.

## 0.5.4 — 2026-11-18

- Массовая правка: когда отмечено две записи и больше, справа сразу открываются настройки для всех выбранных, а не форма одной записи. Режим, позиция и шанс показывают то, что стоит у выбранных, или «разные».
- Пустой шанс в массовой правке больше не ставит 0%.
- Импорт файла с именем открытого лорбука: панель перечитывает его, следующая правка не затирает импорт.
- Значения из чужого лорбука (глубина, sticky, cooldown, шанс, UID) выводятся только как текст.
- Точные токены в списке видны сразу после перезагрузки страницы.
- Телефон: «+ Запись» открывает форму новой записи.
- Другая запись открывается с начала формы; клик по соседнему ключу не теряется, пока редактируется другой.
- Bulk edit: with two or more entries ticked the right side shows the settings for all of them instead of one entry's form. Mode, position and chance show what the ticked entries have, or "mixed".
- An empty chance in bulk edit no longer sets 0%.
- Importing a file named like the open lorebook: the panel reads it again, so the next edit does not overwrite the import.
- Values from someone else's lorebook (depth, sticky, cooldown, chance, UID) are shown as text only.
- Exact token counts appear in the list right after a page reload.
- Phones: "+ Entry" opens the new entry's form.
- Another entry opens from the top of the form; a click on a neighbouring key is not lost while another one is being edited.

## 0.5.3 — 2026-11-13

- Новая иконка: книга с искрой вместо 🛠 у выбора лорбука и в заголовке настроек. Искра розовая, когда расширение включено.
- Заголовок в «Расширениях» оформлен надписью SLAY, в списке расширений название с 💅.
- New icon: a book with a spark instead of 🛠 next to the lorebook selector and in the settings header. The spark turns pink while the extension is on.
- The header in "Extensions" uses the SLAY wordmark; the extension list shows the name with 💅.

## 0.5.2 — 2026-11-13

- Правка, набранная во время сохранения, больше не теряется. На телефоне правки сохраняются и при сворачивании браузера.
- Выключение расширения снова обновляет родной список таверны.
- Название записи не теряет курсор, когда запись становится папкой.
- Быстрее на больших лорбуках и телефонах: кнопки ↑↓, поиск, открытие лорбука; точные токены появляются по мере подсчёта.
- Телефоны: ключ, набранный без Enter, сохраняется; списки не закрываются из-за клавиатуры; поиск лорбука в окне переноса работает на iPhone.
- При переходе в родной список таверны открыта та же запись, и обратно.
- Таверна загружает один файл `bundle.js` вместо двадцати; клики внутри панели не тормозят остальную страницу.
- An edit typed while a save is in flight is no longer lost; phones also save when the browser goes to the background.
- Switching the extension off refreshes the native list again. The title keeps the cursor when an entry becomes a folder.
- Faster on large lorebooks and phones: step buttons, search, opening a lorebook; exact token counts appear as they are counted.
- Phones: a key typed without Enter is kept, menus survive the keyboard closing, the lorebook search in the transfer window works on iPhone.
- Switching to the native list keeps the open entry open, and back.
- SillyTavern loads one file, `bundle.js`, instead of twenty; clicks inside the panel no longer slow down the rest of the page.

## 0.5.1 — 2026-11-04

- Ширину окна на ПК можно менять: потянуть за край или выбрать размер в настройках. Там же кнопка сброса.
- Window width on PC can be changed: drag an edge or pick a size in the settings, which also have a reset button.

## 0.5.0 — 2026-11-04

Первая публичная версия. Что умеет расширение, написано в [README](README.md).

First public release. See the [README](README.en.md) for what it does.
