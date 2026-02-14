import type { Response } from 'express';

type Client = { res: Response };

const clients = new Map<string, Set<Client>>();

export function addClient(userId: string, res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const set = clients.get(userId) ?? new Set<Client>();
    set.add({ res });
    clients.set(userId, set);

    res.write(`data: ${JSON.stringify({ type: 'system', message: 'connected', ts: new Date().toISOString() })}

`);

    res.on('close', () => {
        const s = clients.get(userId);
        if (!s) return;
        for (const c of s) if (c.res === res) s.delete(c);
        if (s.size === 0) clients.delete(userId);
    });
}

export function sendToUser(userId: string, msg: any) {
    const set = clients.get(userId);
    if (!set) return;
    for (const c of set) {
        c.res.write(`data: ${JSON.stringify({ ...msg, ts: new Date().toISOString() })}

`);
    }
}

export function broadcast(msg: any) {
    for (const userId of clients.keys()) sendToUser(userId, msg);
}