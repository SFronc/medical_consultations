import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './AuthContext';
import type { AuthPersistence, AuthUser } from '../shared/types';
import { getAuthPersistence, setAuthPersistence, getDataSource } from '../shared/settings';
import { loadAuth, saveAuth, clearAuth } from './tokenStore';
import { createBackend } from '../services/backend';
import { emitAppEvent } from '../services/appEvents';
import { useRef } from 'react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || 'http://localhost:4000') as string;

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [persistence, setPers] = useState<AuthPersistence>(getAuthPersistence());
    const initial = useMemo(() => loadAuth(persistence), [persistence]);
    const [token, setToken] = useState<string | null>(initial.token);
    const [user, setUser] = useState<AuthUser | null>(initial.user);

    const setAuth = useCallback(
        (t: string | null, u: AuthUser | null) => {
            setToken(t);
            setUser(u);
            saveAuth(persistence, t, u);
        },
        [persistence]
    );

    const logoutLocal = useCallback(() => {
        setToken(null);
        setUser(null);
        clearAuth(persistence);
    }, [persistence]);

    const backend = useMemo(
        () =>
            createBackend({
                baseUrl: API_BASE,
                getToken: () => token,
                setAuth,
                onLogout: logoutLocal,
            }),
        [token, setAuth, logoutLocal]
    );

    const setPersistence = useCallback(
        async (p: AuthPersistence) => {
            setAuthPersistence(p);
            setPers(p);
            saveAuth(p, token, user);
        },
        [token, user]
    );

    const login = useCallback(
        async (email: string, password: string) => {
            const r = await backend.auth.login(email, password);
            setAuth(r.accessToken, r.user);
        },
        [backend, setAuth]
    );

    const registerPatient = useCallback(
        async (email: string, password: string, nickname: string) => {
            await backend.auth.registerPatient(email, password, nickname);
        },
        [backend]
    );

    const logout = useCallback(async () => {
        try {
            await backend.auth.logout();
        } finally {
            logoutLocal();
        }
    }, [backend, logoutLocal]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                if (!backend.config) return;
                const cfg = await backend.config.get();
                if (cancelled) return;
                if (cfg.authPersistence && cfg.authPersistence !== persistence) {
                    setAuthPersistence(cfg.authPersistence);
                    setPers(cfg.authPersistence);
                }
            } catch {
            }
        })();
        return () => { cancelled = true; };
    }, [backend, persistence]);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            if (!token) return;
            try {
                const me = await backend.auth.me();
                if (cancelled) return;
                setAuth(token, me);
            } catch {
                if (!cancelled) logoutLocal();
            }
        })();
        return () => { cancelled = true; };
    }, [backend, token, setAuth, logoutLocal]);

    useEffect(() => {
        if (!token) return;
        const ds = getDataSource();
        if (ds === 'firebase') return;

        const url = `${API_BASE.replace(/\/+$/, '')}/events/stream?token=${encodeURIComponent(token)}`;
        const es = new EventSource(url);

        const onSchedule = (e: MessageEvent) => {
            try { emitAppEvent(JSON.parse(e.data)); } catch { }
        };

        es.addEventListener('schedule_changed', onSchedule);
        es.addEventListener('appointment_cancelled', onSchedule);

        es.onerror = () => { };

        return () => {
            es.close();
        };
    }, [token]);

    const value = useMemo(
        () => ({ backend, persistence, token, user, setPersistence, setAuth, login, registerPatient, logout }),
        [backend, persistence, token, user, setPersistence, setAuth, login, registerPatient, logout]
    );

    const refreshInFlight = useRef<Promise<void> | null>(null);

    const refreshSession = useCallback(async () => {
        const ds = getDataSource();
        if (ds !== 'rest') return;
        if (refreshInFlight.current) return refreshInFlight.current;

        refreshInFlight.current = (async () => {
            const res = await fetch(`${API_BASE.replace(/\/+$/, '')}/auth/refresh`, {
                method: 'POST',
                credentials: 'include',
            });
            if (!res.ok) throw new Error(`Refresh failed (${res.status})`);
            const data = await res.json();
            setAuth(data.accessToken, data.user);
        })()
            .catch(() => logoutLocal())
            .finally(() => (refreshInFlight.current = null));

        return refreshInFlight.current;
    }, [logoutLocal, setAuth]);

    function getJwtExpMs(t: string): number | null {
        try {
            const [, payloadB64] = t.split('.');
            if (!payloadB64) return null;
            let b64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/');
            b64 += '='.repeat((4 - (b64.length % 4)) % 4);
            const payload = JSON.parse(atob(b64));
            const exp = Number(payload.exp);
            return Number.isFinite(exp) ? exp * 1000 : null;
        } catch {
            return null;
        }
    }

    useEffect(() => {
        if (getDataSource() !== 'rest') return;
        if (!token) return;
        const expMs = getJwtExpMs(token);
        if (!expMs) return;

        const refreshAt = expMs - 60_000;
        const delay = Math.max(0, refreshAt - Date.now());

        const id = window.setTimeout(() => refreshSession(), delay);
        return () => window.clearTimeout(id);
    }, [token, refreshSession]);

    useEffect(() => {
        if (getDataSource() !== 'rest') return;
        if (!token) return;

        const maybeRefresh = () => {
            const expMs = token ? getJwtExpMs(token) : null;
            if (!expMs) return;
            if (expMs - Date.now() <= 120_000) refreshSession();
        };

        const onFocus = () => maybeRefresh();
        const onVis = () => { if (document.visibilityState === 'visible') maybeRefresh(); };

        window.addEventListener('focus', onFocus);
        document.addEventListener('visibilitychange', onVis);
        return () => {
            window.removeEventListener('focus', onFocus);
            document.removeEventListener('visibilitychange', onVis);
        };
    }, [token, refreshSession]);


    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}