// The local replacements for the Edge Functions the app invokes.
//
// `import-job` is the only one the demo really exercises. `manage-user` runs
// against the seeded user table so Settings → Users still works. The rest are
// present so a stale call fails quietly instead of throwing.

import { invokeImportJob } from './import-service.js';
import { DEMO_USER } from './seed.js';
import { newId, persistState, table } from './store.js';

function jobFailure(error) {
    const code = error?.code || 'INTERNAL';
    const status = Number(error?.status) || 500;
    const messageKey = error?.messageKey || `importAgent.error.${code}`;
    const body = JSON.stringify({ ok: false, code, message_key: messageKey });
    return {
        message: messageKey,
        code,
        context: {
            status,
            text: async () => body,
        },
    };
}

function manageUser(body) {
    const users = table('users');
    const action = body.action;

    if (action === 'create') {
        const email = String(body.email ?? '').trim().toLowerCase();
        const name = String(body.name ?? '').trim();
        if (!name) return { error: 'A name is required.' };
        if (!email) return { error: 'A valid email address is required.' };
        if (users.some((user) => String(user.email ?? '').toLowerCase() === email)) {
            return { error: 'A user with this email address already exists.' };
        }
        const password = String(body.password ?? '');
        if (password.length < 12) return { error: 'The password must be at least 12 characters.' };
        const user = {
            id: newId(),
            name,
            email,
            is_super_admin: Boolean(body.is_super_admin),
            read_sections: Array.isArray(body.read_sections) ? body.read_sections : [],
            write_sections: Array.isArray(body.write_sections) ? body.write_sections : [],
            created_at: new Date().toISOString(),
        };
        users.push(user);
        persistState();
        return { user };
    }

    if (action === 'update') {
        const user = users.find((entry) => entry.id === body.id);
        if (!user) return { error: 'The user no longer exists.' };
        const email = String(body.email ?? user.email ?? '').trim().toLowerCase();
        if (users.some((entry) => entry.id !== user.id && String(entry.email ?? '').toLowerCase() === email)) {
            return { error: 'A user with this email address already exists.' };
        }
        user.name = String(body.name ?? user.name ?? '').trim();
        user.email = email;
        user.is_super_admin = Boolean(body.is_super_admin);
        user.read_sections = Array.isArray(body.read_sections) ? body.read_sections : [];
        user.write_sections = Array.isArray(body.write_sections) ? body.write_sections : [];
        persistState();
        return { user };
    }

    if (action === 'delete') {
        const index = users.findIndex((entry) => entry.id === body.id);
        if (index < 0) return { error: 'The user no longer exists.' };
        if (users[index].id === DEMO_USER.id) return { error: 'The demo administrator cannot be deleted.' };
        users.splice(index, 1);
        persistState();
        return { ok: true };
    }

    return { error: `Unknown user action "${action}".` };
}

export async function invokeFunction(name, body = {}) {
    switch (name) {
        case 'import-job':
            try {
                return { data: await invokeImportJob(body), error: null };
            } catch (error) {
                return { data: null, error: jobFailure(error) };
            }
        case 'manage-user': {
            const result = manageUser(body);
            if (result.error) return { data: null, error: { message: result.error } };
            return { data: result, error: null };
        }
        case 'login':
            return { data: { user: DEMO_USER }, error: null };
        case 'cloudinary-sign':
            return { data: {}, error: null };
        case 'import-cleanup':
            return { data: { ok: true }, error: null };
        default:
            return { data: null, error: { message: `The demo has no function named "${name}".` } };
    }
}