import type { AuthUser } from '../shared/types';

export class ApiError extends Error {
    status: number;
    code?: string;
    details?: any;
    constructor(message: string, status: number, code?: string, details?: any) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

type GetToken = () => string | null;
type SetAuth = (token: string | null, user: AuthUser | null) => void;

export function createApiClient(opts: { baseUrl: string; getToken: GetToken; setAuth: SetAuth; onLogout: () => void }) {
    const baseUrl = opts.baseUrl.replace(/\/+$/, '');

    async function request<T>(method: string, path: string, body?: any, init?: RequestInit, retry = true): Promise<T> {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const token = opts.getToken();
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(`${baseUrl}${path}`, {
            method,
            headers: { ...headers, ...(init?.headers as any) },
            body: body !== undefined ? JSON.stringify(body) : undefined,
            credentials: 'include',
            ...init,
        });

        if (res.status === 401 && retry) {
            const refreshed = await tryRefresh();
            if (refreshed) return request<T>(method, path, body, init, false);
            opts.onLogout();
        }

        if (!res.ok) {
            const payload = await safeJson(res);
            const err = payload?.error;
            throw new ApiError(err?.message ?? `HTTP ${res.status}`, res.status, err?.code, err?.details);
        }

        if (res.status === 204) return undefined as any;
        return (await res.json()) as T;
    }

    async function tryRefresh(): Promise<boolean> {
        try {
            const res = await fetch(`${baseUrl}/auth/refresh`, { method: 'POST', credentials: 'include' });
            if (!res.ok) return false;
            const data = await res.json();
            opts.setAuth(data.accessToken, data.user);
            return true;
        } catch {
            return false;
        }
    }

    async function uploadFile(file: File): Promise<{ url: string; name: string }> {
        const token = opts.getToken();
        const fd = new FormData();
        fd.append('file', file);

        const res = await fetch(`${baseUrl}/files/upload`, {
            method: 'POST',
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            body: fd,
            credentials: 'include',
        });

        if (res.status === 401) {
            const refreshed = await tryRefresh();
            if (refreshed) return uploadFile(file);
            opts.onLogout();
        }

        if (!res.ok) throw new ApiError(`Upload failed (${res.status})`, res.status);

        const data = (await res.json()) as any;
        const rawUrl = String(data.url ?? '');
        const url = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `${baseUrl}${rawUrl}`;
        const name = String(data.name ?? data.originalName ?? file.name);

        return { url, name };
    }

    return {
        request,
        uploadFile,
    };
}

async function safeJson(res: Response): Promise<any | null> {
    try {
        return await res.json();
    } catch {
        return null;
    }
}