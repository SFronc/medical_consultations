import { Router } from 'express';
import { z } from 'zod';
import { AppConfig } from '../models/AppConfig';
import { requireAuth, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

export const configRouter = Router();

async function getOrCreate() {
    let cfg = await AppConfig.findOne();
    if (!cfg) cfg = await AppConfig.create({ authPersistence: 'session' });
    return cfg;
}

configRouter.get('/', async (_req, res, next) => {
    try {
        const cfg = await getOrCreate();
        return res.json({ authPersistence: cfg.authPersistence });
    } catch (e) { next(e); }
});

const updateSchema = z.object({ authPersistence: z.enum(['memory', 'session', 'local']) });

configRouter.put('/', requireAuth, requireRole('ADMIN'), validateBody(updateSchema), async (req, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof updateSchema>;
        const cfg = await getOrCreate();
        cfg.authPersistence = body.authPersistence;
        await cfg.save();
        return res.json({ authPersistence: cfg.authPersistence });
    } catch (e) { next(e); }
});