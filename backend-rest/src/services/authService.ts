import { Response } from 'express';
import { v4 as uuid } from 'uuid';
import { env } from '../config/env';
import { User, IUser } from '../models/User';
import { RefreshToken } from '../models/RefreshToken';
import { signAccessToken } from '../utils/jwt';
import { hashPassword, verifyPassword } from '../utils/password';
import { forbidden, unauthorized, badRequest } from '../utils/http';
import bcrypt from 'bcryptjs';
import { Doctor } from '../models/Doctor';

export async function registerPatient(params: { email: string; password: string; nickname: string }) {
    const email = params.email.toLowerCase().trim();
    const existing = await User.findOne({ email });
    if (existing) throw badRequest('Email already registered');
    const passwordHash = await hashPassword(params.password);
    const currentSessionId = uuid();
    const user = await User.create({ email, passwordHash, nickname: params.nickname, roles: ['PATIENT'], isBanned: false, currentSessionId });
    return user;
}

export async function login(params: { email: string; password: string }, res: Response) {
    const email = params.email.toLowerCase().trim();
    const user = await User.findOne({ email });
    if (!user) throw unauthorized('Invalid credentials');
    const ok = await verifyPassword(params.password, user.passwordHash);
    if (!ok) throw unauthorized('Invalid credentials');

    const newSessionId = uuid();
    user.currentSessionId = newSessionId;
    await user.save();
    await RefreshToken.updateMany({ userId: user._id }, { $set: { revokedAt: new Date() } });

    const doctorProfile = user.roles.includes('DOCTOR') ? await Doctor.findOne({ userId: user._id }) : null;

    return issueTokens(user, newSessionId, doctorProfile?._id?.toString(), res);
}

export async function issueTokens(user: IUser, sessionId: string, doctorId: string | undefined, res: Response) {
    const accessToken = signAccessToken({ sub: user._id.toString(), roles: user.roles as any, sid: sessionId, doctorId });

    const refreshPlain = uuid() + uuid();
    const tokenHash = await bcrypt.hash(refreshPlain, 10);
    const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60_000);
    const rt = await RefreshToken.create({ userId: user._id, sessionId, tokenHash, expiresAt });

    setRefreshCookie(res, refreshPlain);

    return {
        accessToken,
        user: {
            id: user._id.toString(),
            email: user.email,
            nickname: user.nickname,
            roles: user.roles,
            isBanned: user.isBanned,
            doctorId,
        },
        refreshTokenId: rt._id.toString(),
    };
}

export function clearRefreshCookie(res: Response) {
    res.clearCookie(env.cookieName, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.cookieSecure,
        path: '/auth/refresh',
    });
}

function setRefreshCookie(res: Response, token: string) {
    const base = {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.cookieSecure,
        path: '/auth/refresh',
    } as const;

    if (env.refreshCookieSessionOnly) {
        res.cookie(env.cookieName, token, base);
        return;
    }

    res.cookie(env.cookieName, token, {
        ...base,
        maxAge: env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000,
    });
}

export async function refresh(req: { refreshTokenPlain?: string }, res: Response) {
    const refreshPlain = req.refreshTokenPlain;
    if (!refreshPlain) throw unauthorized('Missing refresh token');

    const candidates = await RefreshToken.find({ revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } }).limit(200);
    let matched: typeof candidates[0] | null = null;
    for (const c of candidates) {
        const ok = await bcrypt.compare(refreshPlain, c.tokenHash);
        if (ok) {
            matched = c;
            break;
        }
    }
    if (!matched) throw unauthorized('Invalid refresh token');

    const user = await User.findById(matched.userId);
    if (!user) throw unauthorized('User not found');
    if (user.currentSessionId !== matched.sessionId) throw unauthorized('Session revoked');

    const doctorProfile = user.roles.includes('DOCTOR') ? await Doctor.findOne({ userId: user._id }) : null;

    matched.revokedAt = new Date();
    await matched.save();

    const newSessionId = matched.sessionId;
    const newTokenPlain = uuid() + uuid();
    const newTokenHash = await bcrypt.hash(newTokenPlain, 10);
    const expiresAt = new Date(Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60_000);
    const newRt = await RefreshToken.create({ userId: user._id, sessionId: newSessionId, tokenHash: newTokenHash, expiresAt });
    matched.replacedByTokenId = newRt._id;
    await matched.save();

    setRefreshCookie(res, newTokenPlain);

    const accessToken = signAccessToken({ sub: user._id.toString(), roles: user.roles as any, sid: newSessionId, doctorId: doctorProfile?._id?.toString() });

    return {
        accessToken,
        user: {
            id: user._id.toString(),
            email: user.email,
            nickname: user.nickname,
            roles: user.roles,
            isBanned: user.isBanned,
            doctorId: doctorProfile?._id?.toString(),
        }
    };
}

export async function logout(refreshPlain: string | undefined, res: Response) {
    if (refreshPlain) {
        const candidates = await RefreshToken.find({ revokedAt: { $exists: false } }).limit(200);
        for (const c of candidates) {
            const ok = await bcrypt.compare(refreshPlain, c.tokenHash);
            if (ok) {
                c.revokedAt = new Date();
                await c.save();
                break;
            }
        }
    }
    clearRefreshCookie(res);
    return { ok: true };
}

export async function ensureNotAdmin(user: IUser) {
    if (user.roles.includes('ADMIN')) throw forbidden('Admin cannot perform this action');
}