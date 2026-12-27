// The character filter of an entry, in both shapes SillyTavern has used for it:
//   before 1.20:  { isExclude, names: [file names], tags: [tag ids] }
//   since 1.20:   [{ type: 'character' | 'tag' | 'persona', name, state: 'oneOf' | 'required' | 'excluded' }]
// ST 1.20 rewrites the old shape when it loads a book itself; the editor reads the file directly, so it meets both.
import * as WI from '../../../../world-info.js';

const STATES = ['oneOf', 'required', 'excluded'];

/** True on a SillyTavern that keeps the filter as a list. The name is new in 1.20, so it is looked up, not imported. */
export const listFilter = 'CHARACTER_FILTER_STATES' in Object(WI);

/**
 * The filter as a list of { type, name, state }, whatever shape it is stored in. Does not change the entry.
 * The old shape is mapped the way ST's own migration maps it.
 * @param {any} cf entry.characterFilter
 * @returns {{type:string, name:string, state:string}[]}
 */
export function filterItems(cf) {
    if (Array.isArray(cf)) {
        return cf.filter(x => x && typeof x === 'object').map(x => ({
            type: String(x.type),
            name: String(x.name),
            state: STATES.includes(x.state) ? x.state : (x.exclude ? 'excluded' : 'oneOf'),
        }));
    }
    if (!cf || typeof cf !== 'object') return [];
    const names = Array.isArray(cf.names) ? cf.names : [], tags = Array.isArray(cf.tags) ? cf.tags : [];
    const item = (type, name, state) => ({ type, name: String(name), state });
    if (cf.isExclude) return [...names.map(n => item('character', n, 'excluded')), ...tags.map(g => item('tag', g, 'excluded'))];
    // Names and tags together used to mean "one of the names AND the tags".
    const tagState = names.length && tags.length ? 'required' : 'oneOf';
    return [...names.map(n => item('character', n, 'oneOf')), ...tags.map(g => item('tag', g, tagState))];
}

/**
 * ST 1.20's rule: an excluded item that matches keeps the entry out, every required item must match,
 * and of the "one of" items at least one must.
 * @param {{type:string, name:string, state:string}[]} items
 * @param {{ file: string, tagIds: string[], persona: string }} cur what is active in the chat
 * @returns {{ why: 'excluded' | 'other', item: object } | null} null when the entry is let through
 */
export function filterBlock(items, cur) {
    if (!items.length) return null;
    const hit = it => {
        if (it.type === 'character') return !!cur.file && it.name === cur.file;
        if (it.type === 'tag') return cur.tagIds.includes(it.name);
        if (it.type === 'persona') return !!cur.persona && it.name === cur.persona;
        return false;
    };
    const excluded = items.find(it => it.state === 'excluded' && hit(it));
    if (excluded) return { why: 'excluded', item: excluded };
    const required = items.find(it => it.state === 'required' && !hit(it));
    if (required) return { why: 'other', item: required };
    const oneOf = items.filter(it => it.state === 'oneOf');
    if (oneOf.length && !oneOf.some(hit)) return { why: 'other', item: oneOf.find(it => it.type !== 'persona') || oneOf[0] };
    return null;
}
