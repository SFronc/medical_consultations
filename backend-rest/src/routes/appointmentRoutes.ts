import { Router } from 'express';
import { z } from 'zod';
import { authRequired, type AuthedRequest } from '../middleware/auth';
import { requireRole } from '../middleware/requireRole';
import { validateAndReserve, listCart, confirmCart, cancelAppointment } from '../services/calendarService';
import { idOf } from '../utils/dto';
import { AppointmentModel } from '../models/Appointment';
import { sendToUser } from '../services/sseService';

const router = Router();

router.post('/reserve', authRequired, requireRole(['patient']), async (req: AuthedRequest, res, next) => {
    try {
        const schema = z.object({
            doctorId: z.string().min(1),
            startAt: z.string().datetime(),
            durationMinutes: z.number().int().min(1),
            type: z.string().min(1),
            patient: z.object({
                fullName: z.string().min(2),
                gender: z.enum(['female', 'male', 'other']),
                age: z.number().int().min(0).max(130)
            }),
            note: z.string().optional()
        });

        const body = schema.parse(req.body);
        const appt = await validateAndReserve({
            doctorId: body.doctorId,
            patientId: req.auth!.uid,
            patient: body.patient,
            startAt: new Date(body.startAt),
            durationMinutes: body.durationMinutes,
            type: body.type,
            note: body.note
        });

        sendToUser(req.auth!.uid, { type: 'system', message: 'Rezerwacja zapisana w koszyku' });

        const cart = await listCart(req.auth!.uid);
        res.json({
            items: cart.map((a: any) => ({
                appointment: {
                    id: idOf(a._id),
                    doctorId: idOf(a.doctorId),
                    patientId: idOf(a.patientId),
                    patient: a.patient,
                    startAt: a.startAt.toISOString(),
                    endAt: a.endAt.toISOString(),
                    type: a.type,
                    note: a.note ?? '',
                    documents: a.documents ?? [],
                    status: a.status,
                    createdAt: a.createdAt.toISOString(),
                    updatedAt: a.updatedAt.toISOString()
                }
            }))
        });
    } catch (e) {
        next(e);
    }
});

router.get('/cart', authRequired, requireRole(['patient']), async (req: AuthedRequest, res, next) => {
    try {
        const cart = await listCart(req.auth!.uid);
        res.json({
            items: cart.map((a: any) => ({
                appointment: {
                    id: idOf(a._id),
                    doctorId: idOf(a.doctorId),
                    patientId: idOf(a.patientId),
                    patient: a.patient,
                    startAt: a.startAt.toISOString(),
                    endAt: a.endAt.toISOString(),
                    type: a.type,
                    note: a.note ?? '',
                    documents: a.documents ?? [],
                    status: a.status,
                    createdAt: a.createdAt.toISOString(),
                    updatedAt: a.updatedAt.toISOString()
                }
            }))
        });
    } catch (e) {
        next(e);
    }
});

router.post('/confirm', authRequired, requireRole(['patient']), async (req: AuthedRequest, res, next) => {
    try {
        await confirmCart(req.auth!.uid);
        res.json({ items: [] });
    } catch (e) {
        next(e);
    }
});

router.post('/:id/cancel', authRequired, requireRole(['patient']), async (req: AuthedRequest, res, next) => {
    try {
        const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
        await cancelAppointment(req.auth!.uid, id);
        const cart = await listCart(req.auth!.uid);
        res.json({
            items: cart.map((a: any) => ({
                appointment: {
                    id: idOf(a._id),
                    doctorId: idOf(a.doctorId),
                    patientId: idOf(a.patientId),
                    patient: a.patient,
                    startAt: a.startAt.toISOString(),
                    endAt: a.endAt.toISOString(),
                    type: a.type,
                    note: a.note ?? '',
                    documents: a.documents ?? [],
                    status: a.status,
                    createdAt: a.createdAt.toISOString(),
                    updatedAt: a.updatedAt.toISOString()
                }
            }))
        });
    } catch (e) {
        next(e);
    }
});

export default router;