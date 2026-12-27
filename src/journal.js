// A short journal of what was done to lorebooks, for bug reports. It lives in this browser only and is never sent
// anywhere: the user copies the report and sends it on. No texts, keys or titles are in it, only numbers and sizes.
// Kept: this visit and the one before (people reload the page as soon as something breaks). Nothing here may ever
// get in the way of the work itself, so every function swallows its own errors.
import { tr } from './i18n.js';

const LIMIT = 200;
const KEY = 'slaylorebooks.journal.'; // + 0 | 1: two visits by turns, + "now": which one is the latest
const SAME_EDIT = 120000, SAME_STEP = 400;

let on = true;
let list = [];       // { t, what, book, uid, field, a, b, more }
let slot = null;     // where this visit is stored; picked at the first line, so that merely opening the page wipes nothing
let timer = 0;
const started = Date.now();
const letters = new Map();

const safe = fn => (...args) => { try { return fn(...args); } catch { return undefined; } };

function letter(name) {
    if (!name) return '';
    if (!letters.has(name)) {
        const i = letters.size;
        letters.set(name, (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26));
    }
    return letters.get(name);
}

/** What may be shown of a value: how long it is; a number or a tick as it is. */
const size = v => typeof v === 'string' || Array.isArray(v) ? v.length : typeof v === 'object' ? null : v;

function store() {
    clearTimeout(timer);
    timer = 0;
    if (!on || !list.length) return;
    if (slot === null) {
        slot = localStorage.getItem(KEY + 'now') === '0' ? '1' : '0';
        localStorage.setItem(KEY + 'now', slot);
    }
    localStorage.setItem(KEY + slot, JSON.stringify({ started, list }));
}
const later = () => { timer ||= setTimeout(safe(store), 1500); };

export const note = safe((what, book, more = {}) => {
    if (!on) return;
    list.push({ t: Date.now(), what, book: letter(book), ...more });
    if (list.length > LIMIT) list.splice(0, list.length - LIMIT);
    later();
});

/** An edit of one entry. Typing makes one line, not a hundred; the same change to many entries at once is one line too. */
export const noteEdit = safe((book, uid, field, before, after) => {
    if (!on) return;
    const now = Date.now(), b = letter(book);
    const same = x => x && x.what === 'edit' && x.book === b && x.field === field;
    let last = list[list.length - 1];
    // edit, saved, the same edit goes on: the "saved" in between is of no use
    if (last?.what === 'saved' && same(list[list.length - 2]) && list[list.length - 2].uid === uid && now - last.t < SAME_EDIT) {
        list.pop();
        last = list[list.length - 1];
    }
    if (same(last) && last.uid === uid && !last.more && now - last.t < SAME_EDIT) Object.assign(last, { t: now, b: size(after) });
    else if (same(last) && last.uid !== uid && now - last.t < SAME_STEP) Object.assign(last, { t: now, more: (last.more || 0) + 1 });
    else note('edit', book, { uid, field, a: size(before), b: size(after) });
    later();
});

/** Quotes and patterns in an error message can hold a piece of the lorebook. */
export const plainError = e => {
    const text = String(e?.message ?? e ?? '').replace(/\/[\s\S]*\//g, '/…/').replace(/(["'`«“])[\s\S]*?(["'`»”])/g, '$1…$2').slice(0, 140);
    const at = /bundle\.js:\d+:\d+/.exec(String(e?.stack ?? ''))?.[0];
    return at ? `${text} (${at})` : text;
};
export const noteError = safe((book, e) => note('error', book, { a: plainError(e) }));

export const setJournal = safe(value => {
    on = value;
    if (on) return;
    list = [];
    clearTimeout(timer);
    timer = 0;
    slot = null;
    for (const k of ['0', '1', 'now']) localStorage.removeItem(KEY + k);
});

const FIELDS = { content: 'текст', key: 'ключи', keysecondary: 'вторичные ключи', comment: 'название', disable: 'выключена', mode: 'режим', position: 'позиция', place: 'место в списке' };
const two = n => String(n).padStart(2, '0');
const clock = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const day = t => { const d = new Date(t); return `${two(d.getDate())}.${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`; };

function line(x) {
    const entry = `${x.book}, ${tr('запись {0}', x.uid)}`;
    switch (x.what) {
        case 'open': return tr('открыт лорбук {0}: записей {1}, {2} КБ', x.book, x.a, x.b);
        case 'edit': {
            if (x.field === 'deleted') return `${entry}${x.more ? ' ' + tr('и ещё {0}', x.more) : ''}: ${tr('удалена')}`;
            const field = FIELDS[x.field] ? tr(FIELDS[x.field]) : x.field;
            const change = x.a === undefined || x.a === null || x.b === null ? '' : ` ${x.a} → ${x.b}`;
            return `${entry}${x.more ? ' ' + tr('и ещё {0}', x.more) : ''}: ${field}${x.more ? '' : change}`;
        }
        case 'new': return `${entry}: ${tr('создана')}`;
        case 'number': return `${entry}: ${tr('теперь под номером {0}, старый заняла чужая запись', x.a)}`;
        case 'saved': return `${x.book}: ${tr('сохранено за {0} с', (x.a / 1000).toFixed(1))}`;
        case 'again': return `${x.book}: ${tr('закрытый лорбук записан ещё раз, в файл попала старая копия')}`;
        case 'other': return `${x.book}: ${tr('сохранила таверна или другое расширение, записей {0} → {1}', x.a, x.b)}`;
        case 'move': return tr(x.b ? tr('перенесено из {0} в {1}, записей: {2}') : tr('скопировано из {0} в {1}, записей: {2}'), x.book, x.to, x.a);
        case 'newbook': return tr('создан лорбук {0}', x.book);
        case 'delbook': return tr('удалён лорбук {0}', x.book);
        case 'native': return `${x.book}: ${tr('родная кнопка таверны')} ${x.a}`;
        case 'switch': return x.a ? tr('расширение включено') : tr('расширение выключено');
        case 'error': return `${x.book ? x.book + ': ' : ''}${tr('ОШИБКА')} ${x.a}`;
        default: return x.what;
    }
}

export const noteMove = safe((from, to, count, move) => note('move', from, { to: letter(to), a: count, b: move }));

function device() {
    const ua = navigator.userAgent;
    // Android calls itself "Linux; Android", an iPad calls itself a Mac
    const names = ['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'Linux'];
    let system = names.find(n => ua.includes(n)) ?? '?';
    if (system === 'Macintosh' && navigator.maxTouchPoints > 1) system = 'iPad';
    const m = /(CriOS|FxiOS|Firefox|Edg|OPR|YaBrowser|SamsungBrowser)\/(\d+)/.exec(ua) || /(Chrome)\/(\d+)/.exec(ua) || /(Version)\/([\d.]+).*Safari/.exec(ua);
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
    return `${system}, ${m ? `${m[1] === 'Version' ? 'Safari' : m[1]} ${m[2]}` : '?'}, ${innerWidth}×${innerHeight}${touch ? ', touch' : ''}, ${navigator.language}`;
}

function visits() {
    let before = null;
    try {
        const latest = localStorage.getItem(KEY + 'now');
        const other = slot === null ? latest : slot === '0' ? '1' : '0';
        before = JSON.parse(localStorage.getItem(KEY + other) || 'null');
    } catch { /* nothing readable from last time */ }
    return { now: { started, list }, before };
}

/** The text for the developer. `head`: versions and the other extensions, from the caller. */
export function report(head) {
    const { now, before } = visits();
    const block = (title, v) => [`${title}, ${day(v.started)}`, ...(v.list.length ? v.list.map(x => `${clock(x.t)}  ${line(x)}`) : [tr('ничего не менялось')])];
    return [...head, device(), '', ...(Array.isArray(before?.list) ? [...block(tr('Прошлый заход'), before), ''] : []), ...block(tr('Этот заход'), now)].join('\n');
}

addEventListener('pagehide', safe(store));
document.addEventListener('visibilitychange', safe(() => { if (document.visibilityState === 'hidden') store(); }));
const ours = (file, e) => /\/SLAYlorebooks\//i.test(`${file || ''} ${e?.stack || ''}`);
addEventListener('error', safe(ev => { if (ours(ev.filename, ev.error)) noteError(null, ev.error ?? ev.message); }));
addEventListener('unhandledrejection', safe(ev => { if (ours('', ev.reason)) noteError(null, ev.reason); }));
