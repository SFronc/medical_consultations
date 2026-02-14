import type { AuthPersistence, DataSource } from './types';

const KEY_DS = 'konsultacje:dataSource';
const KEY_PERSISTENCE = 'konsultacje:authPersistence';

function validDataSource(v: any): v is DataSource {
    return v === 'firebase' || v === 'local' || v === 'rest';
}

function validPersistence(v: any): v is AuthPersistence {
    return v === 'memory' || v === 'local' || v === 'session';
}

function envDefaultDataSource(): DataSource {
    const v = (import.meta.env.VITE_DATA_SOURCE ?? import.meta.env.VITE_DS) as any;
    return validDataSource(v) ? v : 'rest';
}

function envDefaultPersistence(): AuthPersistence {
    const v = import.meta.env.VITE_AUTH_PERSISTENCE as any;
    return validPersistence(v) ? v : 'session';
}

export function getDataSource(): DataSource {
    const stored = localStorage.getItem(KEY_DS) as any;
    return validDataSource(stored) ? stored : envDefaultDataSource();
}

export function setDataSource(v: DataSource) {
    localStorage.setItem(KEY_DS, v);
}

export function getAuthPersistence(): AuthPersistence {
    const stored = localStorage.getItem(KEY_PERSISTENCE) as any;
    return validPersistence(stored) ? stored : envDefaultPersistence();
}

export function setAuthPersistence(v: AuthPersistence) {
    localStorage.setItem(KEY_PERSISTENCE, v);
}