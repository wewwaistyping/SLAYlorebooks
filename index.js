import './src/select.js';
import { world_names, world_info, selected_world_info, worldInfoCache, showWorldEditor, createWorldInfoEntry, reloadEditor, deleteWorldInfo, updateWorldInfoList, getFreeWorldName } from '../../../world-info.js';
import { extension_settings, extensionNames } from '../../../extensions.js';
import { saveSettingsDebounced, getRequestHeaders, eventSource, event_types, displayVersion } from '../../../../script.js';
import { Popup } from '../../../popup.js';
import { getSanitizedFilename, checkOverwriteExistingData } from '../../../utils.js';
import { t as stT } from '../../../i18n.js';
import { store, onStore, openBook, closeBook, flush, unsaved, writingClosed, settled, scheduleSave, getEntry, entries, setField, markDirty, toCache } from './src/store.js';
import { createList } from './src/list.js';
import { createEditor } from './src/editor.js';
import { createTester } from './src/tester.js';
import { checkBook, bookIssues } from './src/check.js';
import { createCheckPane } from './src/checkpane.js';
import { insertAfter, inheritSettings, moveEntries, renumberOrders, setOrderMode, looksOrdered, orderFollowsPosition, recheckOrderMode } from './src/order.js';
import { createBulk } from './src/bulk.js';
import { createBookPicker, DEFAULT_MEM_PREFIXES } from './src/books.js';
import { tokenSum, requestTokens, onTokens, forgetQueue } from './src/tokens.js';
import { esc, tokLabel, isSeparator, plural, prefs, savePrefs, debounce } from './src/util.js';
import { tr } from './src/i18n.js';
import { note, noteError, setJournal, report } from './src/journal.js';
import manifest from './manifest.json';

const MODULE = 'lorebookWorkbench';
const settings = () => (extension_settings[MODULE] ??= { enabled: true });

let slot, host, shadow, root, $wi, list, editor, tester, checkPane, bulk, picker;
let bulkOpen = false;
let orderHintShown = false;
let tab = 'list';
let pendingSelect = null;
let nativeStale = false;
let nativeShown = null;
/** The extension's own handler of the native lorebook list; never muted (see muteNativeBookSwitch). */
let onNativeChange = null;
let massBusy = false;
let pickRow = null;
let renameFrom = null;
let knownNames = new Set();
let creating = false;

function rootHTML() {
    return `
    <div class="lbw-head">
        <div class="lbw-tabs" role="tablist">
            <button type="button" role="tab" data-tab="list" class="lbw-on">${tr('Записи')}</button>
            <button type="button" role="tab" data-tab="test">${tr('Тестер')}</button>
            <button type="button" role="tab" data-tab="check" title="${tr('Проверить, все ли записи могут сработать')}">${tr('Проверка')}<b class="lbw-tab-n"></b></button>
        </div>
        <span class="lbw-stats"></span>
        <span class="lbw-save"></span>
        <span class="lbw-sp"></span>
        <button type="button" class="lbw-btn" data-act="new" title="${tr('Новая запись после выбранной, с её настройками позиции и рекурсии')}">${tr('+ Запись')}</button>
        <button type="button" class="lbw-btn" data-act="top" title="${tr('Показать глобальные настройки WI: глубина сканирования, бюджет и прочее')}"><span class="lbw-long">${tr('Настройки WI')}</span><span class="lbw-short">⚙ WI</span></button>
    </div>
    <div class="lbw-main" data-pane="list">
        <aside class="lbw-list"></aside>
        <div class="lbw-split" title="${tr('Потяни, чтобы изменить ширину списка')}"></div>
        <section class="lbw-editor"></section>
        <section class="lbw-bulk" hidden></section>
    </div>
    <div class="lbw-test" data-pane="test" hidden></div>
    <div class="lbw-checkpane" data-pane="check" hidden></div>
    <div class="lbw-pm" hidden></div>`;
}

// ---------- selection & refresh ----------
/** reveal=false leaves a narrow screen on the list (the user is still ticking entries there). */
function showBulk(on, { reveal = true } = {}) {
    bulkOpen = on;
    root.querySelector('.lbw-bulk').hidden = !on;
    root.querySelector('.lbw-editor').hidden = on;
    if (on) { bulk.render(); if (reveal) root.querySelector('.lbw-main').classList.add('lbw-show-ed'); }
}

function select(uid, { keepFocus = false } = {}) {
    if (bulkOpen) showBulk(false);
    if (uid == null || !getEntry(uid)) { editor.render(null); return; }
    list.setSelected(uid, { scroll: true });
    editor.render(uid);
    prefs().lastUid[store.name] = uid;
    savePrefs();
    root.querySelector('.lbw-main').classList.add('lbw-show-ed');
    if (keepFocus) root.querySelector('.lbw-rows')?.focus();
}

const updateStats = debounce(() => {
    const el = root.querySelector('.lbw-stats');
    if (!store.data) { el.textContent = ''; return; }
    const all = entries();
    const seps = all.filter(isSeparator).length;
    const n = all.length - seps;
    const tok = tokenSum(all.map(e => e.content));
    el.textContent = `${n} ${plural(n, 'запись', 'записи', 'записей')}${seps ? ` · ${seps} ${plural(seps, 'папка', 'папки', 'папок')}` : ''} · ${tokLabel(tok)} ${tr('ток.')}`;
}, 150);

const changedRows = new Set();
const flushRows = debounce(() => { changedRows.forEach(u => list.updateRow(u)); changedRows.clear(); }, 120);
function onChanged(uid) { changedRows.add(uid); flushRows(); updateStats(); recomputeIssues(); }
function onStructure(selectUid, { keepEditor = false } = {}) {
    bookIssues.map = store.data ? checkBook(entries()) : new Map();
    updateBadge();
    list.render();
    updateStats();
    if (selectUid != null && getEntry(selectUid)) { list.reveal(selectUid); if (!keepEditor) editor.render(selectUid); }
    else editor.render(list.sel);
}

/** Entries only changed places: the rows are re-ordered where they are; nothing else of the book changed. */
function onReordered(selectUid = list.sel) {
    list.reorder();
    if (selectUid != null && getEntry(selectUid)) list.setSelected(selectUid, { scroll: true });
    if (bulkOpen) bulk.render();
    else editor.patchPlace();
}

// ---------- "will it fire?" check ----------
function updateBadge() {
    const b = root.querySelector('.lbw-tab-n');
    let err = 0;
    for (const issues of bookIssues.map.values()) if (issues.some(i => i.sev === 'error')) err++;
    b.textContent = err ? String(err) : '';
    b.className = 'lbw-tab-n' + (err ? ' lbw-bad' : '');
    b.title = err ? tr('Записей с ошибками: {0}', err) : '';
    if (tab === 'check') checkPane.render();
}

const recomputeIssues = debounce(() => {
    const prev = bookIssues.map;
    const next = store.data ? checkBook(entries()) : new Map();
    bookIssues.map = next;
    const lvl = m => m ? (m.some(i => i.sev === 'error') ? 'e' : 'w') : '';
    for (const u of new Set([...prev.keys(), ...next.keys()])) {
        if (lvl(prev.get(u)) !== lvl(next.get(u))) list.updateRow(u);
    }
    updateBadge();
}, 400);

function showSaveState(s) {
    const el = root?.querySelector('.lbw-save');
    if (!el) return;
    const map = { idle: [tr('Сохранено'), ''], pending: [tr('Есть правки…'), 'lbw-pending'], saving: [tr('Сохраняю…'), 'lbw-pending'], error: [tr('Не сохранено'), 'lbw-error'] };
    const [t, c] = map[s] || map.idle;
    el.textContent = store.name ? t : '';
    el.className = 'lbw-save ' + c;
}

let externalPending = false;
let renumbered = [];
function orderModeCheck() {
    if (!recheckOrderMode()) return;
    toastr.info(tr('В «{0}» order записей больше не идёт подряд, поэтому «order по месту в списке» выключен. Включить обратно можно галочкой над списком.', store.name), '', { timeOut: 10000 });
}
const panelShown = () => $wi.hasClass('openDrawer') && !slot.hidden;
/** The open book was changed by someone else (the store already holds the merged copy): show it. */
function drawExternal() {
    externalPending = false;
    for (const m of renumbered) list.renumber(m.from, m.to);
    orderModeCheck();
    bookIssues.map = store.data ? checkBook(entries()) : new Map();
    updateBadge();
    list.render();
    updateStats();
    // The entry open in the form got another uid (see mergeMine in store.js): the form must follow it at once,
    // or the next keystroke would land in the entry that now holds the old uid.
    let now = editor.uid;
    for (const m of renumbered) if (now != null && Number(now) === m.from) now = m.to;
    const moved = now !== editor.uid;
    renumbered = [];
    if (moved && getEntry(now)) { select(now); if (bulkOpen) bulk.render(); return; }
    // Someone is typing in the form: leave it. A focused button (say, the one that asked MemoryBooks
    // to rewrite this entry) is no reason to keep showing the old text.
    const ed = root.querySelector('.lbw-editor');
    const act = shadow.activeElement;
    const typing = ed.contains(act) && act.matches('input:not([type="checkbox"]), textarea');
    if (!typing) editor.render();
    else {
        // the keys may have changed too, and a chip's cross removes the key by its place in the list
        editor.refreshKeys();
    }
    if (typing && act.dataset.f) {
        // The cursor is in the title or the text, and the other writer changed this very entry. Everything typed
        // is already in the book (these fields write on every keystroke), so the form can be redrawn; left as it
        // is, the next keystroke would put the old text back over the new one. The cursor stays where it was.
        const e = getEntry(editor.uid);
        const shows = f => ed.querySelector(`[data-f="${f}"]`)?.value;
        const same = f => shows(f) === undefined || shows(f) === String(e[f] ?? '').replace(/\r\n?/g, '\n');
        if (e && !(same('comment') && same('content'))) {
            const f = act.dataset.f, at = act.selectionStart, top = act.scrollTop;
            editor.render();
            const again = ed.querySelector(`[data-f="${f}"]`);
            if (again) {
                again.focus({ preventScroll: true });
                try { const p = Math.min(at ?? again.value.length, again.value.length); again.setSelectionRange(p, p); } catch { /* number fields have no caret */ }
                again.scrollTop = top;
            }
        }
    }
    if (bulkOpen) bulk.render();
}

function onBookLoaded() {
    externalPending = false;
    renumbered = [];
    if (bulkOpen) showBulk(false);
    orderModeCheck();
    bookIssues.map = store.data ? checkBook(entries()) : new Map();
    updateBadge();
    list.resetForBook();
    list.render();
    updateStats();
    showSaveState(store.state);
    forgetQueue();
    // top of the list first: those are the rows on screen
    if (store.data) requestTokens(list.visibleOrder().map(e => e.content));
    if (!store.data) { editor.render(null); if (tab === 'test') tester.run(); return; }
    const want = pendingSelect ?? prefs().lastUid[store.name];
    pendingSelect = null;
    const first = list.visibleOrder()[0];
    const uid = want != null && getEntry(want) ? want : first?.uid;
    if (uid != null) { list.reveal(uid); editor.render(uid); prefs().lastUid[store.name] = uid; }
    else editor.render(null);
    if (tab === 'test') tester.run();
}

// ---------- actions ----------
function newEntry() {
    if (!store.data) { toastr.info(tr('Сначала выбери лорбук')); return; }
    const ref = getEntry(list.sel);
    const follow = orderFollowsPosition();
    const e = createWorldInfoEntry(store.name, store.data);
    if (!e) return;
    let from = ref;
    if (ref && isSeparator(ref)) {
        const order = list.visibleOrder();
        const i = order.findIndex(x => x.uid === ref.uid);
        from = order.slice(i + 1).find(x => x.uid !== e.uid) || null;
        if (from && isSeparator(from)) from = null;
    }
    inheritSettings(e, from);
    insertAfter(e, ref, { renumber: follow });
    markDirty(e.uid);
    tabTo('list');
    onStructure(e.uid);
    // narrow screens show either the list or the form
    root.querySelector('.lbw-main').classList.add('lbw-show-ed');
    editor.focusTitle();
}

function addKeyFromTester(rx) {
    const e = getEntry(editor.uid);
    if (!e) { toastr.info(tr('Сначала открой запись на вкладке «Записи»')); return; }
    const arr = Array.isArray(e.key) ? [...e.key] : [];
    if (arr.includes(rx)) { toastr.info(tr('Этот ключ уже есть в записи')); return; }
    arr.push(rx);
    setField(e, 'key', arr);
    onChanged(e.uid);
    toastr.success(tr('Ключ добавлен в «{0}»', e.comment || 'UID ' + e.uid));
    tester.run();
}

function openFromTester(world, uid) {
    if (world === store.name) { tabTo('list'); list.reveal(uid); select(uid); return; }
    const idx = world_names.indexOf(world);
    if (idx < 0) return;
    pendingSelect = uid;
    tabTo('list');
    $('#world_editor_select').val(idx).trigger('change');
}

function tabTo(t) {
    tab = t;
    root.querySelectorAll('.lbw-tabs button').forEach(b => b.classList.toggle('lbw-on', b.dataset.tab === t));
    root.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== t; });
    if (t === 'test') tester.run();
    if (t === 'check') checkPane.render();
}

// ---------- native integration ----------
function currentNativeBook() {
    const idx = $('#world_editor_select').val();
    return idx === '' || idx == null ? null : world_names?.[Number(idx)] ?? null;
}

async function syncFromNative(reload = false) {
    await openBook(currentNativeBook(), { reload });
}

/** Selects a lorebook the way SillyTavern's own list does; null closes the open one. */
function pickNativeBook(name) {
    const idx = name == null ? -1 : world_names.indexOf(name);
    if (name != null && idx < 0) { toastr.error(tr('Не получилось открыть лорбук «{0}»', name)); picker?.refresh(); return; }
    $('#world_editor_select').val(idx < 0 ? '' : String(idx)).trigger('change');
}

/** What a lorebook is tied to right now, for the list shown before a mass delete. */
function bookUsedBy(name) {
    const why = [];
    try {
        if (name === store.name) why.push(tr('открыт сейчас'));
        if (selected_world_info?.includes(name)) why.push(tr('включён для всех чатов'));
        const ctx = SillyTavern.getContext();
        if (ctx.chatMetadata?.world_info === name) why.push(tr('привязан к этому чату'));
        const open = ctx.characters?.[ctx.characterId];
        if (open?.data?.extensions?.world === name) why.push(tr('лорбук этого персонажа'));
        const owners = (ctx.characters || []).filter(c => c !== open && c?.data?.extensions?.world === name).length;
        if (owners) why.push(tr('основной лорбук у персонажей: {0}', owners));
        if (ctx.powerUserSettings?.persona_description_lorebook === name) why.push(tr('лорбук персоны'));
        const extra = Array.isArray(world_info?.charLore) ? world_info.charLore.filter(cl => cl?.extraBooks?.includes(name)).length : 0;
        if (extra) why.push(tr('подключён к персонажам: {0}', extra));
    } catch (e) { console.warn('[SLAYlorebooks] bookUsedBy', e); }
    return why;
}

/**
 * SillyTavern's own deleteWorldInfo() reads the whole settings file from the server after every lorebook to
 * rebuild its lists (tens of megabytes for a long-time user), which makes deleting fifty books take minutes
 * and gigabytes on a phone. Its other steps are repeated here and the lists are rebuilt once at the end.
 * A book tied to the open character or to the persona still goes through SillyTavern's function: untying
 * those is its business.
 */
function needsNativeDelete(name) {
    try {
        const pu = SillyTavern.getContext().powerUserSettings;
        if (!pu) return true; // cannot tell: take the slow, complete way
        return pu.persona_description_lorebook === name || $('#character_world').val() === name;
    } catch { return true; }
}

async function deleteBookFast(name) {
    if (!world_names.includes(name)) return false;
    const res = await fetch('/api/worldinfo/delete', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ name }),
    });
    if (!res.ok) return false;
    if (worldInfoCache.has(name)) worldInfoCache.delete(name);
    const i = selected_world_info.indexOf(name);
    if (i !== -1) { selected_world_info.splice(i, 1); saveSettingsDebounced(); }
    return true;
}

/** The clean-up SillyTavern's delete button does before it deletes: the book leaves the characters' extra books. */
function dropFromCharLore(name) {
    if (!Array.isArray(world_info?.charLore)) return;
    let touched = false;
    for (let k = world_info.charLore.length - 1; k >= 0; k--) {
        const cl = world_info.charLore[k];
        if (!cl?.extraBooks?.includes(name)) continue;
        const left = cl.extraBooks.filter(b => b !== name);
        if (left.length) cl.extraBooks = left; else world_info.charLore.splice(k, 1);
        touched = true;
    }
    if (touched) saveSettingsDebounced();
}

/**
 * Deletes lorebooks one after another. The panel ignores the book selector while this runs and reads it
 * once at the end.
 */
async function deleteBooks(names, onStep) {
    const done = [], failed = [];
    let rebuild = false;
    massBusy = true;
    root.classList.add('lbw-busy');
    pickRow?.classList.add('lbw-row-busy'); // SillyTavern's own book buttons wait too
    try {
        await flush();
        // The open book is on the list: let go of it first. A save sent after its file is gone would create it again.
        if (store.name && names.includes(store.name)) closeBook();
        for (let i = 0; i < names.length; i++) {
            const name = names[i];
            onStep(i, name);
            try {
                let ok;
                await settled(name); // a write still on its way would bring the file back
                if (needsNativeDelete(name)) ok = await deleteWorldInfo(name);
                else { ok = await deleteBookFast(name); rebuild ||= ok; }
                // only a book that is really gone leaves the characters' extra books
                if (ok) { dropFromCharLore(name); note('delbook', name); }
                (ok ? done : failed).push(name);
            } catch (e) {
                console.error('[SLAYlorebooks] delete failed', name, e);
                failed.push(name);
            }
        }
    } finally {
        // The deleted names leave the list right here, with no request (see rebuildBookOptions)
        if (rebuild) {
            try { removeBookNames(done); } catch (e) { console.error('[SLAYlorebooks] list rebuild failed', e); }
        }
        // SillyTavern's own editor was not told about any of this: make its book buttons forget what they held
        nativeShown = null;
        nativeStale = true;
        try {
            if (!currentNativeBook()) await showWorldEditor(null);
            if (settings().enabled) await syncFromNative(true);
        } catch (e) { console.error('[SLAYlorebooks] sync after delete failed', e); }
        // What SillyTavern does after a delete; other extensions may be listening. The panel has just read
        // the book itself, so it still counts as busy here and does not read it a second time.
        $('#world_editor_select').trigger('change');
        massBusy = false;
        root.classList.remove('lbw-busy');
        pickRow?.classList.remove('lbw-row-busy');
        picker?.refresh();
    }
    return { done, failed };
}

/**
 * What SillyTavern's updateWorldInfoList() does to its two drop-downs, from the list of names already in
 * memory. Its own way is to ask the server for all settings again, and that answer carries every preset and
 * theme: tens of megabytes for a long-time user, several seconds of waiting on a phone after each create or
 * delete. Here the change is known exactly, so the names are corrected in place and nothing is downloaded.
 */
function rebuildBookOptions() {
    const $editor = $('#world_editor_select');
    const $global = $('#world_info');
    const editorSelected = String($editor.find(':selected').text());
    $global.find('option[value!=""]').remove();
    $editor.find('option[value!=""]').remove();
    world_names.forEach((item, i) => {
        const globalOption = new Option(item, String(i));
        globalOption.selected = selected_world_info.includes(item);
        const editorOption = new Option(item, String(i));
        editorOption.selected = editorSelected === item;
        $global.append(globalOption);
        $editor.append(editorOption);
    });
}

function removeBookNames(names) {
    for (const name of names) {
        const i = world_names.indexOf(name);
        if (i !== -1) world_names.splice(i, 1);
    }
    rebuildBookOptions();
}

/** The new name goes where the server would list it: by file name. */
function addBookName(name) {
    const key = n => n + '.json';
    let pos = world_names.findIndex(n => key(n).localeCompare(key(name)) > 0);
    if (pos === -1) pos = world_names.length;
    world_names.splice(pos, 0, name);
    rebuildBookOptions();
}

/**
 * SillyTavern's "Create" button, step for step as in its createNewWorldInfo(): ask for a name, check it
 * against the existing files, write an empty lorebook, select it. Only the list is not downloaded again.
 */
async function createBook() {
    if (creating) return;
    creating = true;
    try {
        const name = await Popup.show.input(stT`Create a new World Info`, stT`Enter a name for the new file:`, getFreeWorldName());
        if (!name || typeof name !== 'string') return;
        const fileName = await getSanitizedFilename(name);
        await settled(name);
        // The file is written under the name as typed, and the clean-up above also drops a space or a dot at the
        // end ("World " and "World" are two files): ask about the one that would really be overwritten.
        const allowed = await checkOverwriteExistingData('World Info', world_names, world_names.includes(name) ? name : fileName, { interactive: true, actionName: 'Create', deleteAction: existing => deleteWorldInfo(existing) });
        if (!allowed) return;
        await flush();
        const data = { entries: {} };
        const res = await fetch('/api/worldinfo/edit', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ name, data }),
        });
        if (!res.ok) { toastr.error(tr('Не получилось создать лорбук «{0}»', name)); return; }
        note('newbook', name);
        worldInfoCache.set(name, data);
        await eventSource.emit(event_types.WORLDINFO_UPDATED, name, data);
        // The server may store the file under a cleaned-up name: then only it knows the real one.
        if (fileName === name && Array.isArray(world_names)) { if (!world_names.includes(name)) addBookName(name); }
        else await updateWorldInfoList();
        const idx = world_names.indexOf(name);
        if (idx !== -1) $('#world_editor_select').val(String(idx)).trigger('change');
        else $('#world_editor_select').val('').trigger('change');
    } catch (e) {
        console.error('[SLAYlorebooks] create failed', e);
        toastr.error(tr('Не получилось создать лорбук'));
    } finally {
        creating = false;
    }
}

/**
 * SillyTavern rebuilt its lorebook list. A lorebook moved to the other tab by hand is remembered by name:
 * a rename (old name gone, one new name, right after the rename button) takes the choice along, and a
 * name that no longer exists loses it, so that a new book with the same name does not inherit it.
 */
function onBookListChanged() {
    const names = new Set(world_names || []);
    const manual = settings().memManual;
    if (manual && names.size) {
        let touched = false;
        if (renameFrom && !names.has(renameFrom) && typeof manual[renameFrom] === 'boolean') {
            const fresh = [...names].filter(n => !knownNames.has(n));
            if (fresh.length === 1) { manual[fresh[0]] = manual[renameFrom]; touched = true; }
        }
        for (const n of Object.keys(manual)) if (!names.has(n)) { delete manual[n]; touched = true; }
        if (touched) saveSettingsDebounced();
    }
    // What the browser remembers per lorebook (folded folders, the last entry, "order follows the list") goes by
    // name too. A name that has just left the list takes it along: otherwise a new lorebook created or imported
    // under that name later would inherit it, and "order follows the list" would renumber it at the first drag.
    if (names.size) {
        const p = prefs();
        const gone = [...knownNames].filter(n => !names.has(n));
        const fresh = [...names].filter(n => !knownNames.has(n));
        const heir = renameFrom && gone.includes(renameFrom) && fresh.length === 1 ? fresh[0] : null;
        let cut = false;
        for (const n of gone) {
            for (const k of ['collapsed', 'lastUid', 'orderMode', 'orderTop']) {
                if (p[k][n] === undefined) continue;
                if (heir && n === renameFrom) p[k][heir] = p[k][n];
                delete p[k][n];
                cut = true;
            }
        }
        if (cut) savePrefs();
    }
    if (renameFrom && !names.has(renameFrom)) renameFrom = null;
    if (names.size) knownNames = names;
    picker.refresh();
}

/**
 * On every book switch SillyTavern rebuilds its own entry list, which the extension hides anyway:
 * ~130 ms on a fast PC, around a second on a phone. While the extension is on, skip that render;
 * the native book buttons get their book loaded on demand (guardNativeButtons).
 */
function muteNativeBookSwitch() {
    const el = document.getElementById('world_editor_select');
    const handlers = $._data(el, 'events')?.change || [];
    for (const h of handlers) {
        // The extension's own handler calls showWorldEditor too: it is told apart by identity, not by its text.
        if (h.lbwWrapped || h.handler === onNativeChange || !String(h.handler).includes('showWorldEditor')) continue;
        const orig = h.handler;
        h.handler = function (...args) {
            if (settings().enabled) return;
            nativeShown = currentNativeBook();
            return orig.apply(this, args);
        };
        h.lbwWrapped = true;
    }
}

/** Native book buttons act on the book the native editor has loaded; load ours (with fresh edits) before they run. */
function guardNativeButtons() {
    for (const id of ['world_popup_export', 'world_popup_name_button', 'world_duplicate', 'world_popup_delete']) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        btn.addEventListener('click', async ev => {
            if (!settings().enabled || ev.lbwPass) return;
            // The lorebook picked in the list, even if its file is still being read: until then store.name is
            // empty, and SillyTavern's own handler would act on the book it rendered last, a different one.
            const want = currentNativeBook();
            if (!want) return;
            if (nativeShown === want && store.name === want && !unsaved() && !nativeStale) return;
            note('native', want, { a: id.replace('world_', '') });
            ev.stopImmediatePropagation();
            ev.preventDefault();
            // SillyTavern's rename writes the book it has drawn under the new name and deletes the old file: a memory
            // that arrives while the list is being drawn must be in it, so then it is drawn once more.
            for (let i = 0; i < 3; i++) {
                await flush();
                if (store.name !== want) await openBook(want);
                if (currentNativeBook() !== want) return; // another one was picked meanwhile, or this one could not be left unsaved
                nativeStale = false;
                // SillyTavern's rename, copy and export take the book from its cache: it must be the one shown here.
                // A file this panel cannot read is left to SillyTavern: at least it can be deleted from here.
                if (store.name === want) toCache(want, store.data);
                const drawn = showWorldEditor(want).catch(e => console.error('[SLAYlorebooks] native editor failed', e));
                // On a broken file SillyTavern's list never finishes drawing, but its buttons are ready by then
                await (store.name === want ? drawn : Promise.race([drawn, new Promise(r => setTimeout(r, 1000))]));
                nativeShown = want;
                if (!nativeStale) break;
            }
            const again = new MouseEvent('click', { bubbles: true, cancelable: true });
            again.lbwPass = true;
            btn.dispatchEvent(again);
        }, true);
    }
}

/**
 * The native list opens on its first page with every entry folded. After switching to it, go to the page that
 * holds the entry that was open here, unfold it and scroll to it.
 */
async function showInNative(book, uid) {
    const box = document.getElementById('world_popup_entries_list');
    if (!box || uid == null) return;
    const stale = () => settings().enabled || currentNativeBook() !== book;
    const wait = async (cond, ms) => {
        const t = Date.now();
        while (!cond() && Date.now() - t < ms) await new Promise(r => setTimeout(r, 50));
        return cond();
    };
    const find = () => box.querySelector(`.world_entry[uid="${uid}"]`);
    // the list is being rebuilt right now: wait for the new rows, not the ones left from before
    const old = box.firstElementChild;
    await wait(() => box.firstElementChild && box.firstElementChild !== old, 5000);
    if (stale()) return;
    if (!find()) {
        const $pg = $('#world_info_pagination');
        let pages = 1;
        try { pages = Number($pg.pagination('getTotalPage')) || 1; } catch { /* no pagination */ }
        for (let p = 2; p <= pages && !find(); p++) {
            const first = box.firstElementChild;
            try { $pg.pagination('go', p); } catch { break; }
            await wait(() => find() || (box.firstElementChild && box.firstElementChild !== first), 5000);
            if (stale()) return;
        }
    }
    const el = find();
    if (!el) return;
    const content = el.querySelector('.inline-drawer-content');
    if (content && !$(content).is(':visible')) el.querySelector('.inline-drawer-toggle')?.click();
    el.scrollIntoView({ block: 'start' });
}

/** The entry unfolded in the native list, if there is exactly one place to look: the first unfolded one. */
function nativeOpenUid() {
    const el = $('#world_popup_entries_list .world_entry .inline-drawer-content:visible').first().closest('.world_entry');
    const uid = Number(el.attr('uid'));
    return el.length && Number.isInteger(uid) ? uid : null;
}

function apply() {
    const on = !!settings().enabled;
    const wasOn = $wi.hasClass('lbw-on');
    const openHere = list?.sel ?? null;
    // coming back from the native list: open the entry that was unfolded there
    // (while the extension is off the native list always shows the selected book, so its rows are this book's)
    if (on && !wasOn) pendingSelect = nativeOpenUid() ?? pendingSelect;
    $wi.toggleClass('lbw-on', on);
    $wi.toggleClass('lbw-show-top', on && !!prefs().showTop);
    slot.hidden = !on;
    $('.lbw-hd').toggleClass('lbw-on', on);
    $('#lbw-toggle').toggleClass('lbw-on', on).attr('title', on ? tr('SLAYlorebooks включён. Нажми, чтобы вернуть родной список записей') : tr('Включить SLAYlorebooks'));
    $('#lbw_enabled').prop('checked', on);
    if (!on) picker?.hide();
    picker?.refresh();
    if (on) syncFromNative();
    else flush().then(() => {
        const n = currentNativeBook();
        // SillyTavern draws its list from its cache, which may still hold an older copy than the one shown here
        if (store.name && store.data) toCache(store.name, store.data);
        // Let go of the book once it is saved, so a later retry can never overwrite native edits.
        if (!unsaved()) closeBook();
        else toastr.warning(tr('SLAYlorebooks: правки ещё не сохранены, попробую ещё раз через 5 секунд'));
        if (n) { reloadEditor(n, true); if (wasOn) showInNative(n, openHere); }
    });
}

function setEnabled(on) {
    settings().enabled = on;
    note('switch', null, { a: on });
    saveSettingsDebounced();
    apply();
}

function initSplitter() {
    const main = root.querySelector('.lbw-main');
    const split = root.querySelector('.lbw-split');
    const p = prefs();
    if (p.listW) main.style.setProperty('--lbw-list-w', p.listW + 'px');
    split.addEventListener('pointerdown', ev => {
        ev.preventDefault();
        split.setPointerCapture(ev.pointerId);
        const left = main.getBoundingClientRect().left;
        const move = e => {
            const w = Math.max(260, Math.min(main.clientWidth - 360, e.clientX - left));
            main.style.setProperty('--lbw-list-w', w + 'px');
            p.listW = Math.round(w);
        };
        const up = () => {
            split.removeEventListener('pointermove', move);
            split.removeEventListener('pointerup', up);
            split.removeEventListener('pointercancel', up);
            savePrefs();
        };
        split.addEventListener('pointermove', move);
        split.addEventListener('pointerup', up);
        split.addEventListener('pointercancel', up);
    });
}

// ---------- window width (PC) ----------
const WIN_SIZES = { wide: 1560, medium: 1200, narrow: 900 };
const WIN_MIN = 700;

/** A width dragged by hand wins over the size picked in the settings, until it is reset. */
function applyWinWidth() {
    const p = prefs();
    const w = p.winW || WIN_SIZES[p.winSize] || WIN_SIZES.wide;
    $wi[0].style.setProperty('--lbw-win-w', w + 'px');
    $wi.toggleClass('lbw-win-drag', p.winDrag !== false);
    $('#lbw_win_size').val(WIN_SIZES[p.winSize] ? p.winSize : 'wide');
    $('#lbw_win_drag').prop('checked', p.winDrag !== false);
    $('#lbw_win_reset').toggleClass('disabled', !p.winW);
}

function initWinEdges() {
    for (const side of ['left', 'right']) {
        const edge = document.createElement('div');
        edge.className = `lbw-win-edge lbw-win-edge-${side}`;
        edge.title = tr('Потяни, чтобы изменить ширину окна');
        edge.addEventListener('pointerdown', ev => {
            if (ev.button !== 0) return;
            ev.preventDefault();
            edge.setPointerCapture(ev.pointerId);
            const p = prefs();
            // The window stays centred, so both edges move and the width is twice the distance from the middle.
            const move = e => {
                const max = window.innerWidth - 16;
                p.winW = Math.round(Math.max(WIN_MIN, Math.min(max, Math.abs(e.clientX - window.innerWidth / 2) * 2)));
                $wi[0].style.setProperty('--lbw-win-w', p.winW + 'px');
            };
            const up = () => {
                edge.removeEventListener('pointermove', move);
                edge.removeEventListener('pointerup', up);
                edge.removeEventListener('pointercancel', up);
                savePrefs();
                applyWinWidth();
            };
            edge.addEventListener('pointermove', move);
            edge.addEventListener('pointerup', up);
            edge.addEventListener('pointercancel', up);
        });
        $wi[0].appendChild(edge);
    }
}

function reportHead() {
    const off = extension_settings.disabledExtensions || [];
    const others = (extensionNames || []).filter(n => n.startsWith('third-party/') && !off.includes(n)).map(n => n.slice(12)).filter(n => n !== 'SLAYlorebooks');
    return [`SLAYlorebooks ${manifest.version} · ${displayVersion}`, `${tr('Другие расширения')}: ${others.join(', ') || '-'}`];
}

function addSettingsUI() {
    const html = `
    <div class="lbw-settings">
        <div class="inline-drawer">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b class="lbw-hd" title="SLAYlorebooks"><svg class="lbw-hd-book" viewBox="0 0 24 24" aria-hidden="true"><path class="lbw-toggle-book" d="M5 19.5v-14A2.5 2.5 0 0 1 7.5 3H19v14H7.5a2.5 2.5 0 0 0 0 5H19"/><path class="lbw-toggle-sp" d="M12.5 5.8Q12.5 10 16.7 10Q12.5 10 12.5 14.2Q12.5 10 8.3 10Q12.5 10 12.5 5.8Z"/></svg><span class="lbw-hd-s">SLAY</span><svg class="lbw-hd-sp" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2Q12 12 22 12Q12 12 12 22Q12 12 2 12Q12 12 12 2Z"/></svg><span class="lbw-hd-i">lorebooks</span></b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <label class="checkbox_label" for="lbw_enabled">
                    <input type="checkbox" id="lbw_enabled">
                    <span>${tr('Заменять список записей в панели лорбуков')}</span>
                </label>
                <small>${tr('То же самое переключает кнопка с книгой рядом с выбором лорбука.')}</small>
                <hr>
                <label for="lbw_mem_prefixes">${tr('Приписки для вкладки «Память»')}</label>
                <input type="text" id="lbw_mem_prefixes" class="text_pole" autocomplete="off" spellcheck="false" placeholder="LTM">
                <small>${tr('Лорбук попадает в «Память», если в его названии есть одно из этих слов. Несколько через запятую. MemoryBooks по умолчанию пишет LTM. Отдельный лорбук можно перенести вручную: «Выбрать» в списке лорбуков.')}</small>
                <hr>
                <label for="lbw_win_size">${tr('Ширина окна на ПК')}</label>
                <select id="lbw_win_size" class="text_pole">
                    <option value="wide">${tr('Широкое: до 1560 px')}</option>
                    <option value="medium">${tr('Среднее: до 1200 px')}</option>
                    <option value="narrow">${tr('Узкое: до 900 px')}</option>
                </select>
                <label class="checkbox_label" for="lbw_win_drag">
                    <input type="checkbox" id="lbw_win_drag">
                    <span>${tr('Менять ширину, потянув за край окна')}</span>
                </label>
                <div id="lbw_win_reset" class="menu_button menu_button_icon" role="button" tabindex="0">${tr('Сбросить размер окна')}</div>
                <small>${tr('Если потянуть окно, запоминается эта ширина. Сброс возвращает размер из списка.')}</small>
                <hr>
                <label>${tr('Если что-то сломалось')}</label>
                <div id="lbw_report" class="menu_button menu_button_icon" role="button" tabindex="0">${tr('Показать отчёт')}</div>
                <textarea id="lbw_report_text" class="text_pole textarea_compact" rows="12" readonly spellcheck="false" hidden></textarea>
                <div id="lbw_report_out" class="flex-container" hidden>
                    <div id="lbw_report_copy" class="menu_button menu_button_icon" role="button" tabindex="0">${tr('Скопировать отчёт')}</div>
                    <div id="lbw_report_save" class="menu_button menu_button_icon" role="button" tabindex="0">${tr('Скачать отчёт')}</div>
                </div>
                <label class="checkbox_label" for="lbw_journal">
                    <input type="checkbox" id="lbw_journal">
                    <span>${tr('Вести журнал действий')}</span>
                </label>
                <small>${tr('В отчёте 200 последних действий с лорбуками за этот заход в таверну и за прошлый. Текстов, ключей и названий там нет, только номера и размеры. Ещё там версии, браузер и список других расширений. Отчёт лежит в этом браузере и сам никуда не отправляется: скопируй или скачай его и пришли автору.')}</small>
            </div>
        </div>
    </div>`;
    $('#extensions_settings2').append(html);
    $('#lbw_enabled').on('change', function () { setEnabled(!!$(this).prop('checked')); });
    $('#lbw_mem_prefixes').val(settings().memPrefixes ?? DEFAULT_MEM_PREFIXES).on('input', function () {
        settings().memPrefixes = String($(this).val());
        saveSettingsDebounced();
        picker?.refresh();
    });
    $('#lbw_win_size').on('change', function () {
        const p = prefs();
        p.winSize = String($(this).val());
        delete p.winW;
        savePrefs();
        applyWinWidth();
    });
    $('#lbw_win_drag').on('change', function () {
        prefs().winDrag = !!$(this).prop('checked');
        savePrefs();
        applyWinWidth();
    });
    const $report = $('#lbw_report_text'), $out = $('#lbw_report_out');
    const showReport = show => {
        if (show) $report.val(report(reportHead()));
        $report.add($out).prop('hidden', !show).toggle(show);
        $('#lbw_report').text(show ? tr('Спрятать отчёт') : tr('Показать отчёт'));
        if (show) $report[0].scrollTop = $report[0].scrollHeight;
    };
    showReport(false);
    $('#lbw_report').on('click', () => showReport($report.prop('hidden')));
    $('#lbw_report_save').on('click', () => {
        const d = new Date(), two = n => String(n).padStart(2, '0');
        const url = URL.createObjectURL(new Blob(['\ufeff' + $report.val()], { type: 'text/plain;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `SLAYlorebooks-report-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.txt`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
    $('#lbw_report_copy').on('click', async () => {
        // Over plain http (a phone in the home network) browsers have no clipboard API: select and copy the old way.
        let ok = false;
        try { await navigator.clipboard.writeText($report.val()); ok = true; } catch {
            $report[0].focus();
            $report[0].setSelectionRange(0, $report.val().length);
            try { ok = document.execCommand('copy'); } catch { /* it stays selected */ }
        }
        if (ok) toastr.success(tr('Отчёт скопирован'));
        else toastr.info(tr('Не скопировалось само: текст выделен, скопируй его вручную'));
    });
    $('#lbw_journal').prop('checked', settings().journal !== false).on('change', function () {
        settings().journal = !!$(this).prop('checked');
        saveSettingsDebounced();
        setJournal(settings().journal);
        showReport(false);
    });
    $('#lbw_win_reset').on('click', () => {
        delete prefs().winW;
        savePrefs();
        applyWinWidth();
    });
}

function init() {
    if (settings().journal === false) setJournal(false);
    $wi = $('#WorldInfo');
    const popup = document.getElementById('world_popup');
    if (!$wi.length || !popup) { console.warn('[SLAYlorebooks] World Info panel not found'); return; }

    // Tag the native toolbar rows so CSS can hide the entry tools while keeping the book row.
    $('#world_popup_new').parent().addClass('lbw-native-tools');
    const toggle = $('<div id="lbw-toggle" class="menu_button" role="button" tabindex="0"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="lbw-toggle-book" d="M5 19.5v-14A2.5 2.5 0 0 1 7.5 3H19v14H7.5a2.5 2.5 0 0 0 0 5H19"/><path class="lbw-toggle-sp" d="M12.5 5.8Q12.5 10 16.7 10Q12.5 10 12.5 14.2Q12.5 10 8.3 10Q12.5 10 12.5 5.8Z"/></svg></div>');
    toggle.on('click', () => setEnabled(!settings().enabled));
    $('#world_popup_delete').after(toggle);

    // The UI lives in a shadow root: SillyTavern's page has hundreds of :has() rules, so every DOM change
    // in the light DOM costs ~30 ms of style recalculation. Inside the shadow root the same change costs ~1 ms.
    // The host sits absolutely inside its own slot, so a change in the extension never makes the browser
    // re-lay out SillyTavern's page (as a plain flex item it cost ~17 ms per change).
    slot = document.createElement('div');
    slot.id = 'lbw-slot';
    popup.appendChild(slot);
    host = document.createElement('div');
    host.id = 'lbw-root';
    slot.appendChild(host);
    shadow = host.attachShadow({ mode: 'open' });
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./ui.css', import.meta.url).href;
    shadow.appendChild(css);
    root = document.createElement('div');
    root.className = 'lbw-app';
    root.innerHTML = rootHTML();
    shadow.appendChild(root);
    // Keys typed in the extension must not reach SillyTavern's global hotkeys (swipes, send, etc.).
    for (const type of ['keydown', 'keyup', 'keypress']) host.addEventListener(type, ev => ev.stopPropagation());
    // Clicks stop here too. SillyTavern and other extensions listen for every click on the page (to close their
    // menus and the like); for a click inside this panel that is wasted work, tens of milliseconds on a phone.
    host.addEventListener('click', ev => ev.stopPropagation());

    list = createList(root.querySelector('.lbw-list'), {
        onSelect: (uid, o) => select(uid, o),
        onMove: (uids, target, where) => {
            const follow = orderFollowsPosition();
            if (!moveEntries(uids, target, where)) return;
            onReordered();
            if (!follow && !orderHintShown) {
                orderHintShown = true;
                toastr.info(tr('Порядок в списке поменялся, а order записей нет. Чтобы и в промпте было как в списке, включи «order по месту в списке».'), '', { timeOut: 8000 });
            }
        },
        onChecked: n => {
            if (!bulkOpen) {
                // Several entries are ticked: the form of one entry beside them would change only that entry,
                // so the right side switches to the settings for all of them.
                if (n >= 2) showBulk(true, { reveal: false });
                return;
            }
            if (n === 0) { showBulk(false); editor.render(list.sel); }
            else bulk.render();
        },
        onBulkEdit: () => showBulk(true),
        onToggled: uid => {
            onChanged(uid);
            // the open form shows the same entry: its "Включена" tick and its problems follow
            if (!bulkOpen && list.sel === uid) editor.render();
        },
        onOrderMode: async on => {
            if (!store.data) return;
            const book = store.name;
            if (on) {
                if (!looksOrdered()) {
                    const n = entries().length;
                    const ok = await SillyTavern.getContext().Popup.show.confirm(tr('Пересчитать order по списку?'), tr('У всех {0} записей order станет 1000, 999, … сверху вниз, как в списке «Свой порядок». Порядок абзацев в промпте станет таким же. Тексты и ключи не меняются.', n));
                    if (!ok || store.name !== book) { list.render(); return; }
                    setOrderMode('on');
                    renumberOrders();
                    toastr.success(tr('order пересчитан по списку'));
                } else setOrderMode('on');
            } else setOrderMode('off');
            onStructure(list.sel);
        },
    });
    editor = createEditor(root.querySelector('.lbw-editor'), {
        onChanged,
        onSelect: uid => { list.reveal(uid); select(uid); },
        onStructure,
        onReordered,
        canReorder: () => list.sortMode === 'custom',
    });
    tester = createTester(root.querySelector('.lbw-test'), { onOpen: openFromTester, addKey: addKeyFromTester });
    bulk = createBulk(root.querySelector('.lbw-bulk'), {
        getChecked: () => list.checked,
        onDone: (label, n, { cleared = false } = {}) => {
            if (cleared) { list.clearChecked(); showBulk(false); }
            onStructure(cleared ? null : list.sel);
            if (bulkOpen) bulk.render();
            if (label) toastr.success(`${label}: ${n} ${plural(n, 'запись', 'записи', 'записей')}`);
        },
        onMoved: (label, n) => {
            onReordered();
            if (label) toastr.success(`${label}: ${n} ${plural(n, 'запись', 'записи', 'записей')}`);
        },
        onClose: () => { showBulk(false); editor.render(list.sel); },
        canReorder: () => list.sortMode === 'custom',
    });
    checkPane = createCheckPane(root.querySelector('.lbw-checkpane'), { onOpen: openFromTester });

    // Our book list takes the place of SillyTavern's drop-down in its toolbar; the drop-down itself stays in the
    // page (hidden while the panel is on) and remains what SillyTavern and other extensions read and change.
    const pickField = document.createElement('div');
    pickField.id = 'lbw-pick';
    document.getElementById('world_editor_select').before(pickField);
    pickRow = pickField.parentElement;
    knownNames = new Set(world_names || []);
    picker = createBookPicker({
        menu: root.querySelector('.lbw-pm'),
        field: pickField,
        cfg: settings,
        saveCfg: saveSettingsDebounced,
        getCurrent: currentNativeBook,
        openBook: pickNativeBook,
        unsaved: () => (store.name && unsaved() ? store.name : null),
        flush,
        deleteBooks,
        usedBy: bookUsedBy,
    });
    // SillyTavern rebuilds the options after a create, rename, import or delete
    new MutationObserver(debounce(onBookListChanged, 50)).observe(document.getElementById('world_editor_select'), { childList: true });
    // a rename is "new file, old file deleted": remember which book it started from (see onBookListChanged)
    // "Create" without downloading all settings afterwards (see rebuildBookOptions)
    document.getElementById('world_create_button')?.addEventListener('click', ev => {
        if (!settings().enabled) return;
        ev.stopImmediatePropagation();
        ev.preventDefault();
        createBook();
    }, true);
    document.getElementById('world_popup_name_button')?.addEventListener('click', () => { renameFrom = (settings().enabled && store.name) || currentNativeBook(); }, true);

    root.querySelector('.lbw-head').addEventListener('click', ev => {
        const t = ev.target.closest('[data-tab]');
        if (t) { tabTo(t.dataset.tab); return; }
        const act = ev.target.closest('[data-act]')?.dataset.act;
        if (act === 'new') newEntry();
        if (act === 'top') {
            const p = prefs();
            p.showTop = !p.showTop;
            savePrefs();
            $wi.toggleClass('lbw-show-top', p.showTop);
        }
    });

    // Exact token counts arrive in the background: refresh rows, folder totals and the header.
    const refreshTokens = debounce(() => { list.refreshTokens(); updateStats(); }, 250);
    onTokens(() => { if (store.data) refreshTokens(); });

    onStore((kind, payload) => {
        if (kind === 'book') {
            // while another lorebook is open here, nobody tells this panel what is written into the one drawn there
            nativeStale = true;
            if (store.name) note('open', store.name, { a: store.base.size, b: Math.round([...store.base.values()].reduce((n, s) => n + (s?.length || 0), 0) / 1024) });
            try { onBookLoaded(); }
            catch (e) {
                console.error('[SLAYlorebooks] book render failed', e);
                noteError(store.name, e);
                const name = store.name;
                if (!name) return;
                toastr.error(tr('Не получилось показать лорбук «{0}»: в файле что-то, чего это окно не понимает. Файл не изменён. Родной список открывается кнопкой с книгой.', name), '', { timeOut: 12000 });
                pickNativeBook(null);
            }
        }
        else if (kind === 'state') {
            showSaveState(payload);
            if (payload === 'pending') nativeStale = true;
            // switched off while something was still unsaved: let go of the book as soon as it is written
            if (payload === 'idle') setTimeout(() => { if (!settings().enabled && store.name && !unsaved() && !store.saving) closeBook(); }, 0);
        }
        else if (kind === 'renumbered') { renumbered.push(payload); note('number', store.name, { uid: payload.from, a: payload.to }); }
        else if (kind === 'blocked') { $('#world_editor_select').val(world_names.indexOf(payload)); picker.refresh(); }
        else if (kind === 'external') {
            nativeStale = true;
            // MemoryBooks writes into the open book after every message. With the panel closed nobody sees
            // the list, so checking and redrawing a big book each time is a wasted hitch on a phone.
            if (panelShown()) drawExternal(); else externalPending = true;
        }
    });
    new MutationObserver(() => { if (externalPending && panelShown()) drawExternal(); })
        .observe($wi[0], { attributes: true, attributeFilter: ['class'] });

    // SillyTavern may attach its own handler after this extension starts, so the muting is (re)applied on every
    // switch: this handler runs first and the wrapper takes effect for the native one in the same event.
    // A change that lands on the book already open here means its file was replaced (an import with the same name):
    // read it again instead of keeping the old copy, which the next edit would save over the new file.
    onNativeChange = () => {
        muteNativeBookSwitch();
        picker.refresh();
        // while lorebooks are being deleted in a row the panel waits (see deleteBooks)
        if (!settings().enabled || massBusy) return;
        const cur = currentNativeBook();
        if (cur && renameFrom && cur !== renameFrom && world_names.includes(renameFrom)) renameFrom = null;
        if (!cur) {
            // No book is selected. SillyTavern's own handler is muted, so its rename, export, duplicate and
            // delete buttons would still hold the book it loaded last: tell it that nothing is open.
            nativeShown = null;
            showWorldEditor(null).catch(e => console.error('[SLAYlorebooks] native editor reset failed', e));
        }
        syncFromNative(true);
    };
    $('#world_editor_select').on('change', onNativeChange);
    nativeShown = currentNativeBook();
    muteNativeBookSwitch();
    guardNativeButtons();
    initSplitter();
    addSettingsUI();
    initWinEdges();
    applyWinWidth();
    // Edits within the 0.7 s debounce: send them now and ask the browser to confirm closing, since a fetch
    // started during unload can be dropped.
    window.addEventListener('beforeunload', ev => { if (unsaved() || writingClosed()) { flush(); ev.preventDefault(); ev.returnValue = ''; } });
    // Phones do not fire beforeunload when the browser is sent to the background or the tab is discarded.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && unsaved()) flush(); });
    window.addEventListener('pagehide', () => { if (unsaved()) flush(); });
    // Touch screens wait longer before saving (see store.js); leaving a field saves right away.
    if (matchMedia('(hover: none), (pointer: coarse)').matches) {
        host.addEventListener('focusout', () => { if (unsaved()) scheduleSave(200); });
    }
    apply();
    console.log('[SLAYlorebooks] loaded');
}

jQuery(() => {
    try { init(); } catch (e) { console.error('[SLAYlorebooks] init failed', e); toastr.error(tr('SLAYlorebooks не запустился, подробности в консоли')); }
});
