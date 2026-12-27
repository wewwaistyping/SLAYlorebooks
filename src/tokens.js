// Exact token counts (SillyTavern's own tokenizer) for list rows, folders and totals.
// Counted in the background, three at a time, cached by text; until a count arrives the UI shows "≈".
// The cache is also kept in localStorage, so a lorebook opened once stays exact after a reload
// (phones reload the tab often, and every count is a request to the server).
import { getFriendlyTokenizerName } from '../../../../tokenizers.js';
import { approxTokens } from './util.js';

const STORE_KEY = 'slaylore.tokens';
const MEM_CAP = 20000;
const DISK_CAP = 6000;
const MAX_PARALLEL = 3;

const cache = new Map();      // text -> number, for the current tokenizer only
const pending = new Set();    // texts queued or being counted
const queue = [];
let running = 0;
let listener = null;
let ready = new Set();
let notifyTimer = 0;
let tokenizer = '';           // tokenizer the cache belongs to
let disk = new Map();         // hash -> number, mirrored to localStorage
let diskTimer = 0;
const failed = new Set();     // texts this tokenizer gave no count for: they keep the estimate
let warm = '';                // tokenizer that has already answered once
let first = null;             // its first count, while it runs

export function onTokens(fn) { listener = fn; }

/** Counts depend on the tokenizer; switching API or model empties the cache. */
function tokenizerKey() {
    try {
        const t = getFriendlyTokenizerName();
        return `${t.tokenizerKey}|${t.tokenizerName}`;
    } catch { return 'unknown'; }
}

function syncTokenizer() {
    const k = tokenizerKey();
    if (k === tokenizer) return;
    tokenizer = k;
    cache.clear();
    failed.clear();
    forgetQueue();
    disk = loadDisk(k);
}

// 32-bit FNV-1a plus the length: enough to tell lorebook entries apart.
function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36) + ':' + s.length;
}

function loadDisk(k) {
    try {
        const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
        if (raw && raw.tokenizer === k && raw.counts && typeof raw.counts === 'object') return new Map(Object.entries(raw.counts));
    } catch { /* no storage or corrupt: start empty */ }
    return new Map();
}

function saveDiskSoon() {
    clearTimeout(diskTimer);
    diskTimer = setTimeout(() => {
        try {
            while (disk.size > DISK_CAP) disk.delete(disk.keys().next().value);
            localStorage.setItem(STORE_KEY, JSON.stringify({ tokenizer, counts: Object.fromEntries(disk) }));
        } catch { /* storage full or disabled: the in-memory cache still works */ }
    }, 2000);
}

/** { n, exact } — the cached exact count or the estimate. */
export function tokenInfo(text) {
    const s = text ?? '';
    if (!s) return { n: 0, exact: true };
    // the first list after a page load is drawn before anything asked for counts: load the saved ones now
    if (!tokenizer) syncTokenizer();
    let n = cache.get(s);
    if (n == null) {
        const d = disk.get(hash(s));
        if (d > 0) { n = d; cache.set(s, n); } // a 0 kept by an older version was a failed count
    }
    return n != null ? { n, exact: true } : { n: approxTokens(s), exact: false };
}

/** Sum of several texts; exact only when every part is exact. */
export function tokenSum(texts) {
    let n = 0, exact = true;
    for (const t of texts) { const i = tokenInfo(t); n += i.n; if (!i.exact) exact = false; }
    return { n, exact };
}

export function requestTokens(texts) {
    syncTokenizer();
    for (const t of texts) {
        const s = t ?? '';
        if (!s || pending.has(s) || failed.has(s) || tokenInfo(s).exact) continue;
        pending.add(s);
        queue.push(s);
    }
    pump();
}

/** Count one text now (used by the editor for the open entry). */
export async function countNow(text) {
    const s = text ?? '';
    if (!s) return 0;
    syncTokenizer();
    const known = tokenInfo(s);
    if (known.exact) return known.n;
    const forKey = tokenizer;
    const n = await count(s);
    if (forKey === tokenizer) remember(s, n);
    return n;
}

/**
 * SillyTavern's server loads a tokenizer on its first request, and requests that come while it is loading get 0.
 * So the first count of every tokenizer goes alone, the others wait for it.
 */
async function count(s) {
    const key = tokenizer;
    while (warm !== key && first) await first;
    if (warm === key) return ask(s);
    const p = ask(s);
    // a request that hangs must not hold the others for good
    first = Promise.race([p, new Promise(r => setTimeout(r, 15000))]).catch(() => {}).then(() => { first = null; warm = key; });
    return p;
}

/** The count, or null when the tokenizer gave none: text that is not blank cannot be 0 tokens long. */
async function ask(s) {
    const st = SillyTavern.getContext();
    let n = await st.getTokenCountAsync(s);
    if (n > 0) return n;
    if (!s.trim()) return 0;
    if (st.mainApi !== 'openai') {
        // SillyTavern has kept that 0 for this text; with another padding it asks the server again
        await new Promise(r => setTimeout(r, 1000));
        n = await st.getTokenCountAsync(s, 1) - 1;
    }
    return n > 0 ? n : null;
}

export function forgetQueue() {
    queue.length = 0;
    pending.clear();
}

function remember(s, n) {
    if (!Number.isFinite(n)) return;
    cache.set(s, n);
    if (cache.size > MEM_CAP) cache.delete(cache.keys().next().value);
    disk.set(hash(s), n);
    saveDiskSoon();
    ready.add(s);
    // Throttle, not debounce: counts keep arriving for a whole book, and the list should fill in as they come.
    if (notifyTimer) return;
    notifyTimer = setTimeout(() => {
        notifyTimer = 0;
        const done = ready;
        ready = new Set();
        listener?.(done);
    }, 400);
}

function pump() {
    while (running < MAX_PARALLEL && queue.length) {
        const s = queue.shift();
        const forKey = tokenizer;
        running++;
        count(s)
            .then(n => { if (forKey !== tokenizer) return; if (n === null) failed.add(s); else remember(s, n); })
            .catch(() => { /* tokenizer unavailable: keep the estimate */ })
            .finally(() => { pending.delete(s); running--; pump(); });
    }
}
