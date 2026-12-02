// The object `supabase()` returns in the demo build.
//
// It mirrors the parts of the supabase-js client the app touches: the query
// builder, the RPC caller, the function invoker, a no-op storage bucket and a
// permanent session. Every method is local.

import { DEMO_USER } from './seed.js';
import { invokeFunction } from './functions.js';
import { LocalQuery } from './query.js';
import { runRpc } from './rpc.js';

const session = Object.freeze({
    access_token: 'demo-access-token',
    refresh_token: 'demo-refresh-token',
    user: DEMO_USER,
});

const client = {
    from(name) {
        return new LocalQuery(name);
    },

    async rpc(name, params = {}) {
        try {
            return { data: runRpc(name, params), error: null };
        } catch (error) {
            return {
                data: null,
                error: { message: error?.message || 'Demo RPC failed', code: 'DEMO_RPC' },
            };
        }
    },

    functions: {
        invoke(name, options = {}) {
            return invokeFunction(name, options.body ?? {});
        },
    },

    storage: {
        from() {
            return {
                async uploadToSignedUrl(path) {
                    return { data: { path }, error: null };
                },
                async upload(path) {
                    return { data: { path }, error: null };
                },
                getPublicUrl(path) {
                    return { data: { publicUrl: path } };
                },
            };
        },
    },

    auth: {
        async getSession() {
            return { data: { session }, error: null };
        },
        async getUser() {
            return { data: { user: DEMO_USER }, error: null };
        },
        async signInWithPassword() {
            return { data: { user: DEMO_USER, session }, error: null };
        },
        async signOut() {
            return { error: null };
        },
        async setSession() {
            return { data: { session, user: DEMO_USER }, error: null };
        },
        onAuthStateChange() {
            return { data: { subscription: { unsubscribe() {} } } };
        },
    },
};

export function demoClient() {
    return client;
}

export function demoCurrentUser() {
    return DEMO_USER;
}