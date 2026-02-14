import { Response } from 'express';

export type SseEvent =
    | { type: 'schedule_changed'; doctorId: string; changedAt: string; reason?: string }
    | { type: 'appointment_cancelled'; appointmentId: string; doctorId: string; changedAt: string; reason?: string };

const clients = new Map<string, Set<Response>>();

export function addClient(userId: string, res: Response) {
    if (!clients.has(userId)) clients.set(userId, new Set());
    clients.get(userId)!.add(res);
}

export function removeClient(userId: string, res: Response) {
    clients.get(userId)?.delete(res);
    if (clients.get(userId)?.size === 0) clients.delete(userId);
}

export function broadcastToAllPatients(userIds: string[], evt: SseEvent) {
    const data = JSON.stringify(evt);
    for (const uid of userIds) {
        const set = clients.get(uid);
        if (!set) continue;
        for (const res of set) {
            res.write(`event: ${evt.type}\n`);
            res.write(`data: ${data}\n\n`);
        }
    }
}

export function broadcastToAll(evt: SseEvent) {
    const data = JSON.stringify(evt);
    for (const set of clients.values()) {
        for (const res of set) {
            res.write(`event: ${evt.type}\n`);
            res.write(`data: ${data}\n\n`);
        }
    }
}