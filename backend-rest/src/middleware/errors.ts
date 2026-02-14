import { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/http';
import { inspect } from 'node:util';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
    const e = err as any;

    console.error('\n--- ERROR HANDLER ---');
    console.error(`${req.method} ${req.originalUrl}`);
    console.error('err.name:', e?.name);
    console.error('err.message:', e?.message);
    if (e?.stack) console.error('stack:\n', e.stack);
    console.error('err (inspect):\n', inspect(e, { depth: 8, colors: true }));
    console.error('--- END ERROR ---\n');

    const jwtName = e?.name as string | undefined;
    if (jwtName === 'TokenExpiredError') {
        return res.status(401).json({ error: { code: 'TOKEN_EXPIRED', message: 'Access token expired' } });
    }
    if (jwtName === 'JsonWebTokenError' || jwtName === 'NotBeforeError') {
        return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
    }

    if (e && typeof e === 'object' && 'status' in e && 'code' in e) {
        const he = e as HttpError;
        return res.status(he.status).json({ error: { code: he.code, message: he.message, details: he.details } });
    }

    if (e?.name === 'ValidationError') {
        const details = Object.fromEntries(
            Object.entries(e.errors ?? {}).map(([k, v]: any) => [k, v?.message ?? 'invalid'])
        );
        return res.status(400).json({
            error: { code: 'VALIDATION_FAILED', message: 'Validation failed', details },
        });
    }

    console.error('Unhandled error:', err);
    return res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
}