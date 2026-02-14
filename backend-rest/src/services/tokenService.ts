import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env';
import { RefreshTokenModel } from '../models/RefreshToken';
import { v4 as uuidv4 } from 'uuid';
import mongoose from 'mongoose';

export interface AccessTokenPayload {
    uid: string;
    role: 'patient' | 'doctor' | 'admin';
    doctorId?: string;
}

export interface RefreshTokenPayload {
    uid: string;
    tokenId: string;
    sessionId: string;
}

export function signAccessToken(payload: AccessTokenPayload) {
    return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: env.jwtAccessTtlSeconds });
}

export function signRefreshToken(payload: RefreshTokenPayload) {
    const expiresIn = `${env.jwtRefreshTtlDays}d`;
    return jwt.sign(payload, env.jwtRefreshSecret, { expiresIn });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
    return jwt.verify(token, env.jwtAccessSecret) as any;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
    return jwt.verify(token, env.jwtRefreshSecret) as any;
}

export function hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

export async function issueTokensForUser(params: { userId: string; role: AccessTokenPayload['role']; doctorId?: string; invalidateOtherSessions?: boolean }) {
    const sessionId = uuidv4();

    if (params.invalidateOtherSessions) {
        await RefreshTokenModel.updateMany({ userId: new mongoose.Types.ObjectId(params.userId), valid: true }, { $set: { valid: false } });
    }

    const accessToken = signAccessToken({ uid: params.userId, role: params.role, doctorId: params.doctorId });
    const tokenId = uuidv4();
    const refreshToken = signRefreshToken({ uid: params.userId, tokenId, sessionId });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + env.jwtRefreshTtlDays);

    await RefreshTokenModel.create({
        userId: new mongoose.Types.ObjectId(params.userId),
        tokenId,
        tokenHash: hashToken(refreshToken),
        sessionId,
        valid: true,
        expiresAt
    });

    return { accessToken, refreshToken };
}

export async function rotateRefreshToken(refreshToken: string) {
    const payload = verifyRefreshToken(refreshToken);
    const rec = await RefreshTokenModel.findOne({ userId: payload.uid, tokenId: payload.tokenId, valid: true }).exec();
    if (!rec) throw new Error('Refresh token revoked');
    if (rec.expiresAt.getTime() < Date.now()) throw new Error('Refresh token expired');
    if (rec.tokenHash !== hashToken(refreshToken)) throw new Error('Refresh token mismatch');

    rec.valid = false;
    await rec.save();

    const r = await inferRole(payload.uid);
    const accessToken = signAccessToken({ uid: payload.uid, role: r.role, doctorId: r.doctorId });
    const newTokenId = uuidv4();
    const newRefreshToken = signRefreshToken({ uid: payload.uid, tokenId: newTokenId, sessionId: payload.sessionId });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + env.jwtRefreshTtlDays);

    await RefreshTokenModel.create({
        userId: new mongoose.Types.ObjectId(payload.uid),
        tokenId: newTokenId,
        tokenHash: hashToken(newRefreshToken),
        sessionId: payload.sessionId,
        valid: true,
        expiresAt
    });

    return { accessToken, refreshToken: newRefreshToken };
}

async function inferRole(userId: string): Promise<{ role: AccessTokenPayload['role']; doctorId?: string }> {
    const { UserModel } = await import('../models/User');
    const u = await UserModel.findById(userId).exec();
    if (!u) throw new Error('User not found');
    return { role: u.role as any, doctorId: u.doctorId ? String(u.doctorId) : undefined };
}