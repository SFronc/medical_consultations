import mongoose from 'mongoose';
import { DoctorModel } from '../models/Doctor';
import { AvailabilityRuleModel } from '../models/AvailabilityRule';
import { AbsenceModel } from '../models/Absence';
import { AppointmentModel } from '../models/Appointment';

function dateOnly(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
}

function parseHHMM(day: Date, hhmm: string) {
    const [h, m] = hhmm.split(':').map(Number);
    const dt = new Date(day);
    dt.setHours(h, m, 0, 0);
    return dt;
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
    return aStart < bEnd && bStart < aEnd;
}

function maskHasDay(mask: number, dow: number) {
    return (mask & (1 << dow)) !== 0;
}

export async function validateAndReserve(params: {
    doctorId: string;
    patientId: string;
    patient: { fullName: string; gender: 'female' | 'male' | 'other'; age: number };
    startAt: Date;
    durationMinutes: number;
    type: string;
    note?: string;
}) {
    const doctor = await DoctorModel.findById(params.doctorId).exec();
    if (!doctor) throw new Error('Doctor not found');

    const slot = doctor.slotMinutes;
    if (params.durationMinutes <= 0 || params.durationMinutes % slot !== 0) {
        throw new Error(`Duration must be multiple of doctor slotMinutes (${slot})`);
    }

    const endAt = new Date(params.startAt.getTime() + params.durationMinutes * 60000);

    const day = new Date(params.startAt);
    const d = dateOnly(day);
    const rules = await AvailabilityRuleModel.find({ doctorId: doctor._id, dateFrom: { $lte: d }, dateTo: { $gte: d } }).exec();
    const okAvail = rules.some((r) => {
        const dow = day.getDay();
        if (!maskHasDay(r.daysOfWeekMask, dow)) return false;
        return r.timeRanges.some((tr: any) => {
            const s = parseHHMM(day, tr.start);
            const e = parseHHMM(day, tr.end);
            return params.startAt >= s && endAt <= e;
        });
    });
    if (!okAvail) throw new Error('Requested time outside availability');

    const abs = await AbsenceModel.find({
        doctorId: doctor._id,
        startAt: { $lt: endAt },
        endAt: { $gt: params.startAt }
    }).exec();
    if (abs.length) throw new Error('Doctor absent in requested time');

    const conflict = await AppointmentModel.findOne({
        doctorId: doctor._id,
        status: { $in: ['reserved', 'confirmed', 'completed'] },
        startAt: { $lt: endAt },
        endAt: { $gt: params.startAt }
    }).exec();
    if (conflict) throw new Error('Time already booked');

    const appt = await AppointmentModel.create({
        doctorId: doctor._id,
        patientId: new mongoose.Types.ObjectId(params.patientId),
        patient: params.patient,
        startAt: params.startAt,
        endAt,
        type: params.type,
        note: params.note ?? '',
        documents: [],
        status: 'reserved'
    });

    return appt;
}

export async function confirmCart(patientId: string) {
    await AppointmentModel.updateMany({ patientId: new mongoose.Types.ObjectId(patientId), status: 'reserved' }, { $set: { status: 'confirmed' } }).exec();
}

export async function listCart(patientId: string) {
    return AppointmentModel.find({ patientId: new mongoose.Types.ObjectId(patientId), status: 'reserved' }).sort({ startAt: 1 }).exec();
}

export async function cancelAppointment(patientId: string, appointmentId: string) {
    const appt = await AppointmentModel.findById(appointmentId).exec();
    if (!appt) throw new Error('Appointment not found');
    if (String(appt.patientId) !== patientId) throw new Error('Forbidden');
    appt.status = 'cancelled';
    await appt.save();
}

export async function cancelConflictsForAbsence(params: { doctorId: string; startAt: Date; endAt: Date }) {
    const appts = await AppointmentModel.find({
        doctorId: new mongoose.Types.ObjectId(params.doctorId),
        status: { $in: ['reserved', 'confirmed'] },
        startAt: { $lt: params.endAt },
        endAt: { $gt: params.startAt }
    }).exec();

    if (!appts.length) return [];

    await AppointmentModel.updateMany(
        { _id: { $in: appts.map((a) => a._id) } },
        { $set: { status: 'cancelled' } }
    ).exec();

    return appts;
}

export async function getScheduleSlice(params: { doctorId: string; from: Date; to: Date }) {
    const doctor = await DoctorModel.findById(params.doctorId).exec();
    if (!doctor) throw new Error('Doctor not found');

    const fromIsoDay = dateOnly(params.from);
    const toIsoDay = dateOnly(params.to);

    const rules = await AvailabilityRuleModel.find({
        doctorId: doctor._id,
        dateTo: { $gte: fromIsoDay },
        dateFrom: { $lte: toIsoDay }
    }).exec();

    const absences = await AbsenceModel.find({
        doctorId: doctor._id,
        startAt: { $lt: params.to },
        endAt: { $gt: params.from }
    }).exec();

    const appointments = await AppointmentModel.find({
        doctorId: doctor._id,
        startAt: { $lt: params.to },
        endAt: { $gt: params.from }
    }).exec();

    return { doctor, rules, absences, appointments };
}