import { supabase } from './supabase.js';

// Columns the user list and the edit form render. Kept in one place so the
// Edge Function and the client can never drift.
const USER_COLUMNS = 'id, name, email, is_super_admin, read_sections, write_sections, created_at';

export async function getUsers() {
    const { data, error } = await supabase()
        .from('users')
        .select(USER_COLUMNS)
        .order('created_at', { ascending: true });

    if (error) throw error;
    return data;
}

// User writes go through the `manage-user` function so the service-role key
// stays server-side and the Super Admin rule is enforced where the browser
// cannot bypass it. `functions.invoke` works both against Supabase and the
// demo's local implementation.
async function callManageUser(action, payload) {
    const { data, error } = await supabase().functions.invoke('manage-user', {
        body: { action, ...payload },
    });

    if (error) {
        throw new Error(error.message || 'Could not reach the user service.');
    }
    return data;
}

export async function createUser({ email, password, name, is_super_admin, read_sections, write_sections }) {
    const data = await callManageUser('create', {
        email,
        password,
        name,
        is_super_admin: !!is_super_admin,
        read_sections: read_sections || [],
        write_sections: write_sections || [],
    });
    return data.user;
}

export async function updateUser(id, { email, name, is_super_admin, read_sections, write_sections, password = '' }) {
    const data = await callManageUser('update', {
        id,
        email,
        name,
        is_super_admin: !!is_super_admin,
        read_sections: read_sections || [],
        write_sections: write_sections || [],
        password: password || '',
    });
    return data.user;
}

export async function deleteUser(id) {
    return callManageUser('delete', { id });
}
