export const APPOINTMENT_TYPES = [
    'Pierwsza wizyta',
    'Wizyta kontrolna',
    'Konsultacja',
    'Teleporada',
    'Wyniki badań / interpretacja'
] as const;

export type AppointmentType = typeof APPOINTMENT_TYPES[number];