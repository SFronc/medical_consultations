import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { registerPatient, login, refresh, logout } from '../services/authService';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { env } from '../config/env';

export const authRouter = Router();

const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    nickname: z.string().min(2).max(32),
});

authRouter.post('/register', validateBody(registerSchema), async (req, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof registerSchema>;
        const user = await registerPatient(body);
        return res.status(201).json({ id: user._id.toString() });
    } catch (e) {
        next(e);
    }
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof loginSchema>;
        const result = await login(body, res);
        return res.json(result);
    } catch (e) {
        next(e);
    }
});

authRouter.post('/refresh', async (req, res, next) => {
    try {
        const refreshTokenPlain = (req as any).cookies?.[env.cookieName] as string | undefined;
        const result = await refresh({ refreshTokenPlain }, res);
        return res.json(result);
    } catch (e) {
        next(e);
    }
});

authRouter.post('/logout', async (req, res, next) => {
    try {
        const refreshTokenPlain = (req as any).cookies?.[env.cookieName] as string | undefined;
        const result = await logout(refreshTokenPlain, res);
        return res.json(result);
    } catch (e) {
        next(e);
    }
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const u = req.userDoc!;
    return res.json({
        id: u._id.toString(),
        email: u.email,
        nickname: u.nickname,
        roles: u.roles,
        isBanned: u.isBanned,
        doctorId: req.auth?.doctorId,
    });
});