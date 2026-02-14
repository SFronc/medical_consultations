import { Types } from 'mongoose';
import { AvailabilityRule, IAvailabilityRule } from '../models/AvailabilityRule';
import { Absence } from '../models/Absence';
import { Appointment, IAppointment } from '../models/Appointment';
import { Doctor } from '../models/Doctor';
import { badRequest } from '../utils/http';
import { isOverlapping, addMinutes } from '../utils/time';

export async function getDoctorWithRules(doctorId: string) {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) throw badRequest('Doctor not found');
    const availability = await AvailabilityRule.find({ doctorId: doctor._id }).sort({ createdAt: -1 });
    const absences = await Absence.find({ doctorId: doctor._id }).sort({ start: -1 });
    return { doctor, availability, absences };
}

function isWithinTimeRanges(date: Date, ranges: { startMinutes: number; endMinutes: number }[]): boolean {
    const minutes = date.getHours() * 60 + date.getMinutes();
    return ranges.some(r => minutes >= r.startMinutes && minutes < r.endMinutes);
}

function isDateBetween(day: Date, start: Date, end: Date): boolean {
    const d = new Date(day);
    d.setHours(0, 0, 0, 0);
    const s = new Date(start); s.setHours(0, 0, 0, 0);
    const e = new Date(end); e.setHours(0, 0, 0, 0);
    return d >= s && d <= e;
}

export function slotIsAllowedByRules(slotStart: Date, rules: IAvailabilityRule[]): boolean {
    for (const rule of rules) {
        if (rule.kind === 'ONCE') {
            if (!rule.date) continue;
            const d = new Date(rule.date);
            d.setHours(0, 0, 0, 0);
            const s = new Date(slotStart);
            s.setHours(0, 0, 0, 0);
            if (d.getTime() !== s.getTime()) continue;
            if (isWithinTimeRanges(slotStart, rule.timeRanges)) return true;
        } else {
            if (!isDateBetween(slotStart, rule.startDate, rule.endDate)) continue;
            const wd = slotStart.getDay();
            if (!rule.weekdays.includes(wd)) continue;
            if (isWithinTimeRanges(slotStart, rule.timeRanges)) return true;
        }
    }
    return false;
}

export async function validateAppointmentRequest(params: {
    doctorId: string;
    start: Date;
    end: Date;
    excludeAppointmentId?: string;
}) {
    const { doctor, availability, absences } = await getDoctorWithRules(params.doctorId);

    if (!(params.start < params.end)) throw badRequest('Invalid time range');

    const durationMinutes = Math.round((params.end.getTime() - params.start.getTime()) / 60_000);
    if (durationMinutes <= 0) throw badRequest('Duration must be positive');
    if (durationMinutes % doctor.slotMinutes !== 0) throw badRequest('Duration must be a multiple of slotMinutes');

    for (let t = new Date(params.start); t < params.end; t = addMinutes(t, doctor.slotMinutes)) {
        const slotStart = new Date(t);
        const slotEnd = addMinutes(slotStart, doctor.slotMinutes);

        if (!slotIsAllowedByRules(slotStart, availability)) {
            throw badRequest('Selected time is outside doctor availability');
        }

        const absence = absences.find(a => isOverlapping(slotStart, slotEnd, a.start, a.end));
        if (absence) throw badRequest('Selected time conflicts with doctor absence');
    }

    const conflictQuery: any = {
        doctorId: new Types.ObjectId(params.doctorId),
        status: 'CONFIRMED',
        start: { $lt: params.end },
        end: { $gt: params.start },
    };
    if (params.excludeAppointmentId) conflictQuery._id = { $ne: new Types.ObjectId(params.excludeAppointmentId) };

    const conflicts = await Appointment.find(conflictQuery).limit(1);

    if (conflicts.length > 0) throw badRequest('Selected time conflicts with another appointment');

    return { doctor };
}

export async function cancelConflictingAppointments(doctorId: string, start: Date, end: Date) {
    const appts = await Appointment.find({
        doctorId: new Types.ObjectId(doctorId),
        status: 'CONFIRMED',
        start: { $lt: end },
        end: { $gt: start },
    });

    const cancelled: IAppointment[] = [];
    for (const a of appts) {
        a.status = 'CANCELLED';
        await a.save();
        cancelled.push(a);
    }
    return cancelled;
}