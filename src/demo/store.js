// The demo's persistence layer.
//
// One JSON document holds every table. It is seeded once from `seed.js` and
// then written back to `localStorage` after each mutation. There is no server
// and no network: a reload restores exactly what the user last saw.

import { buildSeedState, DEMO_STATE_VERSION } from './seed.js';

const STORAGE_KEY = 'clinic.demo.state';

let state = null;

function storage() {
    try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
        return null;
    }
}

function readSaved() {
    const store = storage();
    if (!store) return null;
    try {
        const raw = store.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed?.version !== DEMO_STATE_VERSION) return null;
        return parsed;
    } catch {
        return null;
    }
}

function writeSaved(next) {
    const store = storage();
    if (!store) return;
    try {
        store.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
        // A full quota must not break the screen that is being saved: the
        // in-memory copy stays correct until the tab is closed.
        console.warn('Demo storage is full; keeping changes for this tab only.', error);
    }
}

/** The live state. Seeds and persists on first use. */
export function getState() {
    if (state) return state;
    state = readSaved() ?? buildSeedState();
    writeSaved(state);
    return state;
}

/** Persist the current state after a mutation. */
export function persistState() {
    if (state) writeSaved(state);
}

/** A table array that always exists. */
export function table(name) {
    const current = getState();
    if (!Array.isArray(current[name])) current[name] = [];
    return current[name];
}

/** Deep enough for the JSON-shaped rows the app stores. */
export function cloneRow(row) {
    if (row === null || row === undefined) return row;
    return JSON.parse(JSON.stringify(row));
}

/** Throw the seeded state away and reload the page. */
export function resetDemoState() {
    state = null;
    const store = storage();
    try {
        store?.removeItem(STORAGE_KEY);
    } catch {
        // ignore
    }
    if (typeof location !== 'undefined') location.reload();
}

/** A stable-enough id for a new row. */
export function newId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}