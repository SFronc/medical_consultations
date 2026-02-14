import { Router } from 'express';
import { z } from 'zod';
import { DoctorModel } from '../models/Doctor';
import { pickDoctorDto } from '../utils/dto';

const router = Router();

router.get('/', async (req, res, next) => {
    try {
        const q = String(req.query.q ?? '').trim().toLowerCase();
        const specialization = String(req.query.specialization ?? '').trim();
        const sort = String(req.query.sort ?? 'name');

        let docs = await DoctorModel.find({}).exec();

        if (specialization) docs = docs.filter((d) => (d.specializations ?? []).includes(specialization));
        if (q) docs = docs.filter((d) => d.fullName.toLowerCase().includes(q));

        if (sort === 'rating') docs = docs.sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0));
        else docs = docs.sort((a, b) => a.fullName.localeCompare(b.fullName));

        res.json({ items: docs.map(pickDoctorDto), total: docs.length });
    } catch (e) {
        next(e);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
        const doc = await DoctorModel.findById(id).exec();
        if (!doc) return res.status(404).json({ message: 'Not found' });
        res.json(pickDoctorDto(doc));
    } catch (e) {
        next(e);
    }
});

export default router;