import { Router } from 'express';
import { z } from 'zod';
import { authRequired, type AuthedRequest } from '../middleware/auth';
import { getScheduleSlice } from '../services/calendarService';
import { pickDoctorDto, idOf } from '../utils/dto';

const router = Router();

router.get('/:id/schedule', authRequired, async (req: AuthedRequest, res, next) => {
    try {
        const params = z.object({
            id: z.string().min(1)
        }).parse(req.params);

        const query = z.object({
            from: z.string().datetime(),
            to: z.string().datetime()
        }).parse(req.query);

        const slice = await getScheduleSlice({ doctorId: params.id, from: new Date(query.from), to: new Date(query.to) });

        const role = req.auth!.role;
        const requesterUid = req.auth!.uid;

        const appointments = slice.appointments.map((a: any) => {
            const dto = {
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

            if (role === 'patient' && dto.patientId !== requesterUid) {
                dto.patient = { ...dto.patient, fullName: 'Zarezerwowane' };
                dto.note = '';
                dto.documents = [];
            }
            return dto;
        });

        res.json({
            doctor: pickDoctorDto(slice.doctor),
            availabilityRules: slice.rules.map((r: any) => ({
                id: idOf(r._id),
                doctorId: idOf(r.doctorId),
                kind: r.kind,
                dateFrom: r.dateFrom,
                dateTo: r.dateTo,
                daysOfWeekMask: r.daysOfWeekMask,
                timeRanges: r.timeRanges,
                createdAt: r.createdAt.toISOString()
            })),
            absences: slice.absences.map((a: any) => ({
                id: idOf(a._id),
                doctorId: idOf(a.doctorId),
                startAt: a.startAt.toISOString(),
                endAt: a.endAt.toISOString(),
                reason: a.reason ?? '',
                createdAt: a.createdAt.toISOString()
            })),
            appointments
        });
    } catch (e) {
        next(e);
    }
});

export default router;