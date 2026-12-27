import {
    worldInfoCache,
    setWIOriginalDataValue,
    deleteWIOriginalDataValue,
    originalWIDataKeyMap,
    newWorldInfoEntryTemplate,
} from '../../../../world-info.js';
import { eventSource, event_types, getRequestHeaders } from '../../../../../script.js';
import { tr } from './i18n.js';
import { note, noteEdit, noteError } from './journal.js';

/**
 * The open lorebook. `data` is our own clone; we save it with the same request ST uses,
 * so a save here never cancels another book's pending debounced save inside ST.
 */
export const store = {
    name: null,
    data: null,
    dirty: new Set(),
    saving: false,
    state: 'idle', // idle | pending | saving | error
    listeners: new Set(),
    timer: 0,
    ver: new Map(),      // uid -> edit counter, so an edit made while a save is in flight stays dirty
    errorShown: false,
    resave: false,       // write the book even though no entry is marked (an outdated copy got into the file)
    base: new Map(),     // uid -> the entry as the file last held it (JSON), see mergeMine
};

const snap = data => new Map(Object.entries(data.entries).map(([u, e]) => [u, JSON.stringify(e)]));

// Every state an entry created here has been in while the file does not hold it yet. Another extension gets this
// book from SillyTavern's cache, the unsaved new entry included, and may save it while the user is still typing:
// what comes back under that uid is then an earlier state of the same entry, not somebody else's.
const born = new Map();
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h + ':' + s.length; };
function remember(k) {
    const e = store.data?.entries?.[k];
    if (!e || store.base.has(k)) return;
    let seen = born.get(k);
    if (!seen) born.set(k, seen = new Set());
    seen.add(hash(JSON.stringify(e)));
}
function forgetSaved() { for (const k of [...born.keys()]) if (store.base.has(k)) born.delete(k); }

// ---------- copies of a lorebook that other extensions hold ----------
// loadWorldInfo gives everyone a copy of their own. MemoryBooks takes its copy, asks the model, and a minute later
// saves that very copy with the memory in it: everything edited here and saved in between would go back to the old
// text, and new entries would vanish. So a copy is remembered as it was when it was handed out; when it comes back,
// only what its owner has really changed is taken from it (mergeCopy).
const taken = new WeakMap();   // copy -> { name, marks, from, seen, done }, marks: uid -> hash of the entry then; null = as `from` was, or as at the first opening
const firstOpen = new Map();   // book -> its marks when this panel first opened it
// SillyTavern's own list writes the missing fields into the copy it draws: a field left out and its default are the same.
const full = e => e && typeof e === 'object' && !Array.isArray(e) ? { ...newWorldInfoEntryTemplate, displayIndex: e.uid, ...e } : e;
const marksOf = data => new Map(Object.entries(data.entries || {}).map(([u, e]) => [u, hash(JSON.stringify(full(e)) ?? '')]));

// saveWorldInfo puts the object into the cache, sends it and only then announces it. A save of ours sent in between
// lands on top of theirs and does not have what they wrote.
let sends = 0;
const sendsAt = new WeakMap(); // their object -> how many saves this panel had sent when theirs began

const cacheGet = worldInfoCache.get.bind(worldInfoCache);
const cacheSet = worldInfoCache.set.bind(worldInfoCache);
// SillyTavern puts a lorebook into the cache at once and writes it a second later; of several such saves in a row only
// the last is written and announced. /createentry run three times is three copies, each made from the one before. What
// is in the cache and not announced yet is not known here, so a copy of it counts from where its source counted.
const inCache = name => Map.prototype.get.call(worldInfoCache, name);
const pending = new WeakSet();
function marksAtStart(t) {
    while (t && !t.marks) {
        // the source has been compared again since this copy was made of it: its marks have moved on
        if (t.from && t.seen && (t.from.compared || 0) !== t.at) return t.seen;
        t = t.from;
    }
    return t?.marks;
}
worldInfoCache.get = name => {
    const copy = cacheGet(name);
    if (!copy || typeof copy !== 'object') return copy;
    const source = inCache(name);
    if (pending.has(source)) {
        const from = taken.get(source);
        if (from) taken.set(copy, { name, marks: null, from, at: from.compared || 0, seen: firstOpen.has(name) ? marksOf(copy) : null });
    // books this panel has not opened are not worth the work: until then nothing is edited here
    } else taken.set(copy, { name, marks: firstOpen.has(name) ? marksOf(copy) : null });
    return copy;
};
// A book SillyTavern reads from the file goes to whoever asked for it as is, without a copy. For a book already
// opened here an unknown object is left unknown: it may be somebody's finished work, on its way to the file.
worldInfoCache.set = (name, data) => {
    if (data && typeof data === 'object' && data !== store.data && worldInfoCache.has(name)) {
        pending.add(data);
        launched(name, data);
        if (taken.has(data)) taken.get(data).done = false;
    }
    if (data && typeof data === 'object') sendsAt.set(data, store.saving ? -1 : sends);
    if (data && typeof data === 'object' && !taken.has(data) && !firstOpen.has(name)) taken.set(data, { name, marks: null });
    return cacheSet(name, data);
};
// Saves of others that have begun and are not announced yet. Until then the file may already hold their older copy,
// so for that time the file is not trusted over the book as it is known here. Some are never announced: replaced by a
// later one before they were sent, or the answer got lost on its way. After a while the book is written once more.
const afoot = new Map();     // book -> Map: object -> timer
const UNHEARD = 5000;
function launched(name, data) {
    if (!afoot.has(name)) afoot.set(name, new Map());
    const now = afoot.get(name);
    clearTimeout(now.get(data));
    now.set(data, setTimeout(() => {
        heard(name, data);
        if (!edited.has(name)) return; // nothing of this panel's in it to lose
        if (name === store.name && store.data) {
            toCache(name, store.data);
            store.resave = true;
            scheduleSave();
        } else if (kept.has(name)) writeClosed(name);
    }, UNHEARD));
}
function heard(name, data) {
    const now = afoot.get(name);
    if (!now) return;
    clearTimeout(now.get(data));
    now.delete(data);
    if (!now.size) afoot.delete(name);
}

/** Puts this panel's book into the cache. A change of someone else's still waiting there is taken in first. */
export function toCache(name, data) {
    const waiting = inCache(name);
    if (waiting === data || name !== store.name || !pending.has(waiting)) { worldInfoCache.set(name, data); return; }
    takeOver(name, waiting, true);
    store.resave = true;
    scheduleSave();
}

/**
 * Compares a copy that was handed out earlier with the book as it is here, entry by entry. Not touched by the copy's
 * owner: the entry here stays (edited, new or deleted alike). Touched: theirs is taken, unless `keep` says that the
 * one here has an unsaved edit.
 * @returns {{ours: string[], theirs: string[], clash: string[]}|null} clash: both have put a new entry under this
 *   number, the one here has to move; null: nothing is known about this object
 */
function compare(name, data, here, keep) {
    const t = taken.get(data);
    const was = t?.name === name ? marksAtStart(t) || firstOpen.get(name) : null;
    if (!was) return null;
    const theirs = marksOf(data), mine = marksOf(here);
    const out = { ours: [], theirs: [], clash: [] };
    for (const uid of new Set([...theirs.keys(), ...mine.keys()])) {
        const m = mine.get(uid), h = theirs.get(uid), w = was.get(uid);
        if (m === h) continue;
        if (h === w) out.ours.push(uid);
        else if (w === undefined && m !== undefined) out.clash.push(uid);
        // an unsaved entry can be merely waiting to be written once more: not changed here since the copy was taken
        else if (m === undefined || m === w || !keep(uid)) out.theirs.push(uid);
        else out.ours.push(uid);
    }
    // the owner may add something and save the same object again
    t.marks = theirs;
    t.done = true;
    t.compared = (t.compared || 0) + 1;
    // What this copy was made from is taken in along with it, as it was then. Its own save may still be on the way.
    for (let c = t; c.from && c.seen; ) {
        const source = c.from;
        c.from = null;
        if (!source.done) source.marks = c.seen;
        c = source;
    }
    return out;
}

/** Merges a copy into the open book. @returns {boolean} false: the object is unknown, mergeMine has to do */
function mergeCopy(next, data) {
    const diff = compare(store.name, data, store.data, uid => store.dirty.has(uid));
    if (!diff) return false;
    for (const uid of diff.theirs) { store.dirty.delete(uid); store.ver.delete(uid); born.delete(uid); }
    for (const uid of diff.ours) {
        if (uid in store.data.entries) next.entries[uid] = store.data.entries[uid];
        else delete next.entries[uid];
        store.dirty.add(uid);
    }
    for (const uid of diff.clash) moveToFree(uid, next);
    return true;
}

// ---------- lorebooks edited here and closed again ----------
// A copy can also come back when another lorebook is open here already: a script changed the book, the user edited it
// and went on to the next one, and only then SillyTavern writes the script's copy. The last state is kept, compared
// with what arrives, and written again if something of it is missing.
const edited = new Set();    // books this panel has written
const kept = new Map();      // book -> its last state
const closing = new Map();   // book -> { again, done } while it is being written
const own = new WeakSet();   // what is announced from here
const KEEP = 8;

function letGo() {
    const { name, data } = store;
    // a book just deleted is not in SillyTavern's cache any more
    if (!name || !data || !edited.has(name) || !worldInfoCache.has(name)) return;
    kept.delete(name);
    kept.set(name, data);
    for (const n of kept.keys()) { if (kept.size <= KEEP) break; if (!closing.has(n)) kept.delete(n); }
}

/** Someone has written, or is about to write, a book that is closed here. @returns {boolean} it has to be written again */
function mergeClosed(name, data) {
    const here = kept.get(name);
    if (data === here || own.has(data)) return false;
    if (retired.has(data)) return true;
    if (!data.entries || typeof data.entries !== 'object') return false;
    const next = tidyBook(structuredClone(data));
    const diff = compare(name, data, here, () => false);
    if (diff) {
        for (const uid of diff.ours) {
            if (uid in here.entries) next.entries[uid] = here.entries[uid];
            else delete next.entries[uid];
        }
        for (const uid of diff.clash) {
            let free = 0;
            while (free in next.entries || free in here.entries) free++;
            next.entries[free] = { ...here.entries[uid], uid: free };
        }
    }
    kept.set(name, next);
    return !!diff && diff.ours.length + diff.clash.length > 0;
}

function writeClosed(name) {
    const running = closing.get(name);
    if (running) { running.again = true; return; }
    const job = { again: true, done: null };
    closing.set(name, job);
    job.done = (async () => {
        while (job.again && kept.has(name)) {
            job.again = false;
            const waiting = inCache(name);
            if (pending.has(waiting)) { pending.delete(waiting); mergeClosed(name, waiting); }
            const data = kept.get(name);
            try {
                const res = await fetch('/api/worldinfo/edit', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name, data }) });
                if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
            } catch (e) {
                console.error('[SLAYlorebooks] save failed', e);
                noteError(name, e);
                job.again = true;
                await new Promise(r => setTimeout(r, 5000));
                continue;
            }
            if (kept.get(name) !== data) { job.again = job.again || kept.has(name); continue; }
            wrote(name);
            // somebody has put a newer copy there meanwhile: take it in as well
            if (pending.has(inCache(name))) { job.again = true; continue; }
            own.add(data);
            note('again', name);
            cacheSet(name, data);
            await eventSource.emit(event_types.WORLDINFO_UPDATED, name, data);
        }
        closing.delete(name);
    })();
}
/** A lorebook closed here is still on its way to the file. */
export const writingClosed = () => closing.size > 0;
/**
 * For a lorebook this panel is about to write without opening it (a move into it), just read from its file:
 * from here on it is looked after like one that was edited here.
 */
export function adopt(name, data) {
    const marks = marksOf(data);
    if (!firstOpen.has(name)) firstOpen.set(name, marks);
    if (!kept.has(name)) kept.set(name, structuredClone(data));
    edited.add(name);
    taken.set(data, { name, marks });
}
/** Waits until a lorebook closed here is in its file. @returns {Promise<boolean>} false: the server does not answer */
export async function settled(name) {
    const job = closing.get(name);
    if (job) await Promise.race([job.done, new Promise(r => setTimeout(r, 12000))]);
    return !closing.has(name);
}

const cacheDelete = worldInfoCache.delete.bind(worldInfoCache);
worldInfoCache.delete = name => {
    kept.delete(name);
    edited.delete(name);
    for (const data of [...afoot.get(name)?.keys() ?? []]) heard(name, data);
    return cacheDelete(name);
};


/** Gives an entry of this panel a number that neither copy uses. */
function moveToFree(uid, next) {
    const mine = store.data.entries[uid];
    let free = 0;
    while (free in next.entries || free in store.data.entries) free++;
    mine.uid = free;
    next.entries[free] = mine;
    store.dirty.delete(uid); store.ver.delete(uid);
    store.dirty.add(String(free)); store.ver.set(String(free), 1);
    born.delete(uid);
    born.set(String(free), new Set([hash(JSON.stringify(mine))]));
    emit('renumbered', { from: Number(uid), to: free });
}

/**
 * Puts this panel's unsaved entries into a copy of the book that came from the file or from another writer.
 * Entries are matched by uid, and SillyTavern gives a new entry the lowest free uid, so two cases need care:
 *  - deleted here, and the other copy holds under that uid something the file never had: that is the other
 *    writer's new entry (a memory MemoryBooks has just written), not the one deleted here. It stays.
 *  - created here and not saved yet, and the other writer took the same uid: ours moves to a free one.
 */
function mergeMine(next) {
    const clash = [];
    for (const uid of [...store.dirty]) {
        const mine = store.data.entries[uid];
        const theirs = next.entries[uid];
        const known = store.base.get(uid);
        if (!mine) {
            const other = theirs !== undefined && JSON.stringify(theirs) !== known && !born.get(uid)?.has(hash(JSON.stringify(theirs)));
            if (other) { store.dirty.delete(uid); store.ver.delete(uid); born.delete(uid); }
            else delete next.entries[uid];
        } else if (known === undefined && theirs && typeof theirs === 'object'
            && JSON.stringify(theirs) !== JSON.stringify(mine) && !born.get(uid)?.has(hash(JSON.stringify(theirs)))) {
            clash.push(uid);
        } else next.entries[uid] = mine;
    }
    // Moved only now, when every other entry of mine is in place, and to a uid that neither copy uses: a uid
    // free in their copy may be another unsaved new entry of mine.
    for (const uid of clash) moveToFree(uid, next);
}

// Phones: every save uploads the whole book, so wait longer there; leaving a field or the page saves at once.
const TOUCH = typeof matchMedia === 'function' && matchMedia('(hover: none), (pointer: coarse)').matches;
const SAVE_DELAY = TOUCH ? 2000 : 700;

function emit(kind, payload) {
    for (const fn of store.listeners) {
        try { fn(kind, payload); } catch (e) { console.error('[SLAYlorebooks] listener failed', e); }
    }
}
export const onStore = fn => { store.listeners.add(fn); return () => store.listeners.delete(fn); };

// How many times each lorebook has been written while the page is open, whoever wrote it.
const writes = new Map();
const wrote = name => writes.set(name, (writes.get(name) || 0) + 1);

/**
 * The lorebook as it is in its file, or null. A big book takes a phone seconds to download, and a save can finish
 * in the meantime: the answer is then older than the file, and showing it would put the old text back. Such an
 * answer is thrown away and the file is read again.
 * @returns {Promise<{data: object|null, stale: function(): boolean}>} stale: the book has been written since this was read.
 *   A function, to be asked at the moment of use: a save can be announced even while this answer is being handed over
 */
async function readBook(name) {
    for (let i = 0; ; i++) {
        const before = writes.get(name);
        const data = await readOnce(name);
        const stale = () => writes.get(name) !== before;
        if (!stale() || i === 4) return { data, stale };
    }
}

async function readOnce(name) {
    let data = null;
    try {
        const res = await fetch('/api/worldinfo/get', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify({ name }),
            cache: 'no-cache',
        });
        if (res.ok) data = await res.json();
        else noteError(name, res.status);
    } catch (e) { console.error('[SLAYlorebooks] load failed', e); noteError(name, e); }
    const ok = data && typeof data === 'object' && data.entries && typeof data.entries === 'object';
    return ok ? tidyBook(data) : null;
}

const SLOT = /^(0|[1-9]\d*)$/;
/** Entries of a lorebook that can be shown and edited: objects stored under their own number. */
export const liveEntries = data => Object.entries(data?.entries || {})
    .filter(([slot, e]) => e && typeof e === 'object' && !Array.isArray(e) && SLOT.test(slot) && e.uid === Number(slot))
    .map(([, e]) => e);

/** Some converters write the entries as a list. SillyTavern reads it as numbered slots, and so does this panel. */
export function asSlots(data) {
    if (Array.isArray(data?.entries)) data.entries = Object.fromEntries(data.entries.map((e, i) => [i, e]).filter(([, e]) => e != null));
    return data;
}

/**
 * A lorebook written by hand or by a converter can hold fields of the wrong kind: keys as one string instead of
 * a list, a title that is a number, an entry whose uid is not the number it is stored under. SillyTavern's own
 * editor breaks on those, and this panel used to stop half-way and keep showing the previous lorebook. They are
 * read as the nearest sane value, in memory only: the file changes when the user next edits this book.
 * What is not an entry at all (null, a string, a slot that is not a number) stays in the file and is not shown.
 */
export function tidyBook(data) {
    asSlots(data);
    for (const [slot, e] of Object.entries(data.entries)) {
        if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
        for (const f of ['key', 'keysecondary']) {
            const v = e[f];
            if (Array.isArray(v)) {
                if (v.some(k => typeof k !== 'string')) e[f] = v.filter(k => typeof k === 'string' || typeof k === 'number').map(String);
            } else if (typeof v === 'string') e[f] = v.trim() ? [v] : [];
            else if (v != null) e[f] = [];
        }
        for (const f of ['comment', 'content']) {
            const v = e[f];
            if (v == null || typeof v === 'string') continue;
            e[f] = typeof v === 'object' ? JSON.stringify(v) : String(v);
        }
        // SillyTavern finds an entry by the number it is stored under
        if (SLOT.test(slot) && e.uid !== Number(slot)) e.uid = Number(slot);
    }
    return data;
}

// Copies of the open book that were replaced by a newer one. The native settings window keeps the copy it
// was opened with and saves it whole: such a save must not bring the old book back.
const retired = new WeakSet();
function replaceData(next) {
    if (store.data && store.data !== next) retired.add(store.data);
    store.data = next;
}

let field = false; // the next markDirty comes from a field setter, which has noted the change already
let openTicket = 0;
/**
 * reload=true reads the file again even when this book is already open. SillyTavern and other extensions
 * "reload the editor" after they write a lorebook (an import over the open book, MemoryBooks after each memory).
 */
export async function openBook(name, { reload = false } = {}) {
    if (store.name === name && store.data && !reload) return;
    const ticket = ++openTicket;
    await flush();
    // something was edited, or saved by someone else, while that save was on its way: write it too
    for (let i = 0; i < 3 && unsaved() && store.state !== 'error'; i++) await flush();
    if (ticket !== openTicket) return;
    if (name && store.name === name && store.data) {
        // The same book again: take what changed in the file and leave the panel (search, filter, ticks,
        // the open entry) alone. Most of the time nothing changed, the writer has already announced its save.
        let fresh, stale;
        for (let i = 0; ; i++) {
            ({ data: fresh, stale } = await readBook(name));
            // stale: whoever keeps writing also announces every write, so nothing is lost by skipping this read
            // afoot: they announce theirs too, or the book is written once more
            if (ticket !== openTicket || store.name !== name || !fresh || stale() || afoot.has(name)) return;
            if (!store.resave && !store.saving) break;
            // The book here holds something the file does not yet (a memory merged a moment ago), and it is not
            // marked as an edit: the file would win over it. Write first, then read again.
            if (i === 4 || store.state === 'error') return;
            await flush();
            if (ticket !== openTicket || store.name !== name) return;
        }
        const base = snap(fresh);
        mergeMine(fresh);
        store.base = base;
        forgetSaved();
        if (JSON.stringify(fresh) === JSON.stringify(store.data)) return;
        replaceData(fresh);
        toCache(name, fresh);
        emit('external', name);
        if (store.dirty.size || store.resave) scheduleSave();
        return;
    }
    if (store.name && unsaved()) {
        // The save failed and the retry is pending: never drop unsaved entries by switching away.
        toastr.error(tr('Правки в «{0}» ещё не сохранены, не переключаю лорбук. Попробую сохранить ещё раз.', store.name));
        emit('blocked', store.name);
        return;
    }
    letGo();
    store.name = null;
    store.data = null;
    store.resave = false;
    store.dirty.clear();
    store.ver.clear();
    store.base = new Map();
    born.clear();
    setState('idle');
    if (!name) { emit('book', null); return; }
    // Read the file itself, not ST's cache: on first load ST hands out the cached object by reference and its
    // native editor backfills template fields into it, so the cache can differ from the file. Saving our copy
    // must write back exactly the file plus the user's edits.
    let data, stale, known = false;
    for (let i = 0; ; i++) {
        // it was closed a moment ago and is still being written
        const written = await settled(name);
        if (ticket !== openTicket) return; // another book was opened meanwhile
        if (!written) { data = null; if (i < 3) continue; break; }
        ({ data, stale } = await readBook(name));
        if (ticket !== openTicket) return;
        if (closing.has(name)) continue;
        if (kept.has(name) && afoot.has(name)) {
            // edited here a moment ago, and somebody's older copy may be in the file already: go on from what is known
            const waiting = inCache(name);
            if (pending.has(waiting)) { pending.delete(waiting); mergeClosed(name, waiting); }
            data = kept.get(name);
            known = true;
            break;
        }
        if (!stale() || i >= 3) break;
    }
    if (!data) {
        toastr.error(tr('Не получилось открыть лорбук «{0}»', name));
        emit('book', null);
        return;
    }
    kept.delete(name);
    store.name = name;
    store.data = data;
    store.base = snap(data);
    if (!firstOpen.has(name)) firstOpen.set(name, marksOf(data));
    // SillyTavern reads a lorebook it has not cached from the file, and on 1.20 that first read can rewrite the
    // file a second later (the character filter migration) with what it read, over an edit saved here in
    // between. With this copy in its cache it does not read the file. A copy it already holds is left alone:
    // it may carry an edit from the native list that SillyTavern has not written yet.
    if (!worldInfoCache.has(name)) worldInfoCache.set(name, data);
    if (known) { toCache(name, data); store.resave = true; scheduleSave(); }
    emit('book', name);
}

export function closeBook() {
    openTicket++; // a lorebook still being read must not open after this
    letGo();
    store.name = null;
    store.data = null;
    store.resave = false;
    store.dirty.clear();
    store.ver.clear();
    store.base = new Map();
    born.clear();
    setState('idle');
    emit('book', null);
}

export const entries = () => store.data ? liveEntries(store.data) : [];
export const getEntry = uid => store.data?.entries?.[uid];

/** Reads a field with ST's default for fields missing from older files. */
export const val = (e, f) => e[f] ?? newWorldInfoEntryTemplate[f];

function setState(s) {
    if (store.state === s) return;
    store.state = s;
    emit('state', s);
}

export function markDirty(uid) {
    const k = String(uid);
    if (!field) {
        if (!(k in store.data.entries)) noteEdit(store.name, uid, 'deleted');
        else if (!store.base.has(k) && !store.dirty.has(k)) note('new', store.name, { uid });
        else noteEdit(store.name, uid, 'place');
    }
    field = false;
    store.dirty.add(k);
    store.ver.set(k, (store.ver.get(k) || 0) + 1);
    remember(k);
    scheduleSave();
}

export function scheduleSave(ms = SAVE_DELAY) {
    if (!store.name) return;
    setState('pending');
    clearTimeout(store.timer);
    store.timer = setTimeout(() => { flush(); }, ms);
}

/** Something of the open book has not reached its file yet. */
export const unsaved = () => store.dirty.size > 0 || store.resave;

export async function flush() {
    clearTimeout(store.timer);
    // also when nothing is marked: whoever waits for flush() reads the file next
    if (store.saving) { await store.saving; return flush(); }
    if (!store.name || !store.data || !unsaved()) return;
    store.resave = false;
    const name = store.name, data = store.data;
    const sent = new Map([...store.dirty].map(u => [u, store.ver.get(u)]));
    const sentBase = snap(data);
    setState('saving');
    sends++;
    const since = Date.now();
    store.saving = (async () => {
        try {
            const res = await fetch('/api/worldinfo/edit', {
                method: 'POST',
                headers: getRequestHeaders(),
                body: JSON.stringify({ name, data }),
            });
            if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
            wrote(name);
            if (store.data === data) {
                // An entry edited again after the request was built is not saved yet: keep it dirty.
                for (const [u, v] of sent) {
                    if (store.ver.get(u) === v) { store.dirty.delete(u); store.ver.delete(u); }
                }
                store.errorShown = false;
                edited.add(name);
                note('saved', name, { a: Date.now() - since });
                store.base = sentBase;
                forgetSaved();
                toCache(name, data);
                ownEmit = true;
                try { await eventSource.emit(event_types.WORLDINFO_UPDATED, name, data); } finally { ownEmit = false; }
            }
            // else: someone else saved the book while our request was in flight; store.data is already the
            // merged version and still dirty, so it is re-sent below instead of publishing this stale copy.
            const more = store.dirty.size || store.resave;
            setState(more ? 'pending' : 'idle');
            if (more) scheduleSave();
        } catch (e) {
            store.resave = true; // the whole book still has to reach the file
            noteError(name, e);
            console.error('[SLAYlorebooks] save failed', e);
            setState('error');
            // One message per outage; the header keeps saying "not saved" while the retries go on.
            if (!store.errorShown) toastr.error(tr('SLAYlorebooks: не удалось сохранить лорбук. Правки остались в памяти, попробую ещё раз через 5 секунд.'));
            store.errorShown = true;
            store.timer = setTimeout(() => { flush(); }, 5000);
        }
    })();
    await store.saving;
    store.saving = false;
}

let ownEmit = false;
/** Someone else (MemoryBooks, native popup on a clone, a script) saved our book: take theirs, keep our unsaved entries. */
eventSource.on(event_types.WORLDINFO_UPDATED, (name, data) => {
    wrote(name);
    takeOver(name, data);
});
function takeOver(name, data, early = false) {
    if (!data || typeof data !== 'object') return;
    pending.delete(data);
    if (!early) {
        heard(name, data);
        const here = name === store.name ? store.data : kept.get(name);
        if (here && here !== data && !ownEmit && !own.has(data)) note('other', name, { a: Object.keys(here.entries).length, b: Object.keys(data.entries || {}).length });
    }
    if (name !== store.name && kept.has(name)) {
        // a write of ours still on its way may land before or after theirs
        if (mergeClosed(name, data) || (closing.has(name) && !own.has(data))) writeClosed(name);
        return;
    }
    if (name !== store.name && firstOpen.has(name) && taken.has(data)) Object.assign(taken.get(data), { name, marks: marksOf(data), done: true }); // the file holds it now
    if (!store.name || name !== store.name || !data) return;
    if (data === store.data) {
        // SillyTavern's own form saved this very object: the file now holds all of it
        if (!ownEmit && data.entries && typeof data.entries === 'object') { store.base = snap(data); forgetSaved(); }
        return;
    }
    if (retired.has(data)) {
        // an outdated copy was just written to the file: write the current book over it
        store.resave = true;
        scheduleSave();
        return;
    }
    if (!data.entries || typeof data.entries !== 'object') return;
    const next = tidyBook(structuredClone(data));
    const base = snap(next);
    if (!mergeCopy(next, data)) mergeMine(next);
    store.base = base;
    forgetSaved();
    replaceData(next);
    for (const k of store.dirty) remember(k); // an entry their copy does not have is a new one again
    // Their object is not the book any more: the scan and other extensions must get the merged one.
    toCache(name, next);
    // A request of ours still on its way carries the book as it was before this merge and may reach the file
    // after theirs: the merged book has to be written once more whatever is still marked.
    if (store.saving || (sendsAt.has(data) && sendsAt.get(data) !== sends)) store.resave = true;
    emit('external', name);
    if (store.dirty.size || store.resave) scheduleSave();
}

/**
 * For questions that stay on screen a while: remembers the entries as they are now, and gives back later only those
 * that are still the same. Another extension can save the lorebook meanwhile, and a number can go to another entry.
 */
export function stillSame(uids) {
    const was = new Map(uids.map(u => [u, JSON.stringify(getEntry(u))]));
    return () => uids.filter(u => getEntry(u) && JSON.stringify(getEntry(u)) === was.get(u));
}

// ---------- field setters that mirror what the native editor writes ----------
function changed(e, name, before, after) {
    noteEdit(store.name, e.uid, name, before, after);
    field = true;
}

export function setField(e, name, value) {
    changed(e, name, e[name], value);
    e[name] = value;
    const key = originalWIDataKeyMap[name];
    if (key) setWIOriginalDataValue(store.data, e.uid, key, value);
    markDirty(e.uid);
}

export function setMode(e, mode) {
    changed(e, 'mode', null, mode);
    e.constant = mode === 'constant';
    e.vectorized = mode === 'vectorized';
    setWIOriginalDataValue(store.data, e.uid, 'constant', e.constant);
    setWIOriginalDataValue(store.data, e.uid, 'extensions.vectorized', e.vectorized);
    markDirty(e.uid);
}

export function setDisabled(e, disabled) {
    changed(e, 'disable', !!e.disable, !!disabled);
    e.disable = disabled;
    setWIOriginalDataValue(store.data, e.uid, 'enabled', !disabled);
    markDirty(e.uid);
}

export function setPosition(e, value) {
    changed(e, 'position', e.position, Number(String(value).split(':')[0]));
    const [p, r] = String(value).split(':');
    e.position = Number(p);
    e.role = e.position === 4 ? Number(r ?? 0) : null;
    setWIOriginalDataValue(store.data, e.uid, 'position', e.position === 0 ? 'before_char' : 'after_char');
    setWIOriginalDataValue(store.data, e.uid, 'extensions.position', e.position);
    setWIOriginalDataValue(store.data, e.uid, 'extensions.role', e.role);
    markDirty(e.uid);
}

export function removeEntry(uid) {
    delete store.data.entries[uid];
    deleteWIOriginalDataValue(store.data, uid);
    markDirty(uid);
}

/** Fills fields missing from older files, the same way the native editor does before rendering. */
export function fillMissing(e) {
    for (const [k, v] of Object.entries(newWorldInfoEntryTemplate)) {
        if (e[k] === undefined) e[k] = structuredClone(v);
    }
}
