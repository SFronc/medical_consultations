import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, Role, AccessTokenPayload } from '../utils/jwt';
import { unauthorized, forbidden } from '../utils/http';
import { User } from '../models/User';

export interface AuthenticatedRequest extends Request {
    auth?: AccessTokenPayload;
    userDoc?: any;
}

export async function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
    try {
        const header = req.headers.authorization;
        if (!header || !header.startsWith('Bearer ')) throw unauthorized();
        const token = header.slice('Bearer '.length);
        const payload = verifyAccessToken(token);
        const user = await User.findById(payload.sub);
        if (!user) throw unauthorized('User not found');
        if (user.currentSessionId !== payload.sid) throw unauthorized('Session revoked');
        req.auth = payload;
        req.userDoc = user;
        next();
    } catch (err) {
        next(err);
    }
}

export function requireRole(...roles: Role[]) {
    return (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
        if (!req.auth) return next(unauthorized());
        const has = roles.some(r => req.auth!.roles.includes(r));
        if (!has) return next(forbidden());
        return next();
    };
}