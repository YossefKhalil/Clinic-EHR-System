// Demo build: there is no Supabase project and no login.
//
// Every caller keeps importing the same functions. `supabase()` returns the
// local client and `getCurrentUser()` returns the seeded administrator, so the
// rest of the app — services, wizard, settings — runs unchanged.

import { demoClient, demoCurrentUser } from '../demo/client.js';

/**
 * In the real app this restores a session. The demo is always signed in, so
 * there is nothing to restore.
 */
export async function initSupabase() {}

export function supabase() {
    return demoClient();
}

export function getCurrentUser() {
    return demoCurrentUser();
}

export async function signIn(_email, _password) {
    return { user: demoCurrentUser() };
}

export async function signInWithIdentifier(_identifier, _password) {
    return { user: demoCurrentUser() };
}

/**
 * The demo has no login screen, so there is nothing to sign out of. The user
 * menu offers "Reset demo data" instead.
 */
export async function signOut() {}