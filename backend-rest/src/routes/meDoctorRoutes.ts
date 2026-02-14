import { Router } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { authRequired, type AuthedRequest } from '../middleware/auth';
import { requireRole } from '../middleware/requireRole';
import { DoctorModel } from '../models/Doctor';
import { AvailabilityRuleModel } from '../models/AvailabilityRule';
import { AbsenceModel } from '../models/Absence';
import { AppointmentModel } from '../models/Appointment';
import { idOf, pickDoctorDto } from '../utils/dto';
import { cancelConflictsForAbsence } from '../services/calendarService';
import { broadcast, sendToUser } from '../services/sseService';

const router = Router();

router.get('/dashboard', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const q = z.object({ date: z.string().datetime() }).parse(req.query);
        const doctorId = req.auth!.doctorId;
        if (!doctorId) return res.status(400).json({ message: 'DoctorId missing' });

        const dayStart = new Date(q.date);
        const dayEnd = new Date(dayStart);
        dayEnd.setDate(dayEnd.getDate() + 1);

        const appts = await AppointmentModel.find({
            doctorId: new mongoose.Types.ObjectId(doctorId),
            startAt: { $gte: dayStart, $lt: dayEnd },
            status: { $in: ['confirmed', 'completed'] }
        }).sort({ startAt: 1 }).exec();

        const now = new Date();
        const current = appts.find((a) => now >= a.startAt && now < a.endAt);
        const nextAppt = appts.find((a) => a.startAt > now);

        res.json({
            now: current ? toApptDto(current) : null,
            next: nextAppt ? toApptDto(nextAppt) : null,
            today: appts.map(toApptDto)
        });
    } catch (e) {
        next(e);
    }
});

router.patch('/settings', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const schema = z.object({ slotMinutes: z.number().int().min(10).max(120) });
        const body = schema.parse(req.body);
        if (body.slotMinutes % 5 !== 0) return res.status(400).json({ message: 'slotMinutes must be multiple of 5' });

        const doctorId = req.auth!.doctorId;
        if (!doctorId) return res.status(400).json({ message: 'DoctorId missing' });

        const doc = await DoctorModel.findByIdAndUpdate(doctorId, { $set: { slotMinutes: body.slotMinutes } }, { new: true }).exec();
        if (!doc) return res.status(404).json({ message: 'Doctor not found' });

        broadcast({ type: 'schedule_changed', doctorId });
        res.json(pickDoctorDto(doc));
    } catch (e) {
        next(e);
    }
});

router.post('/availability-rules', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const schema = z.object({
            doctorId: z.string().min(1),
            kind: z.enum(['cyclic', 'oneTime']),
            dateFrom: z.string().min(10),
            dateTo: z.string().min(10),
            daysOfWeekMask: z.number().int().nonnegative(),
            timeRanges: z.array(z.object({ start: z.string().min(4), end: z.string().min(4) })).min(1)
        });
        const body = schema.parse(req.body);
        if (req.auth!.doctorId !== body.doctorId) return res.status(403).json({ message: 'Forbidden' });

        await AvailabilityRuleModel.create({
            doctorId: new mongoose.Types.ObjectId(body.doctorId),
            kind: body.kind,
            dateFrom: body.dateFrom,
            dateTo: body.dateTo,
            daysOfWeekMask: body.daysOfWeekMask,
            timeRanges: body.timeRanges
        });

        broadcast({ type: 'schedule_changed', doctorId: body.doctorId });
        res.status(204).send();
    } catch (e) {
        next(e);
    }
});

router.delete('/availability-rules/:id', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
        const rule = await AvailabilityRuleModel.findById(id).exec();
        if (!rule) return res.status(404).json({ message: 'Not found' });
        if (String(rule.doctorId) !== req.auth!.doctorId) return res.status(403).json({ message: 'Forbidden' });
        await AvailabilityRuleModel.deleteOne({ _id: rule._id }).exec();
        broadcast({ type: 'schedule_changed', doctorId: String(rule.doctorId) });
        res.status(204).send();
    } catch (e) {
        next(e);
    }
});

router.post('/absences', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const schema = z.object({
            startAt: z.string().datetime(),
            endAt: z.string().datetime(),
            reason: z.string().optional()
        });
        const body = schema.parse(req.body);

        const doctorId = req.auth!.doctorId;
        if (!doctorId) return res.status(400).json({ message: 'DoctorId missing' });

        const startAt = new Date(body.startAt);
        const endAt = new Date(body.endAt);
        if (!(startAt < endAt)) return res.status(400).json({ message: 'Invalid range' });

        const absence = await AbsenceModel.create({
            doctorId: new mongoose.Types.ObjectId(doctorId),
            startAt,
            endAt,
            reason: body.reason ?? ''
        });

        const cancelled = await cancelConflictsForAbsence({ doctorId, startAt, endAt });
        for (const appt of cancelled) {
            sendToUser(String(appt.patientId), { type: 'appointment_cancelled', doctorId, appointmentId: idOf(appt._id), message: 'Wizyta odwołana z powodu absencji lekarza' });
        }

        broadcast({ type: 'schedule_changed', doctorId });
        res.status(201).json({
            id: idOf(absence._id),
            doctorId,
            startAt: absence.startAt.toISOString(),
            endAt: absence.endAt.toISOString(),
            reason: absence.reason ?? '',
            createdAt: absence.createdAt.toISOString()
        });
    } catch (e) {
        next(e);
    }
});

router.delete('/absences/:id', authRequired, requireRole(['doctor']), async (req: AuthedRequest, res, next) => {
    try {
        const { id } = z.object({ id: z.string().min(1) }).parse(req.params);
        const absence = await AbsenceModel.findById(id).exec();
        if (!absence) return res.status(404).json({ message: 'Not found' });
        if (String(absence.doctorId) !== req.auth!.doctorId) return res.status(403).json({ message: 'Forbidden' });
        await AbsenceModel.deleteOne({ _id: absence._id }).exec();
        broadcast({ type: 'schedule_changed', doctorId: String(absence.doctorId) });
        res.status(204).send();
    } catch (e) {
        next(e);
    }
});

function toApptDto(a: any) {
    return {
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
    };
}

export default router;