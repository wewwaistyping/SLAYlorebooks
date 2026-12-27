# История версий · Version history

## 1.0.0 — 2026-12-27

- Отчёт для багрепорта: "Расширения → SLAYlorebooks → Показать отчёт". В нём 200 последних действий с лорбуками за этот заход и за прошлый, без текстов, ключей и названий. Его можно скопировать или скачать файлом. Отчёт лежит в браузере и сам никуда не отправляется, журнал можно выключить.
- MemoryBooks берёт копию лорбука до запроса к модели и сохраняет её вместе с готовой памятью. Правки и новые записи, сделанные в открытом лорбуке, пока модель думала, раньше при этом пропадали. Теперь остаются и память, и правки. Исключение: дополнительные промпты MemoryBooks с историей, там правки, сделанные во время генерации, по-прежнему могут пропасть.
- Исправлено: если скрипт или быстрый ответ несколько раз подряд менял лорбук, открытый в окне (`/createentry`, `/setentryfield`), оставалось только последнее изменение. Теперь остаются все.
- Исправлено: правка пропадала, если сразу после неё открыть другой лорбук, а таверна или другое расширение (скрипт, MemoryBooks) в этот момент дописывали в прежний свою старую копию. Теперь прежний лорбук тоже под присмотром: и правка, и чужая запись остаются.
- Исправлено: родная кнопка "переименовать" (а с ней копия и экспорт) могла взять старое содержимое лорбука, если MemoryBooks писал в него, пока в окне был открыт другой.
- Перенос записи на медленной связи: второй перенос ждёт конца первого, а запись, которую ты правишь во время переноса, не удаляется. Удаление галочками не трогает записи, которые поменялись, пока висел вопрос.
- SillyTavern 1.20: фильтр персонажей у записи теперь хранится списком (персонажи, теги, персоны, у каждого "один из", "обязательно" или "исключить"). Расширение понимает оба вида, новый и прежний.
- Исправлено на SillyTavern 1.20: если в окне "Все настройки ST" поменять у записи только фильтр персонажей, правка пропадала после закрытия окна.
- Тестер и проверка лорбука учитывают новый фильтр, в том числе персоны: запись, которую фильтр отрежет, попадает в "Совпали, но не включатся", а запись, привязанная к удалённым персонажам, получает предупреждение.
- SillyTavern 1.20: таверна больше не может своим отложенным сохранением откатить правку, сделанную в первую секунду после открытия лорбука, а лорбук, удалённый родной кнопкой, не появляется снова.
- Лорбук со сломанной записью (ключи не списком, текст не строкой, запись без своего номера) больше не ломает окно. Раньше на экране оставался список прошлого лорбука. Теперь такой лорбук открывается, при открытии файл не меняется.
- Исправлено: специально испорченный чужой лорбук мог выполнить свой код при открытии записи.
- Тестер и связи записей не запускают regex-ключи, на которых вкладка может зависнуть (повтор внутри повтора, обратные ссылки). Проверка лорбука такие ключи помечает.
- Макросы, которые меняют переменные (`{{setvar}}` и похожие), в ключах больше не выполняются от одного просмотра записи.
- Когда лорбук в тот же момент сохраняет другое расширение (например MemoryBooks): его новая запись не пропадает из-за твоего удаления или твоей новой записи с тем же номером, ключ, который ты как раз правишь, сохраняется, а текст записи, переписанной снаружи, сразу обновляется в форме.
- Родные кнопки таверны (переименовать, копия, экспорт, удалить) работают с тем лорбуком, который выбран, даже если он ещё грузится, и с тем содержимым, которое видно в окне.
- "order по месту в списке" не переходит к новому лорбуку с именем удалённого и сам снимается с пометкой, если order записей в файле по большей части уже не идёт подряд. Свёрнутые папки и последняя открытая запись забываются вместе с удалённым лорбуком.
- Окно "Все настройки ST": если ничего не менять, запись не пересохраняется, а вторичные ключи, выключенные в импортированной записи, сами не включаются.
- Ключ с запятой внутри (бывает в импортированных лорбуках) не распадается на два, если на него просто нажать.
- "Create": вопрос о перезаписи появляется и когда имя отличается только пробелом в конце.
- Удаление нескольких лорбуков: в пометках видно, что лорбук основной у других персонажей, а после скачивания копий есть напоминание проверить, что архив сохранился.
- Перенос записи в другой лорбук подгоняет её order, только если там три и больше записей идут подряд (раньше хватало двух).
- iPad в альбомной ориентации и Moving UI: окно не заезжает под верхнюю панель.
- Телефон: промах мимо галочки больше не выключает запись, а сохранение лорбука другим расширением не перерисовывает список, пока панель закрыта.
- Тестер больше не запоминает в браузере текст, взятый из чата.
- Исправлено: если другое расширение просило перечитать лорбук, а связь была медленной, правка, сохранённая за это время, могла откатиться к старому тексту. То же с записью, которую MemoryBooks добавил, пока лорбук открывался.
- Исправлено: у лорбука, открытого сразу после запуска таверны, вместо числа токенов у части записей мог насовсем остаться прочерк, а сумма выходила меньше настоящей.
- Лорбуки, где записи лежат списком (так пишут некоторые конвертеры), теперь открываются.
- Лорбук, который расширение не может прочитать, снова можно удалить родной кнопкой.
- Новая запись и копия встают сразу после выбранной и в лорбуках, где у всех записей одинаковое место в списке.
- После выключения расширения родной список показывает то же, что было на экране.
- Когда другое расширение меняет ключи записи, пока в форме стоит курсор, список ключей обновляется сразу, и крестик удаляет именно тот ключ, на который нажали.
- A report for bug reports: "Extensions → SLAYlorebooks → Show the report". It holds the last 200 lorebook actions of this visit and of the previous one, without texts, keys or titles. It can be copied or downloaded as a file. It stays in the browser and is never sent on its own; the journal can be switched off.
- MemoryBooks takes a copy of the lorebook before it asks the model and saves that copy with the finished memory in it. Edits and new entries made in the open lorebook while the model was thinking used to be lost. Now both the memory and the edits stay. The exception is MemoryBooks side prompts with history: edits made while those are generating can still be lost.
- Fixed: when a script or a quick reply changed the lorebook open in the window several times in a row (`/createentry`, `/setentryfield`), only the last change stayed. Now all of them stay.
- Fixed: an edit was lost when another lorebook was opened right after it, and SillyTavern or another extension (a script, MemoryBooks) was still writing its own older copy into the previous one. The previous lorebook is now looked after as well: both the edit and the other side's entry stay.
- Fixed: SillyTavern's own "rename" button (duplicate and export too) could take old content of a lorebook if MemoryBooks wrote to it while another one was open in the window.
- Moving entries on a slow connection: a second move waits for the first, and an entry you edit during the move is not deleted. Deleting ticked entries leaves alone the ones that changed while the question was on screen.
- SillyTavern 1.20: an entry's character filter is now stored as a list (characters, tags, personas, each "one of", "required" or "excluded"). The extension reads both forms, the new and the old one.
- Fixed on SillyTavern 1.20: changing only the character filter of an entry in the "All ST settings" window was lost when the window closed.
- The tester and the lorebook check follow the new filter, personas included: an entry the filter keeps out goes to "Matched, but will not activate", and an entry tied to deleted characters gets a warning.
- SillyTavern 1.20: its delayed save can no longer undo an edit made in the first second after a lorebook is opened, and a lorebook deleted with the native button does not come back.
- A lorebook with a broken entry (keys that are not a list, text that is not a string, an entry without its own number) no longer breaks the window. The previous lorebook's list used to stay on screen. Such a lorebook now opens, and opening it does not change the file.
- Fixed: a deliberately malformed lorebook from someone else could run its own code when an entry was opened.
- The tester and the entry links do not run regex keys that can freeze the tab (a repeat inside a repeat, backreferences). The lorebook check flags them.
- Macros that change variables (`{{setvar}}` and the like) in keys no longer run just because an entry is viewed.
- When another extension (MemoryBooks, for one) saves the lorebook at the same moment: its new entry is not lost to your delete or to your new entry with the same number, the key you are editing right then is saved, and the text of an entry rewritten from outside is updated in the form at once.
- SillyTavern's own buttons (rename, duplicate, export, delete) act on the lorebook that is selected, even while it is still loading, and on the content the window shows.
- "order follows the list" does not pass to a new lorebook named like a deleted one, and switches itself off, with a note, when most orders in the file no longer count down in a row. Folded folders and the last opened entry are forgotten together with a deleted lorebook.
- "All ST settings" window: with nothing changed the entry is not saved again, and secondary keys switched off in an imported entry do not switch themselves on.
- A key with a comma in it (found in imported lorebooks) does not fall apart into two when it is merely clicked.
- "Create": the overwrite question also appears when the name differs only by a space at the end.
- Deleting several lorebooks: the notes show when a lorebook is the main one of other characters, and after the copies are downloaded there is a reminder to check that the archive was saved.
- Moving an entry to another lorebook adjusts its order only when three or more entries there count down in a row (two used to be enough).
- iPad in landscape and Moving UI: the window no longer slides under the top bar.
- Phone: a near miss on the tick box no longer switches the entry off, and a save by another extension does not redraw the list while the panel is closed.
- The tester no longer keeps text taken from the chat in the browser.
- Fixed: when another extension asked to re-read the lorebook over a slow connection, an edit saved in the meantime could fall back to the old text. The same went for an entry MemoryBooks added while the lorebook was opening.
- Fixed: in a lorebook opened right after SillyTavern starts, some entries could be left with a dash instead of their token count for good, and the total came out too low.
- Lorebooks whose entries are stored as a list (some converters write them so) now open.
- A lorebook the extension cannot read can be deleted with SillyTavern's own button again.
- A new entry and a copy land right after the selected one also in lorebooks where all entries share the same place in the list.
- After the extension is switched off, SillyTavern's list shows the same content that was on screen.
- When another extension changes an entry's keys while the cursor is in the form, the key list is updated at once, and the cross removes the key you pressed.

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

First public release. See the [README](README.md#english) for what it does.
