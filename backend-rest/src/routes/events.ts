import { Router } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { unauthorized, forbidden } from '../utils/http';
import { addClient, removeClient } from '../services/sse';

export const eventsRouter = Router();

eventsRouter.get('/stream', (req, res, next) => {
    try {
        const token = typeof req.query.token === 'string' ? req.query.token : undefined;
        if (!token) throw unauthorized('Missing token');
        const payload = verifyAccessToken(token);
        if (!payload.roles.includes('PATIENT') && !payload.roles.includes('DOCTOR')) throw forbidden();

        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
        });
        res.write(`event: hello\n`);
        res.write(`data: {"ok":true}\n\n`);

        addClient(payload.sub, res);

        const heartbeat = setInterval(() => {
            res.write(`: ping ${Date.now()}\n\n`);
        }, 20_000);

        req.on('close', () => {
            clearInterval(heartbeat);
            removeClient(payload.sub, res);
        });
    } catch (e) {
        next(e);
    }
});