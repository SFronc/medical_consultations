import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Review } from '../models/Review';
import { Appointment } from '../models/Appointment';
import { Doctor } from '../models/Doctor';
import { badRequest, notFound, forbidden } from '../utils/http';
import { User } from '../models/User';

export const reviewsRouter = Router();

reviewsRouter.get('/doctor/:doctorId', async (req, res, next) => {
    try {
        const doctorId = req.params.doctorId;

        const reviews = await Review.find({ doctorId, deletedAt: { $exists: false } })
            .sort({ createdAt: -1 })
            .limit(200);

        const patientIds = Array.from(new Set(reviews.map(r => r.patientId.toString())));
        const users = await User.find({ _id: { $in: patientIds } }).select({ nickname: 1 });
        const uMap = new Map(users.map(u => [u._id.toString(), u.nickname]));

        return res.json(
            reviews.map((r) => ({
                id: r._id.toString(),
                doctorId: r.doctorId.toString(),
                appointmentId: r.appointmentId.toString(),
                patientId: r.patientId.toString(),

                patientNickname: uMap.get(r.patientId.toString()) ?? 'Pacjent',

                rating: r.rating,
                comment: r.comment,
                reply: r.reply ? { text: r.reply.text, repliedAt: r.reply.repliedAt.toISOString() } : null,
                createdAt: r.createdAt.toISOString(),
                deletedAt: r.deletedAt ? r.deletedAt.toISOString() : undefined,
            }))
        );
    } catch (e) {
        next(e);
    }
});


reviewsRouter.get('/me', requireAuth, requireRole('PATIENT'), async (req: AuthenticatedRequest, res, next) => {
    try {
        const reviews = await Review.find({ patientId: req.auth!.sub, deletedAt: { $exists: false } })
            .sort({ createdAt: -1 })
            .limit(200);

        return res.json(
            reviews.map((r) => ({
                id: r._id.toString(),
                doctorId: r.doctorId.toString(),
                rating: r.rating,
                comment: r.comment,
                patientId: r.patientId.toString(),
                appointmentId: r.appointmentId.toString(),
                reply: r.reply ? { text: r.reply.text, repliedAt: r.reply.repliedAt.toISOString() } : null,
                createdAt: r.createdAt.toISOString(),
                deletedAt: r.deletedAt ? r.deletedAt.toISOString() : undefined,
            }))
        );
    } catch (e) {
        next(e);
    }
});

const createSchema = z.object({
    appointmentId: z.string().min(1),
    rating: z.number().int().min(1).max(5),
    comment: z.string().min(2).max(2000),
});

reviewsRouter.post('/doctor/:doctorId', requireAuth, requireRole('PATIENT'), validateBody(createSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof createSchema>;
        const doctorId = req.params.doctorId;

        const user = req.userDoc!;
        if (user.isBanned) throw forbidden('Banned users cannot review or comment');

        const appt = await Appointment.findById(body.appointmentId);
        if (!appt) throw notFound('Appointment not found');
        if (appt.patientId.toString() !== req.auth!.sub) throw forbidden();
        if (appt.doctorId.toString() !== doctorId) throw badRequest('Appointment does not belong to this doctor');

        if (appt.end.getTime() > Date.now()) throw badRequest('You can review only after the visit');
        if (appt.status !== 'CONFIRMED' && appt.status !== 'COMPLETED') throw badRequest('Appointment must be completed');

        const already = await Review.findOne({ appointmentId: appt._id, patientId: req.auth!.sub, deletedAt: { $exists: false } });
        if (already) throw badRequest('Review already exists for this appointment');

        const doc = await Doctor.findById(doctorId);
        if (!doc) throw notFound('Doctor not found');

        const review = await Review.create({
            doctorId: doc._id,
            patientId: req.auth!.sub,
            appointmentId: appt._id,
            rating: body.rating,
            comment: body.comment,
        });

        return res.status(201).json({ id: review._id.toString() });
    } catch (e) {
        next(e);
    }
});

const updateSchema = z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().min(2).max(2000),
});

reviewsRouter.put('/:id', requireAuth, requireRole('PATIENT'), validateBody(updateSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof updateSchema>;

        const review = await Review.findById(req.params.id);
        if (!review || review.deletedAt) throw notFound('Review not found');
        if (review.patientId.toString() !== req.auth!.sub) throw forbidden();

        const appt = await Appointment.findById(review.appointmentId);
        if (!appt) throw notFound('Appointment not found');
        if (appt.patientId.toString() !== req.auth!.sub) throw forbidden();

        if (appt.end.getTime() > Date.now()) throw badRequest('You can edit a review only after the visit');
        if (appt.status !== 'CONFIRMED' && appt.status !== 'COMPLETED') throw badRequest('Appointment must be completed');

        review.rating = body.rating;
        review.comment = body.comment;
        await review.save();

        return res.json({ ok: true });
    } catch (e) {
        next(e);
    }
});

const replySchema = z.object({ text: z.string().min(2).max(2000) });

reviewsRouter.post('/:id/reply', requireAuth, requireRole('DOCTOR'), validateBody(replySchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof replySchema>;
        const review = await Review.findById(req.params.id);
        if (!review || review.deletedAt) throw notFound('Review not found');

        if (req.auth!.doctorId !== review.doctorId.toString()) throw forbidden();

        review.reply = { text: body.text, repliedAt: new Date(), doctorUserId: (req.userDoc!._id as any) };
        await review.save();

        return res.json({ ok: true });
    } catch (e) {
        next(e);
    }
});

reviewsRouter.delete('/:id', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res, next) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) throw notFound('Review not found');
        review.deletedAt = new Date();
        review.deletedByAdminId = req.userDoc!._id as any;
        await review.save();
        return res.json({ ok: true });
    } catch (e) {
        next(e);
    }
});