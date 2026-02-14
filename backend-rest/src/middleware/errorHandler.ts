import type { Request, Response, NextFunction } from 'express';

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
    const msg = err?.message ?? 'Server error';
    const status = err?.statusCode ?? 400;
    res.status(status).json({ message: msg });
}