import { Router } from 'express';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { Doctor } from '../models/Doctor';
import { User } from '../models/User';
import { AvailabilityRule } from '../models/AvailabilityRule';
import { Absence } from '../models/Absence';
import { Appointment } from '../models/Appointment';
import { Review } from '../models/Review';
import { badRequest, notFound } from '../utils/http';

export const doctorsRouter = Router();

const WARSAW_PARTS = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Warsaw',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

function ymdWarsaw(d: Date): string {
    const parts = WARSAW_PARTS.formatToParts(d);
    const year = parts.find(p => p.type === 'year')?.value ?? '1970';
    const month = parts.find(p => p.type === 'month')?.value ?? '01';
    const day = parts.find(p => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
}

doctorsRouter.get('/', async (req, res, next) => {
    try {
        const specialization = typeof req.query.specialization === 'string' ? req.query.specialization : undefined;
        const q = typeof req.query.q === 'string' ? req.query.q : undefined;

        const docs = await Doctor.find(
            specialization ? { specializations: specialization } : {}
        ).limit(200);

        const userIds = docs.map(d => d.userId);
        const users = await User.find({ _id: { $in: userIds } });
        const userMap = new Map(users.map(u => [u._id.toString(), u]));

        const reviews = await Review.aggregate([
            { $match: { doctorId: { $in: docs.map(d => d._id) }, deletedAt: { $exists: false } } },
            { $group: { _id: '$doctorId', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
        ]);
        const ratingMap = new Map(reviews.map(r => [r._id.toString(), { avg: r.avg, count: r.count }]));

        let list = docs.map(d => ({
            id: d._id.toString(),
            fullName: d.fullName,
            nickname: userMap.get(d.userId.toString())?.nickname ?? d.fullName,
            specializations: d.specializations,
            slotMinutes: d.slotMinutes,
            ratingAvg: ratingMap.get(d._id.toString())?.avg ?? null,
            ratingCount: ratingMap.get(d._id.toString())?.count ?? 0,
        }));

        if (q) {
            const qq = q.toLowerCase();
            list = list.filter(x =>
                x.fullName.toLowerCase().includes(qq) ||
                x.specializations.some(s => s.toLowerCase().includes(qq))
            );
        }

        const sort = typeof req.query.sort === 'string' ? req.query.sort : 'name';
        if (sort === 'rating') list.sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0));
        else list.sort((a, b) => a.fullName.localeCompare(b.fullName));

        return res.json(list);
    } catch (e) { next(e); }
});

doctorsRouter.get('/:id', async (req, res, next) => {
    try {
        const doc = await Doctor.findById(req.params.id);
        if (!doc) throw notFound('Doctor not found');

        const user = await User.findById(doc.userId);
        const rating = await Review.aggregate([
            { $match: { doctorId: doc._id, deletedAt: { $exists: false } } },
            { $group: { _id: '$doctorId', avg: { $avg: '$rating' }, count: { $sum: 1 } } }
        ]);
        const r = rating[0];

        return res.json({
            id: doc._id.toString(),
            fullName: doc.fullName,
            nickname: user?.nickname ?? doc.fullName,
            specializations: doc.specializations,
            slotMinutes: doc.slotMinutes,
            ratingAvg: r?.avg ?? null,
            ratingCount: r?.count ?? 0,
        });
    } catch (e) { next(e); }
});

doctorsRouter.get('/:id/schedule', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
        const doctorId = req.params.id;

        const doc = await Doctor.findById(doctorId);
        if (!doc) throw notFound('Doctor not found');

        const from = typeof req.query.from === 'string' ? new Date(req.query.from) : new Date();
        const to = typeof req.query.to === 'string' ? new Date(req.query.to) : new Date(Date.now() + 7 * 24 * 60 * 60_000);

        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
            throw badRequest('Invalid from/to');
        }
        if (to.getTime() <= from.getTime()) {
            throw badRequest('Invalid range: to must be after from');
        }

        const availability = await AvailabilityRule.find({ doctorId: doc._id }).lean();
        const absences = await Absence.find({ doctorId: doc._id, start: { $lt: to }, end: { $gt: from } }).lean();

        const isDoctorOwner =
            !!req.auth?.roles?.includes('DOCTOR') && req.auth.doctorId === doc._id.toString();

        const viewerUserId = req.auth?.sub;
        const isPatient = !!req.auth?.roles?.includes('PATIENT');

        const orClauses: any[] = [
            { status: 'CONFIRMED' },
        ];

        if (isPatient && viewerUserId) {
            orClauses.push({ status: 'RESERVED', patientId: viewerUserId });
        }

        if (isDoctorOwner) {
            orClauses.push({ status: 'RESERVED' });
        }

        const appts = await Appointment.find({
            doctorId: doc._id,
            start: { $lt: to },
            end: { $gt: from },
            $or: orClauses,
        }).sort({ start: 1 }).lean();

        const mapped = appts.map((a: any) => {
            const canSeePatientData =
                isDoctorOwner || (viewerUserId && a.patientId?.toString?.() === viewerUserId);

            const computed = computeStatus(a);

            if (!canSeePatientData) {
                return {
                    id: a._id.toString(),
                    start: new Date(a.start).toISOString(),
                    end: new Date(a.end).toISOString(),
                    status: 'BUSY',
                };
            }

            const out: any = {
                id: a._id.toString(),
                start: new Date(a.start).toISOString(),
                end: new Date(a.end).toISOString(),
                type: a.type,
                status: computed,
                patientId: a.patientId?.toString?.(),
                patient: a.patient ?? null,
                notes: a.notes ?? null,
                documents: a.documents ?? [],
            };

            return out;
        });

        const dayCounts: Record<string, number> = {};
        for (const a of appts) {
            if (a.status !== 'CONFIRMED') continue;
            const d = ymdWarsaw(new Date(a.start));
            dayCounts[d] = (dayCounts[d] ?? 0) + 1;
        }

        return res.json({
            doctor: {
                id: doc._id.toString(),
                fullName: doc.fullName,
                specializations: doc.specializations,
                slotMinutes: doc.slotMinutes,
            },
            from: from.toISOString(),
            to: to.toISOString(),
            availability,
            absences: absences.map((x: any) => ({
                id: x._id.toString(),
                start: new Date(x.start).toISOString(),
                end: new Date(x.end).toISOString(),
                reason: x.reason,
            })),
            appointments: mapped,
            dayCounts,
        });
    } catch (e) { next(e); }
});

function computeStatus(a: any) {
    if (a.status === 'CANCELLED') return 'CANCELLED';
    const now = Date.now();
    const end = new Date(a.end).getTime();
    if (end < now && a.status === 'CONFIRMED') return 'COMPLETED';
    return a.status;
}