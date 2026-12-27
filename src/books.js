import { world_names } from '../../../../world-info.js';
import { getRequestHeaders } from '../../../../../script.js';
import { esc, plural, prefs, savePrefs } from './util.js';
import { tr, isRu } from './i18n.js';

// ---------- which lorebooks are "memory" ----------
// MemoryBooks names its books "LTM - {{char}} - {{chat}}" unless the user changed the template, so the mark is
// a setting: a list of words. A book can also be sent to either tab by hand; that choice wins over the words.

export const DEFAULT_MEM_PREFIXES = 'LTM';

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const WORD_CH = /[\p{L}\p{N}]/u;

/** "LTM, память" → ['LTM', 'память'] */
export function parsePrefixes(text) {
    return [...new Set(String(text ?? '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean))];
}

const rxCache = new Map();
/** The mark as a whole word, any case: "LTM - Robin" and "test LTM - Robin" yes, "ULTMA" no. */
function prefixRx(p) {
    let rx = rxCache.get(p);
    if (!rx) {
        const left = WORD_CH.test(p[0]) ? '(^|[^\\p{L}\\p{N}])' : '()';
        const right = WORD_CH.test(p[p.length - 1]) ? '(?![\\p{L}\\p{N}])' : '';
        rx = new RegExp(left + escRe(p) + right, 'iu');
        rxCache.set(p, rx);
    }
    return rx;
}

function prefixHit(name, list) {
    for (const p of list) {
        const m = prefixRx(p).exec(name);
        if (m) return { start: m.index + m[1].length, end: m.index + m[0].length };
    }
    return null;
}

const DATE = /(\d{4})-(\d{2})-(\d{2})\s*@\s*(\d{2})h\s*(\d{2})m?(?:\s*\d{1,2}s)?(?:\s*\d{1,3}ms)?/g;
/** SillyTavern's chat stamp "2026-03-15@18h40m02s117ms" as a date people read. */
const prettyDate = s => s.replace(DATE, (_, y, mo, d, h, mi) => (isRu ? `${d}.${mo}.${y} ${h}:${mi}` : `${y}-${mo}-${d} ${h}:${mi}`));

const EDGE = '[\\s\\-–—:_|]+';
const PART_SEP = /\s+[-–—]\s+/;

/**
 * @param {string} name lorebook name
 * @param {{memPrefixes?: string, memManual?: Record<string, boolean>}} cfg extension settings
 * @returns {{name: string, mem: boolean, group: string|null, label: string}}
 *   group: the character a memory book belongs to (null = no character could be read from the name);
 *   label: what is left of the name once the mark and the character are taken out.
 */
export function describeBook(name, cfg) {
    const hit = prefixHit(name, parsePrefixes(cfg?.memPrefixes ?? DEFAULT_MEM_PREFIXES));
    const manual = cfg?.memManual?.[name];
    const mem = typeof manual === 'boolean' ? manual : !!hit;
    if (!mem || !hit) return { name, mem, group: null, label: name };
    const before = name.slice(0, hit.start).replace(new RegExp(EDGE + '$'), '').trim();
    const after = name.slice(hit.end).replace(new RegExp('^' + EDGE), '');
    const parts = after.split(PART_SEP).map(s => s.trim()).filter(Boolean);
    if (!parts.length) return { name, mem, group: null, label: name };
    const group = parts[0];
    let rest = parts.slice(1);
    // "LTM - Robin - Robin - 2026-…": the chat is named after the character, once is enough
    if (rest.length && rest[0].toLowerCase() === group.toLowerCase()) rest = rest.slice(1);
    const label = [before, ...rest].filter(Boolean).map(prettyDate).join(' · ') || name;
    return { name, mem, group, label };
}

// ---------- a zip without compression, for the copies saved before a mass delete ----------
const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
}

/** @param {{name: string, text: string}[]} files  @returns {Blob} */
export function zipStore(files) {
    const enc = new TextEncoder();
    const now = new Date();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    const date = (Math.max(0, now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    const chunks = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
        const name = enc.encode(f.name);
        const body = enc.encode(f.text);
        const crc = crc32(body);
        const head = new DataView(new ArrayBuffer(30));
        head.setUint32(0, 0x04034b50, true);
        head.setUint16(4, 20, true);        // version needed
        head.setUint16(6, 0x0800, true);    // names are UTF-8
        head.setUint16(8, 0, true);         // stored, no compression
        head.setUint16(10, time, true);
        head.setUint16(12, date, true);
        head.setUint32(14, crc, true);
        head.setUint32(18, body.length, true);
        head.setUint32(22, body.length, true);
        head.setUint16(26, name.length, true);
        head.setUint16(28, 0, true);
        chunks.push(new Uint8Array(head.buffer), name, body);
        const cd = new DataView(new ArrayBuffer(46));
        cd.setUint32(0, 0x02014b50, true);
        cd.setUint16(4, 20, true);
        cd.setUint16(6, 20, true);
        cd.setUint16(8, 0x0800, true);
        cd.setUint16(10, 0, true);
        cd.setUint16(12, time, true);
        cd.setUint16(14, date, true);
        cd.setUint32(16, crc, true);
        cd.setUint32(20, body.length, true);
        cd.setUint32(24, body.length, true);
        cd.setUint16(28, name.length, true);
        cd.setUint32(42, offset, true);     // bytes 30–41 (extra, comment, disk, attributes) stay 0
        central.push(new Uint8Array(cd.buffer), name);
        offset += 30 + name.length + body.length;
    }
    const cdSize = central.reduce((n, c) => n + c.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

/** File names for the archive: nothing a file system refuses, no two alike. */
export function archiveNames(names) {
    const used = new Set();
    return names.map(n => {
        const base = n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/, '') || 'lorebook';
        let file = base + '.json';
        for (let i = 2; used.has(file.toLowerCase()); i++) file = `${base} (${i}).json`;
        used.add(file.toLowerCase());
        return file;
    });
}

async function readBookFile(name) {
    const res = await fetch('/api/worldinfo/get', {
        method: 'POST',
        headers: getRequestHeaders(),
        body: JSON.stringify({ name }),
        cache: 'no-cache',
    });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const data = await res.json();
    if (!data || typeof data !== 'object' || !data.entries) throw new Error('not a lorebook');
    return data;
}

function saveBlob(blob, fileName) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- the picker ----------
const NO_GROUP = '';

/**
 * The lorebook list that stands in for SillyTavern's own drop-down: two tabs (lorebooks, memory), memory
 * grouped by character, search, and a "pick" mode for moving books between the tabs and deleting several.
 *
 * @param {object} d
 * @param {HTMLElement} d.menu      the list, inside the shadow root
 * @param {HTMLElement} d.field     the button that shows the open book, in SillyTavern's own toolbar
 * @param {() => object} d.cfg      extension settings (memPrefixes, memManual)
 * @param {() => void} d.saveCfg
 * @param {() => string|null} d.getCurrent  the book selected in SillyTavern
 * @param {(name: string|null) => void} d.openBook
 * @param {() => string|null} d.unsaved     the open book, if its last edits have not reached the file
 * @param {() => Promise<void>} d.flush     write pending edits of the open book
 * @param {(names: string[], onStep: (i: number, name: string) => void) => Promise<{done: string[], failed: string[]}>} d.deleteBooks
 * @param {(name: string) => string[]} d.usedBy   why a book is not just lying around ("открыт сейчас", …)
 */
export function createBookPicker(d) {
    const { menu, field } = d;
    const app = menu.parentElement;
    const coarse = typeof matchMedia === 'function' && matchMedia('(hover: none), (pointer: coarse)').matches;

    let open = false;
    let q = '';
    let tab = prefs().pickTab === 'mem' ? 'mem' : 'books';
    let pick = false;
    let step = 0;          // 0 list · 1 "these will be deleted" · 2 type the number
    let keep = true;       // save copies first
    let packed = false;    // the archive was handed to the browser on the way to step 2
    let typed = '';
    let busy = '';         // a line of progress while copies are packed or books are deleted
    let error = '';
    const sel = new Set(); // names ticked in pick mode
    const openGroups = new Set();
    /** rows of the last render: data-i points here, so a name never has to survive an HTML attribute */
    let shown = [];
    let groupsShown = [];
    let curName = null;

    menu.innerHTML = `
        <div class="lbw-pm-top">
            <input type="text" class="lbw-in lbw-pm-search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${tr('Поиск по названию')}">
            <button type="button" class="lbw-btn lbw-pm-pick" data-pa="pick"></button>
        </div>
        <div class="lbw-pm-tabs" role="tablist"></div>
        <div class="lbw-pm-list"></div>
        <div class="lbw-pm-foot" hidden></div>`;
    const $search = menu.querySelector('.lbw-pm-search');
    const $pick = menu.querySelector('.lbw-pm-pick');
    const $tabs = menu.querySelector('.lbw-pm-tabs');
    const $list = menu.querySelector('.lbw-pm-list');
    const $foot = menu.querySelector('.lbw-pm-foot');

    field.innerHTML = `
        <div class="lbw-pick-field" role="button" tabindex="0" aria-haspopup="listbox" aria-expanded="false">
            <span class="lbw-pick-tag" hidden>${tr('память')}</span>
            <span class="lbw-pick-name"></span>
            <span class="lbw-pick-clear fa-solid fa-xmark" role="button" tabindex="0" title="${tr('Закрыть лорбук')}" hidden></span>
            <span class="lbw-pick-ar fa-solid fa-chevron-down" aria-hidden="true"></span>
        </div>`;
    const $field = field.querySelector('.lbw-pick-field');
    const $fTag = field.querySelector('.lbw-pick-tag');
    const $fName = field.querySelector('.lbw-pick-name');
    const $fClear = field.querySelector('.lbw-pick-clear');

    const all = () => (world_names || []).map(n => describeBook(n, d.cfg()));
    const groupKey = b => b.group ?? NO_GROUP;
    const groupTitle = k => (k === NO_GROUP ? tr('Без персонажа') : k);
    const count = n => `${n} ${plural(n, 'лорбук', 'лорбука', 'лорбуков')}`;

    // ----- the field in the toolbar -----
    function refreshField() {
        const cur = d.getCurrent();
        const b = cur ? describeBook(cur, d.cfg()) : null;
        const text = !b ? tr('--- выбери лорбук ---') : b.mem && b.group ? `${b.group} · ${b.label}` : b.name;
        // the toolbar is SillyTavern's page: touch it only when something really changed
        if ($fName.textContent !== text) $fName.textContent = text;
        if ($field.title !== (cur || '')) $field.title = cur || '';
        if ($fTag.hidden !== !b?.mem) $fTag.hidden = !b?.mem;
        if ($fClear.hidden !== !cur) $fClear.hidden = !cur;
        $field.classList.toggle('lbw-pick-empty', !cur);
    }

    // ----- the list -----
    function matches() {
        const s = q.trim().toLowerCase();
        const list = all();
        // the name of the file, and what the row says instead of it ("15.03.2026 18:40")
        const hit = b => !s || b.name.toLowerCase().includes(s) || (b.mem && b.label.toLowerCase().includes(s));
        return { s, list, books: list.filter(b => !b.mem && hit(b)), mem: list.filter(b => b.mem && hit(b)) };
    }

    function rowHTML(b, i, label, cls = '') {
        const cur = b.name === curName;
        return `<div class="lbw-pm-row${cls}${cur ? ' lbw-cur' : ''}${pick && sel.has(b.name) ? ' lbw-ticked' : ''}">`
            + (pick ? `<input type="checkbox" data-cb="${i}" data-fk="cb${i}"${sel.has(b.name) ? ' checked' : ''} aria-label="${esc(b.name)}">` : '')
            + `<button type="button" class="lbw-pm-go" data-pa="row" data-i="${i}" data-fk="r${i}" title="${esc(b.name)}"><span class="lbw-pm-nm">${esc(label)}</span></button></div>`;
    }

    function render() {
        const m = matches();
        // a book that is gone (deleted or renamed elsewhere) cannot stay ticked
        const names = new Set(m.list.map(b => b.name));
        for (const n of [...sel]) if (!names.has(n)) sel.delete(n);
        if (!sel.size && step) { step = 0; typed = ''; }

        curName = d.getCurrent();
        const fk = app.getRootNode().activeElement?.getAttribute?.('data-fk');
        const top = $list.scrollTop;

        $pick.textContent = pick ? tr('Готово') : tr('Выбрать');
        $pick.classList.toggle('lbw-on', pick);
        $pick.title = pick ? tr('Убрать галочки') : tr('Отметить несколько: перенести в память или удалить');
        $pick.disabled = !!busy;
        $search.disabled = !!busy;
        $tabs.innerHTML = ['books', 'mem'].map(t =>
            `<button type="button" role="tab" data-pa="tab" data-tab="${t}" aria-selected="${tab === t}" class="${tab === t ? 'lbw-on' : ''}"${busy ? ' disabled' : ''}>${t === 'books' ? tr('Лорбуки') : tr('Память')} <span class="lbw-cnt">${m[t].length}</span></button>`).join('');

        shown = m[tab];
        groupsShown = [];
        let h = '';
        if (tab === 'books') {
            h = shown.map((b, i) => rowHTML(b, i, b.name)).join('');
        } else {
            const groups = new Map();
            shown.forEach((b, i) => {
                const k = groupKey(b);
                if (!groups.has(k)) groups.set(k, []);
                groups.get(k).push(i);
            });
            const keys = [...groups.keys()].sort((a, b) => (a === NO_GROUP) - (b === NO_GROUP) || a.localeCompare(b));
            keys.forEach((k, g) => {
                // the newest chat first: SillyTavern's stamps sort as text
                const idx = groups.get(k).sort((a, b) => shown[b].name.localeCompare(shown[a].name));
                groupsShown.push({ key: k, idx });
                const isOpen = openGroups.has(k) || !!m.s;
                const allIn = idx.every(i => sel.has(shown[i].name));
                h += `<div class="lbw-pm-grp">`
                    + (pick ? `<input type="checkbox" data-cbg="${g}" data-fk="cg${g}"${allIn ? ' checked' : ''} aria-label="${esc(groupTitle(k))}">` : '')
                    + `<button type="button" class="lbw-pm-go" data-pa="group" data-g="${g}" data-fk="g${g}" aria-expanded="${isOpen}"><span class="lbw-pm-arrow">${isOpen ? '▾' : '▸'}</span><span class="lbw-pm-nm">${esc(groupTitle(k))}</span><span class="lbw-cnt">${idx.length}</span></button></div>`;
                if (isOpen) h += idx.map(i => rowHTML(shown[i], i, k === NO_GROUP ? shown[i].name : shown[i].label, ' lbw-pm-in')).join('');
            });
        }
        if (!shown.length) {
            const other = tab === 'books' ? 'mem' : 'books';
            if (m.s) {
                h = `<div class="lbw-pm-empty">${tr('Ничего не нашлось')}`
                    + (m[other].length ? ` <button type="button" class="lbw-link" data-pa="tab" data-tab="${other}">${other === 'mem' ? tr('В памяти есть: {0}', m[other].length) : tr('В лорбуках есть: {0}', m[other].length)}</button>` : '')
                    + '</div>';
            } else if (tab === 'books') {
                h = `<div class="lbw-pm-empty">${tr('Лорбуков пока нет')}</div>`;
            } else {
                const marks = parsePrefixes(d.cfg().memPrefixes ?? DEFAULT_MEM_PREFIXES).join(', ');
                h = `<div class="lbw-pm-empty">${marks ? tr('Сюда попадают лорбуки, в названии которых есть: {0}.', esc(marks)) : tr('Приписки для памяти не заданы.')} ${tr('Приписки меняются в «Расширения → SLAYlorebooks». Любой лорбук можно перенести сюда вручную: «Выбрать», галочка, «В память».')}</div>`;
            }
        }
        $list.innerHTML = h;
        $list.scrollTop = top;
        renderFoot(m);
        if (fk) menu.querySelector(`[data-fk="${fk}"]`)?.focus({ preventScroll: true });
    }

    function renderFoot(m) {
        $foot.hidden = !pick;
        if (!pick) { $foot.innerHTML = ''; return; }
        const n = sel.size;
        const picked = m.list.filter(b => sel.has(b.name));
        let h = '';
        if (busy) {
            h = `<div class="lbw-pm-bar"><span class="lbw-pm-busy">${esc(busy)}</span></div>`;
        } else if (step === 0) {
            const toMem = picked.some(b => !b.mem), toBooks = picked.some(b => b.mem);
            h = `<div class="lbw-pm-bar"><span>${tr('Выбрано: {0}', n)}</span>`
                + `<button type="button" class="lbw-link" data-pa="all"${shown.length ? '' : ' disabled'}>${m.s ? tr('все найденные') : tr('все на этой вкладке')}</button>`
                + `<button type="button" class="lbw-link" data-pa="none"${n ? '' : ' disabled'}>${tr('снять')}</button><span class="lbw-sp"></span>`
                + (toMem ? `<button type="button" class="lbw-btn" data-pa="to-mem">${tr('В память')}</button>` : '')
                + (toBooks ? `<button type="button" class="lbw-btn" data-pa="to-books">${tr('В лорбуки')}</button>` : '')
                + `<button type="button" class="lbw-btn lbw-pm-danger" data-pa="del1"${n ? '' : ' disabled'}>${tr('Удалить…')}</button></div>`;
        } else {
            h = `<div class="lbw-pm-confirm"><b>${tr('Удалить навсегда: {0}?', count(n))}</b><ul>`
                + picked.map(b => {
                    const why = d.usedBy(b.name);
                    return `<li${why.length ? ' class="lbw-pm-warn"' : ''}>${esc(b.name)}${why.length ? ` <span>(${esc(why.join(', '))})</span>` : ''}</li>`;
                }).join('') + '</ul>';
            if (error) h += `<div class="lbw-pm-err">${esc(error)}</div>`;
            if (step === 1) {
                h += `<label class="lbw-pm-keep"><input type="checkbox" data-keep${keep ? ' checked' : ''}> ${tr('Сначала скачать их копии одним архивом')}</label>`
                    + `<div class="lbw-pm-bar"><button type="button" class="lbw-btn" data-pa="cancel">${tr('Отмена')}</button><span class="lbw-sp"></span><button type="button" class="lbw-btn lbw-pm-danger" data-pa="del2">${tr('Дальше')}</button></div>`;
            } else {
                if (packed) h += `<div class="lbw-pm-sent">${tr('Архив с копиями отправлен на скачивание. Проверь, что файл сохранился, и только потом удаляй.')}</div>`;
                h += `<label class="lbw-pm-type">${tr('Вернуть будет нельзя. Чтобы удалить, введи число {0}:', n)} <input type="text" class="lbw-in lbw-pm-num" inputmode="numeric" autocomplete="off" value="${esc(typed)}"></label>`
                    + `<div class="lbw-pm-bar"><button type="button" class="lbw-btn" data-pa="cancel">${tr('Отмена')}</button><span class="lbw-sp"></span><button type="button" class="lbw-btn lbw-pm-danger" data-pa="del3"${typed.trim() === String(n) ? '' : ' disabled'}>${tr('Удалить {0}', n)}</button></div>`;
            }
            h += '</div>';
        }
        $foot.innerHTML = h;
    }

    // ----- place and visibility -----
    function place() {
        const a = app.getBoundingClientRect();
        const f = $field.getBoundingClientRect();
        const narrow = a.width < 560;
        const width = narrow ? a.width : Math.min(a.width, Math.max(f.width, 420));
        const left = narrow ? 0 : Math.max(0, Math.min(f.left - a.left, a.width - width));
        menu.style.left = left + 'px';
        menu.style.width = width + 'px';
    }

    function show() {
        if (open) return;
        open = true;
        q = '';
        $search.value = '';
        error = '';
        const cur = d.getCurrent();
        if (cur) {
            const b = describeBook(cur, d.cfg());
            tab = b.mem ? 'mem' : 'books';
            if (b.mem) openGroups.add(groupKey(b));
        }
        menu.hidden = false;
        $field.setAttribute('aria-expanded', 'true');
        place();
        render();
        $list.querySelector('.lbw-cur')?.scrollIntoView({ block: 'nearest' });
        // on a phone the keyboard would cover half of the list at once
        if (!coarse) $search.focus({ preventScroll: true });
    }

    function hide() {
        if (!open || busy) return;
        open = false;
        menu.hidden = true;
        $field.setAttribute('aria-expanded', 'false');
        pick = false;
        step = 0;
        typed = '';
        error = '';
        sel.clear();
    }

    // ----- pick mode actions -----
    function move(toMem) {
        const cfg = d.cfg();
        const manual = { ...(cfg.memManual || {}) };
        let n = 0;
        for (const name of sel) {
            const b = describeBook(name, cfg);
            if (b.mem === toMem) continue;
            // what the name says by itself; the hand-made choice is kept only when it differs
            const byName = describeBook(name, { memPrefixes: cfg.memPrefixes }).mem;
            if (byName === toMem) delete manual[name]; else manual[name] = toMem;
            n++;
        }
        cfg.memManual = manual;
        d.saveCfg();
        sel.clear();
        if (n) toastr.success(toMem ? tr('Перенесено в память: {0}', n) : tr('Перенесено в лорбуки: {0}', n));
        refreshField();
        render();
    }

    async function packCopies() {
        const names = [...sel];
        busy = tr('Собираю копии: 0 из {0}', names.length);
        render();
        try {
            await d.flush();
            // the copy comes from the file: an open book whose edits did not reach it would be saved without them
            const dirty = d.unsaved();
            if (dirty && names.includes(dirty)) throw new Error('the open lorebook is not saved yet');
            const files = archiveNames(names);
            const out = [];
            for (let i = 0; i < names.length; i++) {
                // for a file that is gone the server answers with an empty book: that is not a copy
                if (!world_names.includes(names[i])) throw new Error('no such lorebook: ' + names[i]);
                const data = await readBookFile(names[i]);
                out.push({ name: files[i], text: JSON.stringify(data) });
                busy = tr('Собираю копии: {0} из {1}', i + 1, names.length);
                renderFoot(matches());
            }
            const p = n => String(n).padStart(2, '0');
            const t = new Date();
            saveBlob(zipStore(out), `lorebooks-${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}.zip`);
            return true;
        } catch (e) {
            console.error('[SLAYlorebooks] backup before delete failed', e);
            error = tr('Не получилось собрать копии, ничего не удалено. Попробуй ещё раз или сними галочку.');
            return false;
        } finally {
            busy = '';
        }
    }

    async function toStep2() {
        error = '';
        if (keep && !(await packCopies())) { render(); return; }
        packed = keep;
        step = 2;
        typed = '';
        render();
        menu.querySelector('.lbw-pm-num')?.focus();
    }

    async function runDelete() {
        const names = [...sel];
        if (!names.length || typed.trim() !== String(names.length)) return;
        busy = tr('Удаляю: 0 из {0}', names.length);
        render();
        let res = { done: [], failed: names };
        try {
            res = await d.deleteBooks(names, i => {
                busy = tr('Удаляю: {0} из {1}', i + 1, names.length);
                renderFoot(matches());
            });
        } catch (e) {
            console.error('[SLAYlorebooks] mass delete failed', e);
        }
        busy = '';
        const cfg = d.cfg();
        if (cfg.memManual) {
            for (const n of res.done) delete cfg.memManual[n];
            d.saveCfg();
        }
        for (const n of res.done) sel.delete(n);
        step = 0;
        typed = '';
        if (res.done.length) toastr.success(tr('Удалено: {0}', count(res.done.length)));
        if (res.failed.length) {
            // what could not be deleted stays ticked, and its group opens so that it is in sight
            error = '';
            for (const n of res.failed) {
                const b = describeBook(n, cfg);
                if (b.mem) openGroups.add(groupKey(b));
            }
            toastr.error(tr('Не удалились: {0}', res.failed.join(', ')), '', { timeOut: 10000 });
        } else pick = false;
        refreshField();
        render();
    }

    // ----- events -----
    menu.addEventListener('click', ev => {
        const t = ev.target.closest('[data-pa]');
        if (!t || busy || t.disabled) return;
        const pa = t.dataset.pa;
        if (pa === 'pick') { pick = !pick; step = 0; typed = ''; error = ''; if (!pick) sel.clear(); render(); }
        else if (pa === 'tab') {
            if (tab === t.dataset.tab) return;
            tab = t.dataset.tab === 'mem' ? 'mem' : 'books';
            prefs().pickTab = tab;
            savePrefs();
            $list.scrollTop = 0;
            render();
        }
        else if (pa === 'group') {
            const g = groupsShown[Number(t.dataset.g)];
            if (!g) return;
            if (openGroups.has(g.key)) openGroups.delete(g.key); else openGroups.add(g.key);
            render();
        }
        else if (pa === 'row') {
            const b = shown[Number(t.dataset.i)];
            if (!b) return;
            if (pick) {
                if (step) return; // the list under a confirmation is not for ticking
                if (sel.has(b.name)) sel.delete(b.name); else sel.add(b.name);
                render();
            } else { hide(); d.openBook(b.name); }
        }
        else if (pa === 'all') { shown.forEach(b => sel.add(b.name)); render(); }
        else if (pa === 'none') { sel.clear(); render(); }
        else if (pa === 'to-mem') move(true);
        else if (pa === 'to-books') move(false);
        else if (pa === 'del1') { if (sel.size) { step = 1; error = ''; render(); } }
        else if (pa === 'cancel') { step = 0; typed = ''; error = ''; render(); }
        else if (pa === 'del2') toStep2();
        else if (pa === 'del3') runDelete();
    });

    menu.addEventListener('change', ev => {
        const t = ev.target;
        if (busy) return;
        if (t.dataset.cb != null) {
            const b = shown[Number(t.dataset.cb)];
            if (!b || step) { render(); return; }
            if (t.checked) sel.add(b.name); else sel.delete(b.name);
            render();
        } else if (t.dataset.cbg != null) {
            const g = groupsShown[Number(t.dataset.cbg)];
            if (!g || step) { render(); return; }
            g.idx.forEach(i => { if (t.checked) sel.add(shown[i].name); else sel.delete(shown[i].name); });
            render();
        } else if ('keep' in t.dataset) keep = t.checked;
    });

    menu.addEventListener('input', ev => {
        const t = ev.target;
        if (t === $search) { q = t.value; $list.scrollTop = 0; render(); }
        else if (t.classList.contains('lbw-pm-num')) {
            typed = t.value;
            const btn = menu.querySelector('[data-pa="del3"]');
            if (btn) btn.disabled = typed.trim() !== String(sel.size);
        }
    });

    menu.addEventListener('keydown', ev => {
        if (ev.key === 'Escape') {
            ev.preventDefault();
            if (busy) return;
            if (step) { step = 0; typed = ''; error = ''; render(); } else { hide(); $field.focus(); }
        } else if (ev.key === 'Enter' && ev.target === $search && !pick && q.trim() && shown.length) {
            ev.preventDefault();
            const first = tab === 'mem' && groupsShown.length ? shown[groupsShown[0].idx[0]] : shown[0];
            hide();
            d.openBook(first.name);
        } else if (ev.key === 'Enter' && ev.target.classList?.contains('lbw-pm-num')) {
            ev.preventDefault();
            runDelete();
        }
    });

    $field.addEventListener('click', ev => {
        if (ev.target.closest('.lbw-pick-clear')) {
            ev.stopPropagation();
            if (busy) return;
            hide();
            d.openBook(null);
            return;
        }
        if (open) hide(); else show();
    });
    $field.addEventListener('keydown', ev => {
        if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'ArrowDown') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (ev.target.closest('.lbw-pick-clear')) { if (!busy) { hide(); d.openBook(null); } return; }
        if (open && ev.key !== 'ArrowDown') hide(); else show();
    });

    // a press anywhere else closes the list, like any drop-down
    document.addEventListener('pointerdown', ev => {
        if (!open || busy) return;
        const path = ev.composedPath();
        if (path.includes(menu) || path.includes(field)) return;
        hide();
    }, true);
    window.addEventListener('resize', () => { if (open) place(); });

    refreshField();
    return {
        /** the book list or the selected book changed in SillyTavern */
        refresh() { refreshField(); if (open) render(); },
        hide,
        get open() { return open; },
    };
}
