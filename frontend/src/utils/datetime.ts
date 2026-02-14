import { addMinutes, format, startOfWeek, addDays, isSameDay, parseISO, startOfDay, endOfDay } from 'date-fns';

export function weekStart(d: Date): Date {
    return startOfWeek(d, { weekStartsOn: 1 });
}

export function isoDay(d: Date): string {
    return format(d, 'yyyy-MM-dd');
}

export function fmtTime(d: Date): string {
    return format(d, 'HH:mm');
}

export function fmtDate(d: Date): string {
    return format(d, 'dd.MM.yyyy');
}

export function addM(d: Date, minutes: number): Date {
    return addMinutes(d, minutes);
}

export function daysOfWeek(weekStartDate: Date): Date[] {
    return Array.from({ length: 7 }).map((_, i) => addDays(weekStartDate, i));
}

export function dayBoundsISO(day: Date) {
    const s = startOfDay(day).toISOString();
    const e = endOfDay(day).toISOString();
    return { s, e };
}

export function isBetween(t: Date, start: Date, end: Date) {
    return t.getTime() >= start.getTime() && t.getTime() < end.getTime();
}

export function isoToDate(iso: string): Date {
    return parseISO(iso);
}

export function sameDay(a: Date, b: Date): boolean {
    return isSameDay(a, b);
}