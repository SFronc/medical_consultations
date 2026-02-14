import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Appointment } from '../models/Appointment';
import { validateAppointmentRequest } from '../services/scheduleService';
import { badRequest, notFound, forbidden } from '../utils/http';
import { Doctor } from '../models/Doctor';
import { broadcastToAll } from '../services/sse';

export const appointmentsRouter = Router();

const appointmentTypeSchema = z.enum([
    'Pierwsza wizyta',
    'Wizyta kontrolna',
    'Konsultacja',
    'Teleporada',
    'Wyniki badań / interpretacja',
]);

const reserveSchema = z.object({
    doctorId: z.string().min(1),
    start: z.string().datetime(),
    end: z.string().datetime(),
    type: appointmentTypeSchema,
    patient: z.object({
        fullName: z.string().min(2),
        sex: z.enum(['M', 'F', 'X']),
        age: z.number().int().min(0).max(120),
    }),
    notes: z.string().max(2000).optional(),
    documents: z.array(z.object({ name: z.string().min(1), url: z.string().min(1) })).optional(),
});



appointmentsRouter.post('/reserve', requireAuth, requireRole('PATIENT'), validateBody(reserveSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const body = (req as any).validatedBody as z.infer<typeof reserveSchema>;

        if (req.auth!.roles.includes('ADMIN')) throw forbidden('Admin cannot reserve appointments');

        const start = new Date(body.start);
        const end = new Date(body.end);

        if (!(start < end)) throw badRequest('Invalid time range (end must be after start)');

        const now = new Date();
        if (start.getTime() <= now.getTime()) {
            throw badRequest('Slot already started');
        }

        await validateAppointmentRequest({ doctorId: body.doctorId, start, end });

        const appt = await Appointment.create({
            doctorId: body.doctorId,
            patientId: req.auth!.sub,
            start,
            end,
            type: body.type,
            patient: body.patient,
            notes: body.notes,
            documents: body.documents ?? [],
            status: 'RESERVED',
        });

        broadcastToAll({ type: 'schedule_changed', doctorId: body.doctorId, changedAt: new Date().toISOString(), reason: 'appointment_reserved' });

        return res.status(201).json({ id: appt._id.toString() });
    } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/confirm', requireAuth, requireRole('PATIENT'), async (req: AuthenticatedRequest, res, next) => {
    try {
        const appt = await Appointment.findById(req.params.id);
        if (!appt) throw notFound('Appointment not found');
        if (appt.patientId.toString() !== req.auth!.sub) throw forbidden();
        if (appt.status !== 'RESERVED') throw badRequest('Appointment is not reserved');

        const now = new Date();
        if (appt.start.getTime() <= now.getTime()) {
            throw badRequest('Slot already started');
        }

        await validateAppointmentRequest({ doctorId: appt.doctorId.toString(), start: appt.start, end: appt.end, excludeAppointmentId: appt._id.toString() });

        appt.status = 'CONFIRMED';
        await appt.save();

        broadcastToAll({ type: 'schedule_changed', doctorId: appt.doctorId.toString(), changedAt: new Date().toISOString(), reason: 'appointment_confirmed' });

        return res.json({ ok: true });
    } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {


        const appt = await Appointment.findById(req.params.id);
        if (!appt) throw notFound('Appointment not found');

        if (appt.start.getTime() <= Date.now()) {
            throw badRequest('Nie można anulować wizyty, która już się rozpoczęła');
        }

        const isOwnerPatient = appt.patientId.toString() === req.auth!.sub && req.auth!.roles.includes('PATIENT');
        const isDoctorOwner = req.auth!.roles.includes('DOCTOR') && req.auth!.doctorId === appt.doctorId.toString();

        if (!isOwnerPatient && !isDoctorOwner) throw forbidden();

        appt.status = 'CANCELLED';
        await appt.save();

        broadcastToAll({ type: 'appointment_cancelled', appointmentId: appt._id.toString(), doctorId: appt.doctorId.toString(), changedAt: new Date().toISOString(), reason: 'cancelled' });
        broadcastToAll({ type: 'schedule_changed', doctorId: appt.doctorId.toString(), changedAt: new Date().toISOString(), reason: 'appointment_cancelled' });

        return res.json({ ok: true });
    } catch (e) { next(e); }
});

appointmentsRouter.get('/me', requireAuth, requireRole('PATIENT'), async (req: AuthenticatedRequest, res, next) => {
    try {
        const status = typeof req.query.status === 'string' ? req.query.status : undefined;
        const q: any = { patientId: req.auth!.sub };
        if (status) q.status = status;
        const appts = await Appointment.find(q).sort({ start: -1 }).limit(200);

        const doctorIds = Array.from(new Set(appts.map(a => a.doctorId.toString())));
        const doctors = await Doctor.find({ _id: { $in: doctorIds } });
        const dMap = new Map(doctors.map(d => [d._id.toString(), d]));

        return res.json(appts.map(a => ({
            id: a._id.toString(),
            doctorId: a.doctorId.toString(),
            doctorName: dMap.get(a.doctorId.toString())?.fullName ?? '',
            start: a.start.toISOString(),
            end: a.end.toISOString(),
            type: a.type,
            status: a.status,
        })));
    } catch (e) { next(e); }
});

appointmentsRouter.post('/:id/hide', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
        const appt = await Appointment.findById(req.params.id);
        if (!appt) throw notFound('Appointment not found');

        const isDoctorOwner = req.auth!.roles.includes('DOCTOR') && req.auth!.doctorId === appt.doctorId.toString();
        const isAdmin = req.auth!.roles.includes('ADMIN');
        if (!isDoctorOwner && !isAdmin) throw forbidden();

        if (appt.end.getTime() > Date.now()) throw badRequest('Można ukryć dopiero zakończoną wizytę');

        appt.doctorHiddenAt = new Date();
        await appt.save();

        broadcastToAll({ type: 'schedule_changed', doctorId: appt.doctorId.toString(), changedAt: new Date().toISOString(), reason: 'appointment_hidden_by_doctor' });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});