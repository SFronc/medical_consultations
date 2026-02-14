import { Router } from 'express';
import { z } from 'zod';
import { UserModel } from '../models/User';
import { hashPassword, verifyPassword } from '../services/passwordService';
import { issueTokensForUser, rotateRefreshToken } from '../services/tokenService';
import { authRequired, type AuthedRequest } from '../middleware/auth';
import { pickUserDto } from '../utils/dto';
import { RefreshTokenModel } from '../models/RefreshToken';

const router = Router();

const registerSchema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    displayName: z.string().min(2)
});

router.post('/register', async (req, res, next) => {
    try {
        const body = registerSchema.parse(req.body);
        const existing = await UserModel.findOne({ email: body.email }).exec();
        if (existing) return res.status(409).json({ message: 'Email already registered' });

        const passwordHash = await hashPassword(body.password);
        const user = await UserModel.create({
            email: body.email,
            passwordHash,
            displayName: body.displayName,
            role: 'patient',
            banned: false
        });

        const tokens = await issueTokensForUser({ userId: String(user._id), role: 'patient', invalidateOtherSessions: true });
        res.json({ user: pickUserDto(user), ...tokens });
    } catch (e) {
        next(e);
    }
});

const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1)
});

router.post('/login', async (req, res, next) => {
    try {
        const body = loginSchema.parse(req.body);
        const user = await UserModel.findOne({ email: body.email }).exec();
        if (!user) return res.status(401).json({ message: 'Invalid credentials' });
        if (user.banned) return res.status(403).json({ message: 'User banned' });

        const ok = await verifyPassword(body.password, user.passwordHash);
        if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

        const tokens = await issueTokensForUser({
            userId: String(user._id),
            role: user.role as any,
            doctorId: user.doctorId ? String(user.doctorId) : undefined,
            invalidateOtherSessions: true
        });

        res.json({ user: pickUserDto(user), ...tokens });
    } catch (e) {
        next(e);
    }
});

router.get('/me', authRequired, async (req: AuthedRequest, res, next) => {
    try {
        const u = await UserModel.findById(req.auth!.uid).exec();
        if (!u) return res.status(404).json({ message: 'Not found' });
        res.json(pickUserDto(u));
    } catch (e) {
        next(e);
    }
});

router.post('/refresh', async (req, res, next) => {
    try {
        const schema = z.object({ refreshToken: z.string().min(10) });
        const body = schema.parse(req.body);
        const rotated = await rotateRefreshToken(body.refreshToken);
        res.json(rotated);
    } catch (e) {
        next(e);
    }
});

router.post('/logout', authRequired, async (req: AuthedRequest, res, next) => {
    try {
        await RefreshTokenModel.updateMany({ userId: req.auth!.uid, valid: true }, { $set: { valid: false } }).exec();
        res.status(204).send();
    } catch (e) {
        next(e);
    }
});

export default router;