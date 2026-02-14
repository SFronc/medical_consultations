import type { Backend } from './backend';
import { getDataSource } from '../../shared/settings';
import { createLocalBackend } from './local/createLocalBackend';
import { createFirebaseBackend } from './firebase/createFirebaseBackend';
import { createRestBackend } from './rest/createRestBackend';
import type { AuthUser } from '../../shared/types';

export function createBackend(opts: {
    baseUrl: string;
    getToken: () => string | null;
    setAuth: (token: string | null, user: AuthUser | null) => void;
    onLogout: () => void;
}): Backend {
    const ds = getDataSource();
    if (ds === 'firebase') return createFirebaseBackend();
    if (ds === 'local') return createLocalBackend();
    return createRestBackend(opts);
}