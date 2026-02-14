import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { User } from '../models/User';
import { Doctor } from '../models/Doctor';
import { hashPassword } from '../utils/password';
import { v4 as uuid } from 'uuid';
import { badRequest, notFound } from '../utils/http';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('ADMIN'));

adminRouter.get('/users', async (_req, res, next) => {
    try {
        const users = await User.find().sort({ createdAt: -1 }).limit(500);
        return res.json(users.map(u => ({
            id: u._id.toString(),
            email: u.email,
            nickname: u.nickname,
            roles: u.roles,
            isBanned: u.isBanned,
            createdAt: u.createdAt.toISOString(),
        })));
    } catch (e) { next(e); }
});

const banSchema = z.object({ isBanned: z.boolean() });
adminRouter.patch('/users/:id/ban', validateBody(banSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof banSchema>;
        const user = await User.findById(req.params.id);
        if (!user) throw notFound('User not found');
        user.isBanned = body.isBanned;
        await user.save();
        return res.json({ ok: true });
    } catch (e) { next(e); }
});

const createDoctorSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8),
    nickname: z.string().min(2).max(32),
    fullName: z.string().min(2).max(80),
    specializations: z.array(z.string().min(2)).min(1).max(20),
    slotMinutes: z.number().int().min(5).max(180).optional(),
});

adminRouter.post('/doctors', validateBody(createDoctorSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof createDoctorSchema>;
        const email = body.email.toLowerCase().trim();

        const existing = await User.findOne({ email });
        if (existing) throw badRequest('Email already exists');

        const passwordHash = await hashPassword(body.password);
        const user = await User.create({
            email,
            passwordHash,
            nickname: body.nickname,
            roles: ['DOCTOR'],
            isBanned: false,
            currentSessionId: uuid(),
        });

        const doc = await Doctor.create({
            userId: user._id,
            fullName: body.fullName,
            specializations: body.specializations,
            slotMinutes: body.slotMinutes ?? 30,
        });

        return res.status(201).json({ userId: user._id.toString(), doctorId: doc._id.toString() });
    } catch (e) { next(e); }
});