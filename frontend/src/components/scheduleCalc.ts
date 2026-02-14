import type { DoctorSchedule } from '../shared/types';
import { addMinutes, isOverlapping, sameDay } from './dateUtils';

export type SlotState = 'free' | 'booked' | 'absence' | 'unavailable' | 'pending';

export interface SlotCell {
    start: Date;
    end: Date;
    state: SlotState;
    appointment?: any;
    absence?: any;
}

function isWithinTimeRanges(date: Date, ranges: Array<{ startMinutes: number; endMinutes: number }>): boolean {
    const minutes = date.getHours() * 60 + date.getMinutes();
    return ranges.some(r => minutes >= r.startMinutes && minutes < r.endMinutes);
}

export function isSlotAllowedByAvailability(slotStart: Date, availability: any[]): boolean {
    for (const rule of availability) {
        if (rule.kind === 'ONCE') {
            const date = rule.date ? new Date(rule.date) : null;
            if (!date) continue;
            if (!sameDay(date, slotStart)) continue;
            if (isWithinTimeRanges(slotStart, rule.timeRanges)) return true;
        } else {
            const s = new Date(rule.startDate);
            const e = new Date(rule.endDate);
            const day = new Date(slotStart); day.setHours(0, 0, 0, 0);
            s.setHours(0, 0, 0, 0);
            e.setHours(0, 0, 0, 0);

            if (day < s || day > e) continue;

            const wd = slotStart.getDay();
            if (!Array.isArray(rule.weekdays) || !rule.weekdays.includes(wd)) continue;

            if (isWithinTimeRanges(slotStart, rule.timeRanges)) return true;
        }
    }
    return false;
}

export function buildWeekSlots(schedule: DoctorSchedule, weekStart: Date, hours: { start: number; end: number }) {
    const slotMinutes = schedule.doctor.slotMinutes;

    const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(weekStart);
        d.setDate(d.getDate() + i);
        d.setHours(0, 0, 0, 0);
        return d;
    });

    const rows: Date[] = [];
    const first = new Date(weekStart);
    first.setHours(hours.start, 0, 0, 0);
    const last = new Date(weekStart);
    last.setHours(hours.end, 0, 0, 0);

    for (let t = new Date(first); t < last; t = addMinutes(t, slotMinutes)) {
        rows.push(new Date(t));
    }

    const matrix: SlotCell[][] = rows.map(r =>
        days.map(day0 => {
            const start = new Date(day0);
            start.setHours(r.getHours(), r.getMinutes(), 0, 0);
            const end = addMinutes(start, slotMinutes);

            const ok = isSlotAllowedByAvailability(start, schedule.availability);
            if (!ok) {
                return { start, end, state: 'unavailable' as const };
            }

            const abs = schedule.absences.find(a =>
                isOverlapping(start, end, new Date(a.start), new Date(a.end))
            );
            if (abs) {
                return { start, end, state: 'absence' as const, absence: abs };
            }

            const appt = schedule.appointments.find(a =>
                a.status !== 'CANCELLED' &&
                isOverlapping(start, end, new Date(a.start), new Date(a.end))
            );

            if (appt) {
                if (appt.status === 'RESERVED') {
                    return { start, end, state: 'pending' as const, appointment: appt };
                }

                return { start, end, state: 'booked' as const, appointment: appt };
            }

            return { start, end, state: 'free' as const };
        })
    );

    return { days, rows, matrix };
}