export type ScheduleChangedEvent = { type: 'schedule_changed'; doctorId: string; changedAt: string; reason?: string };
export type AppointmentCancelledEvent = { type: 'appointment_cancelled'; appointmentId: string; doctorId: string; changedAt: string; reason?: string };

export type AppEvent = ScheduleChangedEvent | AppointmentCancelledEvent;

const EVENT_NAME = 'konsultacje:event';

export function emitAppEvent(evt: AppEvent) {
    window.dispatchEvent(new CustomEvent<AppEvent>(EVENT_NAME, { detail: evt }));
}

export function onAppEvent(handler: (evt: AppEvent) => void) {
    const listener = (e: Event) => handler((e as CustomEvent<AppEvent>).detail);
    window.addEventListener(EVENT_NAME, listener);
    return () => window.removeEventListener(EVENT_NAME, listener);
}