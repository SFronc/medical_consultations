import { Response, NextFunction } from 'express';
import type { AuthedRequest } from './auth';

export function requireRole(roles: Array<'patient' | 'doctor' | 'admin'>) {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
        if (!req.auth) return res.status(401).json({ message: 'Unauthorized' });
        if (!roles.includes(req.auth.role)) return res.status(403).json({ message: 'Forbidden' });
        return next();
    };
}