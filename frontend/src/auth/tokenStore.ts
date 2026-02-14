import type { AuthPersistence, AuthUser } from '../shared/types';

const KEY_TOKEN = 'konsultacje:accessToken';
const KEY_USER = 'konsultacje:user';

let memoryToken: string | null = null;
let memoryUser: AuthUser | null = null;

export function loadAuth(persistence: AuthPersistence): { token: string | null; user: AuthUser | null } {
    if (persistence === 'local') {
        return { token: localStorage.getItem(KEY_TOKEN), user: safeJson<AuthUser>(localStorage.getItem(KEY_USER)) };
    }
    if (persistence === 'session') {
        return { token: sessionStorage.getItem(KEY_TOKEN), user: safeJson<AuthUser>(sessionStorage.getItem(KEY_USER)) };
    }
    return { token: memoryToken, user: memoryUser };
}

export function saveAuth(persistence: AuthPersistence, token: string | null, user: AuthUser | null) {
    if (persistence === 'local') {
        persist(localStorage, token, user);
    } else if (persistence === 'session') {
        persist(sessionStorage, token, user);
    } else {
        memoryToken = token;
        memoryUser = user;
    }
}

export function clearAuth(persistence: AuthPersistence) {
    saveAuth(persistence, null, null);
    localStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_USER);
    sessionStorage.removeItem(KEY_TOKEN);
    sessionStorage.removeItem(KEY_USER);
}

function persist(store: Storage, token: string | null, user: AuthUser | null) {
    if (token) store.setItem(KEY_TOKEN, token);
    else store.removeItem(KEY_TOKEN);

    if (user) store.setItem(KEY_USER, JSON.stringify(user));
    else store.removeItem(KEY_USER);
}

function safeJson<T>(s: string | null): T | null {
    if (!s) return null;
    try { return JSON.parse(s) as T; } catch { return null; }
}