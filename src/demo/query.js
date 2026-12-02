// A small, local stand-in for the slice of PostgREST/supabase-js the app uses.
//
// Every service module (`patients.js`, `options.js`, `dashboard.js`, ...) keeps
// its normal query chains — `.from('patients').select(...).eq(...).order(...)`
// — and this builder evaluates them against the seeded state instead of a
// network. The supported surface is deliberately limited to the operators the
// app actually calls.

import { DEMO_USER, buildSearchText } from './seed.js';
import { cloneRow, getState, newId, persistState, table } from './store.js';

function fail(message, code = 'PGRST100') {
    return { message, code, details: null, hint: null };
}

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** SQL `ILIKE` -> a case-insensitive regular expression. */
function likePattern(pattern) {
    const text = String(pattern ?? '');
    let out = '^';
    for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (char === '\\') {
            index += 1;
            if (index < text.length) out += escapeRegExp(text[index]);
            continue;
        }
        if (char === '%') out += '.*';
        else if (char === '_') out += '.';
        else out += escapeRegExp(char);
    }
    out += '$';
    return new RegExp(out, 'i');
}

function valueAt(row, column) {
    if (column === 'search_text') return row.search_text ?? buildSearchText(row);
    return row[column];
}

function looseEqual(left, right) {
    if (left === right) return true;
    if (left === null || left === undefined || right === null || right === undefined) return false;
    if (typeof left === 'boolean' || typeof right === 'boolean') return Boolean(left) === Boolean(right);
    if (typeof left === 'number' || typeof right === 'number') return Number(left) === Number(right);
    return String(left) === String(right);
}

function compareValues(left, right) {
    const a = left === null || left === undefined ? '' : left;
    const b = right === null || right === undefined ? '' : right;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'boolean' || typeof b === 'boolean') return Number(a) - Number(b);
    return String(a).localeCompare(String(b));
}

function parseOr(expression) {
    const clauses = [];
    let current = '';
    let depth = 0;
    for (const char of String(expression ?? '')) {
        if (char === '(') depth += 1;
        if (char === ')') depth = Math.max(0, depth - 1);
        if (char === ',' && depth === 0) {
            if (current.trim()) clauses.push(current.trim());
            current = '';
            continue;
        }
        current += char;
    }
    if (current.trim()) clauses.push(current.trim());
    return clauses.map((clause) => {
        const dot = clause.indexOf('.');
        if (dot < 0) return null;
        const column = clause.slice(0, dot);
        const rest = clause.slice(dot + 1);
        const opDot = rest.indexOf('.');
        if (opDot < 0) return null;
        return { column, op: rest.slice(0, opDot), value: rest.slice(opDot + 1) };
    }).filter(Boolean);
}

function matchesClause(row, clause) {
    const actual = valueAt(row, clause.column);
    switch (clause.op) {
        case 'eq': return looseEqual(actual, clause.value);
        case 'neq': return !looseEqual(actual, clause.value);
        case 'in': {
            const list = String(clause.value).replace(/^\(|\)$/g, '').split(',').map((item) => item.trim());
            return list.some((item) => looseEqual(actual, item));
        }
        case 'ilike': return likePattern(clause.value).test(String(actual ?? ''));
        case 'like': return likePattern(clause.value).test(String(actual ?? ''));
        case 'gte': return compareValues(actual, clause.value) >= 0;
        case 'lte': return compareValues(actual, clause.value) <= 0;
        case 'gt': return compareValues(actual, clause.value) > 0;
        case 'lt': return compareValues(actual, clause.value) < 0;
        case 'is': return clause.value === 'null' ? actual === null || actual === undefined : looseEqual(actual, clause.value);
        default: return true;
    }
}

// ---------------------------------------------------------------------------
// Row defaults
// ---------------------------------------------------------------------------

function normalizePatient(row) {
    const next = cloneRow(row);
    const now = new Date().toISOString();
    if (!next.id) next.id = newId();
    if (!next.created_at) next.created_at = now;
    next.updated_at = now;
    if (next.record_type === undefined || next.record_type === null) next.record_type = 'patient';
    if (next.is_completed === undefined || next.is_completed === null) next.is_completed = false;
    if (!Array.isArray(next.notes)) next.notes = next.notes ? [next.notes] : [];
    if (!Array.isArray(next.attachments)) next.attachments = next.attachments ? [next.attachments] : [];
    if (!next.user_id) next.user_id = DEMO_USER.id;
    if (!next.registered_by_name) next.registered_by_name = DEMO_USER.name;
    next.search_text = buildSearchText(next);
    return next;
}

function normalizeInsert(name, row) {
    const next = cloneRow(row ?? {});
    const now = new Date().toISOString();
    if (!next.id) next.id = newId();
    if (!next.created_at) next.created_at = now;

    switch (name) {
        case 'patients':
            return normalizePatient(next);
        case 'users':
            if (next.is_super_admin === undefined) next.is_super_admin = false;
            if (!Array.isArray(next.read_sections)) next.read_sections = [];
            if (!Array.isArray(next.write_sections)) next.write_sections = [];
            return next;
        case 'app_options':
            if (next.active === undefined) next.active = true;
            if (next.sort_order === undefined) next.sort_order = 0;
            next.label_en = next.label_en ?? '';
            next.label_ar = next.label_ar ?? '';
            return next;
        case 'import_jobs':
            if (!next.updated_at) next.updated_at = now;
            if (next.status === undefined) next.status = 'uploaded';
            if (next.counts === undefined) next.counts = {};
            if (next.tokens_in === undefined) next.tokens_in = 0;
            if (next.tokens_out === undefined) next.tokens_out = 0;
            if (next.token_cap === undefined) next.token_cap = 0;
            if (next.config === undefined) next.config = {};
            if (next.hints === undefined) next.hints = '';
            if (next.section === undefined) next.section = null;
            return next;
        case 'import_chunks':
            if (next.status === undefined) next.status = 'queued';
            if (next.attempts === undefined) next.attempts = 0;
            if (next.kind === undefined) next.kind = 'text';
            if (next.payload === undefined) next.payload = {};
            return next;
        case 'import_rows':
            if (!next.updated_at) next.updated_at = now;
            if (next.version === undefined) next.version = 1;
            if (!Array.isArray(next.acknowledged)) next.acknowledged = [];
            if (next.removed === undefined) next.removed = false;
            if (next.status === undefined) next.status = 'review';
            if (!Array.isArray(next.issues)) next.issues = [];
            if (!next.cells) next.cells = {};
            if (!Array.isArray(next.src)) next.src = [];
            return next;
        default:
            return next;
    }
}

function normalizeUpdate(name, merged, _before) {
    const next = cloneRow(merged);
    switch (name) {
        case 'patients':
            return normalizePatient(next);
        case 'import_jobs':
            next.updated_at = new Date().toISOString();
            return next;
        case 'import_rows':
            next.updated_at = new Date().toISOString();
            return next;
        default:
            return next;
    }
}

function uniqueViolation(rows, candidate, columns) {
    for (const column of columns) {
        const value = candidate[column];
        if (value === null || value === undefined || value === '') continue;
        const clash = rows.some((row) => row.id !== candidate.id && looseEqual(row[column], value));
        if (clash) return column;
    }
    return null;
}

// ---------------------------------------------------------------------------
// The builder
// ---------------------------------------------------------------------------

export class LocalQuery {
    constructor(name) {
        this.name = name;
        this.op = 'select';
        this.columns = '*';
        this.returning = false;
        this.countMode = null;
        this.head = false;
        this.filters = [];
        this.orders = [];
        this.limitCount = null;
        this.rangeFrom = null;
        this.rangeTo = null;
        this.singular = null;
        this.payload = null;
        this.patch = null;
        this.upsertOptions = {};
    }

    select(columns = '*', options = {}) {
        if (this.op === 'select') this.columns = columns;
        this.returning = true;
        if (options.count) this.countMode = options.count;
        if (options.head) this.head = true;
        return this;
    }

    insert(payload) {
        this.op = 'insert';
        this.payload = payload;
        return this;
    }

    update(patch) {
        this.op = 'update';
        this.patch = patch;
        return this;
    }

    delete() {
        this.op = 'delete';
        return this;
    }

    upsert(payload, options = {}) {
        this.op = 'upsert';
        this.payload = payload;
        this.upsertOptions = options;
        return this;
    }

    eq(column, value) { this.filters.push({ column, op: 'eq', value }); return this; }
    neq(column, value) { this.filters.push({ column, op: 'neq', value }); return this; }
    gt(column, value) { this.filters.push({ column, op: 'gt', value }); return this; }
    gte(column, value) { this.filters.push({ column, op: 'gte', value }); return this; }
    lt(column, value) { this.filters.push({ column, op: 'lt', value }); return this; }
    lte(column, value) { this.filters.push({ column, op: 'lte', value }); return this; }
    like(column, value) { this.filters.push({ column, op: 'like', value }); return this; }
    ilike(column, value) { this.filters.push({ column, op: 'ilike', value }); return this; }
    is(column, value) { this.filters.push({ column, op: 'is', value }); return this; }
    in(column, values) { this.filters.push({ column, op: 'in', value: values }); return this; }

    or(expression) {
        this.filters.push({ or: parseOr(expression) });
        return this;
    }

    order(column, options = {}) {
        this.orders.push({ column, ascending: options.ascending !== false });
        return this;
    }

    limit(count) {
        this.limitCount = Number(count);
        return this;
    }

    range(from, to) {
        this.rangeFrom = Number(from);
        this.rangeTo = Number(to);
        return this;
    }

    single() {
        this.singular = 'single';
        return this;
    }

    maybeSingle() {
        this.singular = 'maybe';
        return this;
    }

    _matched(row) {
        for (const filter of this.filters) {
            if (filter.or) {
                if (!filter.or.some((clause) => matchesClause(row, clause))) return false;
                continue;
            }
            if (!matchesClause(row, filter)) return false;
        }
        return true;
    }

    _sorted(rows) {
        if (this.orders.length === 0) return rows;
        return [...rows].sort((left, right) => {
            for (const order of this.orders) {
                const result = compareValues(valueAt(left, order.column), valueAt(right, order.column));
                if (result !== 0) return order.ascending ? result : -result;
            }
            return 0;
        });
    }

    _paged(rows) {
        let out = rows;
        if (this.rangeFrom !== null && this.rangeTo !== null) {
            out = out.slice(this.rangeFrom, this.rangeTo + 1);
        }
        if (Number.isInteger(this.limitCount) && this.limitCount >= 0) {
            out = out.slice(0, this.limitCount);
        }
        return out;
    }

    _singular(rows) {
        if (rows.length === 0) {
            if (this.singular === 'maybe') return { data: null, error: null };
            return { data: null, error: fail('JSON object requested, but no rows were returned', 'PGRST116') };
        }
        if (rows.length > 1) {
            return { data: null, error: fail('JSON object requested, but multiple rows were returned', 'PGRST116') };
        }
        return { data: rows[0], error: null };
    }

    _executeSelect() {
        const rows = table(this.name).filter((row) => this._matched(row)).map(cloneRow);
        const ordered = this._sorted(rows);
        const count = ordered.length;
        const page = this._paged(ordered);
        if (this.head) return { data: null, error: null, count };
        if (this.singular) {
            const result = this._singular(page);
            return { ...result, count };
        }
        return { data: page, error: null, count };
    }

    _executeInsert() {
        const rows = table(this.name);
        const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
        const inserted = [];
        for (const raw of incoming) {
            const row = normalizeInsert(this.name, raw);
            if (this.name === 'patients') {
                const clash = uniqueViolation(rows, row, ['national_id']);
                if (clash) return { data: null, error: fail(`duplicate key value violates unique constraint "${this.name}_${clash}_key"`, '23505') };
            }
            if (this.name === 'users') {
                const clash = uniqueViolation(rows, row, ['email']);
                if (clash) return { data: null, error: fail(`duplicate key value violates unique constraint "${this.name}_${clash}_key"`, '23505') };
            }
            rows.push(row);
            inserted.push(cloneRow(row));
        }
        persistState();
        if (!this.returning) return { data: null, error: null };
        if (this.singular) return this._singular(inserted);
        return { data: inserted, error: null };
    }

    _executeUpdate() {
        const rows = table(this.name);
        const updated = [];
        for (let index = 0; index < rows.length; index += 1) {
            if (!this._matched(rows[index])) continue;
            const merged = { ...rows[index], ...(this.patch ?? {}) };
            const next = normalizeUpdate(this.name, merged, rows[index]);
            if (this.name === 'patients') {
                const clash = uniqueViolation(rows.filter((_, at) => at !== index), next, ['national_id']);
                if (clash) return { data: null, error: fail(`duplicate key value violates unique constraint "${this.name}_${clash}_key"`, '23505') };
            }
            rows[index] = next;
            updated.push(cloneRow(next));
        }
        persistState();
        if (!this.returning) return { data: null, error: null };
        if (this.singular) return this._singular(updated);
        return { data: updated, error: null };
    }

    _executeDelete() {
        const rows = table(this.name);
        const kept = [];
        const deleted = [];
        for (const row of rows) {
            if (this._matched(row)) deleted.push(cloneRow(row));
            else kept.push(row);
        }
        getState()[this.name] = kept;
        persistState();
        if (!this.returning) return { data: null, error: null };
        return { data: deleted, error: null };
    }

    _executeUpsert() {
        const rows = table(this.name);
        const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
        const keys = String(this.upsertOptions.onConflict || 'id').split(',').map((key) => key.trim()).filter(Boolean);
        const written = [];
        for (const raw of incoming) {
            const candidate = normalizeInsert(this.name, raw);
            const at = rows.findIndex((row) => keys.every((key) => looseEqual(row[key], candidate[key])));
            const ignoreDuplicates = this.upsertOptions.ignoreDuplicates === true;
            if (at >= 0) {
                if (ignoreDuplicates) continue;
                const merged = { ...rows[at], ...candidate, id: rows[at].id };
                rows[at] = normalizeUpdate(this.name, merged, rows[at]);
                written.push(cloneRow(rows[at]));
            } else {
                rows.push(candidate);
                written.push(cloneRow(candidate));
            }
        }
        persistState();
        if (!this.returning) return { data: null, error: null };
        if (this.singular) return this._singular(written);
        return { data: written, error: null };
    }

    execute() {
        try {
            switch (this.op) {
                case 'insert': return this._executeInsert();
                case 'update': return this._executeUpdate();
                case 'delete': return this._executeDelete();
                case 'upsert': return this._executeUpsert();
                default: return this._executeSelect();
            }
        } catch (error) {
            return { data: null, error: fail(error?.message || 'Demo query failed') };
        }
    }

    then(resolve, reject) {
        return Promise.resolve().then(() => this.execute()).then(resolve, reject);
    }

    catch(reject) {
        return this.then(undefined, reject);
    }
}