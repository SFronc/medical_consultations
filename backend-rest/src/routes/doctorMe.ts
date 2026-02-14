import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Doctor } from '../models/Doctor';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Absence } from '../models/Absence';
import { Appointment } from '../models/Appointment';
import { hhmmToMinutes } from '../utils/time';
import { badRequest, notFound, forbidden } from '../utils/http';
import { cancelConflictingAppointments } from '../services/scheduleService';
import { broadcastToAll } from '../services/sse';

export const doctorMeRouter = Router();

doctorMeRouter.use(requireAuth, requireRole('DOCTOR'));

async function getMyDoctor(req: AuthenticatedRequest) {
    if (!req.auth?.doctorId) throw forbidden('No doctor profile');
    const doc = await Doctor.findById(req.auth.doctorId);
    if (!doc) throw notFound('Doctor not found');
    return doc;
}

function mapAppointmentDoctor(a: any) {
    return {
        id: a._id.toString(),
        start: a.start.toISOString(),
        end: a.end.toISOString(),
        status: a.status,
        type: a.type,
        patient: a.patient,
        notes: a.notes,
        documents: a.documents,
        patientId: a.patientId?.toString?.(),
    };
}

doctorMeRouter.get('/me/dashboard', async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const now = new Date();

        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);

        const todayEnd = new Date(now);
        todayEnd.setHours(23, 59, 59, 999);

        const today = await Appointment.find({
            doctorId: doc._id,
            status: 'CONFIRMED',
            start: { $lt: todayEnd },
            end: { $gt: todayStart },
        }).sort({ start: 1 });

        const current = await Appointment.findOne({
            doctorId: doc._id,
            status: 'CONFIRMED',
            start: { $lte: now },
            end: { $gte: now },
        }).sort({ start: 1 });

        const nextAppt = await Appointment.findOne({
            doctorId: doc._id,
            status: 'CONFIRMED',
            start: { $gt: now },
        }).sort({ start: 1 });

        return res.json({
            current: current ? mapAppointmentDoctor(current) : null,
            next: nextAppt ? mapAppointmentDoctor(nextAppt) : null,
            today: today.map(mapAppointmentDoctor),
        });
    } catch (e) { next(e); }
});

const settingsSchema = z.object({
    slotMinutes: z.number().int().min(5).max(180).optional(),
    specializations: z.array(z.string().min(2)).max(20).optional(),
    fullName: z.string().min(2).max(80).optional(),
});

doctorMeRouter.put('/me/settings', validateBody(settingsSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const body = (req as any).validatedBody as z.infer<typeof settingsSchema>;

        if (body.slotMinutes !== undefined) doc.slotMinutes = body.slotMinutes;
        if (body.specializations) doc.specializations = body.specializations;
        if (body.fullName) doc.fullName = body.fullName;

        await doc.save();
        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'doctor_settings_updated',
        });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});

const timeRangeSchema = z.object({
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/),
});

const createAvailabilitySchema = z.object({
    kind: z.enum(['CYCLIC', 'ONCE']),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    weekdays: z.array(z.number().int().min(0).max(6)).default([]),
    date: z.string().datetime().optional(),
    timeRanges: z.array(timeRangeSchema).min(1),
});

doctorMeRouter.get('/me/availability', async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const rules = await AvailabilityRule.find({ doctorId: doc._id }).sort({ createdAt: -1 });
        return res.json(rules);
    } catch (e) { next(e); }
});

doctorMeRouter.post('/me/availability', validateBody(createAvailabilitySchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const body = (req as any).validatedBody as z.infer<typeof createAvailabilitySchema>;

        const startDate = new Date(body.startDate);
        const endDate = new Date(body.endDate);
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) throw badRequest('Invalid date');
        if (!(startDate < endDate)) throw badRequest('Invalid date range');

        const ranges = body.timeRanges.map(r => {
            const startMinutes = hhmmToMinutes(r.start);
            const endMinutes = hhmmToMinutes(r.end);
            if (endMinutes <= startMinutes) throw badRequest('Invalid time range');
            return { startMinutes, endMinutes };
        });

        const rule = await AvailabilityRule.create({
            doctorId: doc._id,
            kind: body.kind,
            startDate,
            endDate,
            weekdays: body.kind === 'CYCLIC' ? body.weekdays : [],
            date: body.kind === 'ONCE'
                ? (body.date ? new Date(body.date) : startDate)
                : undefined,
            timeRanges: ranges,
        });

        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'availability_updated',
        });
        return res.status(201).json({ id: rule._id.toString() });
    } catch (e) { next(e); }
});

const updateAvailabilitySchema = createAvailabilitySchema.partial();

doctorMeRouter.put('/me/availability/:id', validateBody(updateAvailabilitySchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const rule = await AvailabilityRule.findOne({ _id: req.params.id, doctorId: doc._id });
        if (!rule) throw notFound('Rule not found');
        const body = (req as any).validatedBody as z.infer<typeof updateAvailabilitySchema>;

        if (body.kind) rule.kind = body.kind;
        if (body.startDate) rule.startDate = new Date(body.startDate);
        if (body.endDate) rule.endDate = new Date(body.endDate);
        if (body.weekdays) rule.weekdays = body.weekdays;
        if (body.date) rule.date = new Date(body.date);

        if (body.timeRanges) {
            const ranges = body.timeRanges.map(r => {
                const startMinutes = hhmmToMinutes(r.start);
                const endMinutes = hhmmToMinutes(r.end);
                if (endMinutes <= startMinutes) throw badRequest('Invalid time range');
                return { startMinutes, endMinutes };
            });
            rule.timeRanges = ranges;
        }

        if (!(rule.startDate < rule.endDate)) throw badRequest('Invalid date range');

        await rule.save();
        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'availability_updated',
        });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});

doctorMeRouter.delete('/me/availability/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        await AvailabilityRule.deleteOne({ _id: req.params.id, doctorId: doc._id });
        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'availability_deleted',
        });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});

const absenceSchema = z.object({
    start: z.string().datetime(),
    end: z.string().datetime(),
    reason: z.string().max(200).optional(),
});

doctorMeRouter.get('/me/absences', async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const abs = await Absence.find({ doctorId: doc._id }).sort({ start: -1 });
        return res.json(abs.map(a => ({
            id: a._id.toString(),
            start: a.start.toISOString(),
            end: a.end.toISOString(),
            reason: a.reason,
        })));
    } catch (e) { next(e); }
});

doctorMeRouter.post('/me/absences', validateBody(absenceSchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const body = (req as any).validatedBody as z.infer<typeof absenceSchema>;
        const start = new Date(body.start);
        const end = new Date(body.end);
        if (!(start < end)) throw badRequest('Invalid time range');

        const absence = await Absence.create({ doctorId: doc._id, start, end, reason: body.reason });

        const cancelled = await cancelConflictingAppointments(doc._id.toString(), start, end);
        for (const a of cancelled) {
            broadcastToAll({
                type: 'appointment_cancelled',
                appointmentId: a._id.toString(),
                doctorId: doc._id.toString(),
                changedAt: new Date().toISOString(),
                reason: 'doctor_absence',
            });
        }

        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'absence_added',
        });

        return res.status(201).json({ id: absence._id.toString(), cancelled: cancelled.map(a => a._id.toString()) });
    } catch (e) { next(e); }
});

doctorMeRouter.delete('/me/absences/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        await Absence.deleteOne({ _id: req.params.id, doctorId: doc._id });
        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: 'absence_removed',
        });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});

const notifySchema = z.object({
    doctorId: z.string().optional(),
    reason: z.string().max(100).optional(),
});

doctorMeRouter.post('/me/notify', validateBody(notifySchema), async (req: AuthenticatedRequest, res, next) => {
    try {
        const doc = await getMyDoctor(req);
        const body = (req as any).validatedBody as z.infer<typeof notifySchema>;
        broadcastToAll({
            type: 'schedule_changed',
            doctorId: doc._id.toString(),
            changedAt: new Date().toISOString(),
            reason: body.reason ?? 'doctor_manual_notify',
        });
        return res.json({ ok: true });
    } catch (e) { next(e); }
});