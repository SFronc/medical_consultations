import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export interface AccessTokenPayload {
    sub: string;
    roles: Role[];
    sid: string;
    doctorId?: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
    return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: env.jwtAccessTtlSeconds });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
    return jwt.verify(token, env.jwtAccessSecret) as AccessTokenPayload;
}