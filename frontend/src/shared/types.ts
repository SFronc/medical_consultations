export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export interface AuthUser {
    id: string;
    email: string;
    nickname: string;
    roles: Role[];
    isBanned: boolean;
    doctorId?: string;
}

export type AuthPersistence = 'memory' | 'session' | 'local';
export type DataSource = 'rest' | 'firebase' | 'local';

export interface DoctorSummary {
    id: string;
    fullName: string;
    nickname?: string;
    specializations: string[];
    slotMinutes: number;
    ratingAvg: number | null;
    ratingCount: number;
}

export interface AvailabilityRule {
    id?: string;
    _id?: string;
    doctorId?: string;
    kind: 'CYCLIC' | 'ONCE';
    startDate: string;
    endDate: string;
    weekdays: number[];
    date?: string;
    timeRanges: Array<{ startMinutes: number; endMinutes: number }>;
    createdAt?: string;
    updatedAt?: string;
}

export interface Absence {
    id: string;
    start: string;
    end: string;
    reason?: string;
}

export type AppointmentStatus = 'RESERVED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'BUSY';

export interface AppointmentPatientInfo {
    fullName: string;
    sex: 'M' | 'F' | 'X';
    age: number;
}

export interface AppointmentDocument {
    name: string;
    url: string;
}

export interface AppointmentScheduleItem {
    id: string;
    start: string;
    end: string;
    type: string;
    status: AppointmentStatus;
    patient?: AppointmentPatientInfo;
    notes?: string;
    documents?: AppointmentDocument[];
    patientId?: string;
}

export interface DoctorSchedule {
    doctor: {
        id: string;
        fullName: string;
        specializations: string[];
        slotMinutes: number;
    };
    from: string;
    to: string;
    availability: AvailabilityRule[];
    absences: Absence[];
    appointments: AppointmentScheduleItem[];
    dayCounts: Record<string, number>;
}

export interface AppointmentListItem {
    id: string;
    doctorId: string;
    doctorName: string;
    start: string;
    end: string;
    type: string;
    status: AppointmentStatus;
}

export interface ReviewItem {
    id: string;
    rating: number;
    comment: string;
    appointmentId: string;
    patientId: string;
    reply: { text: string; repliedAt: string } | null;
    createdAt: string;
    deletedAt?: string;
    doctorId?: string;
    patientNickname?: string;
}

export interface DashboardDoctor {
    current: AppointmentScheduleItem | null;
    next: AppointmentScheduleItem | null;
    today: AppointmentScheduleItem[];
}

export interface AdminUserRow {
    id: string;
    email: string;
    nickname: string;
    roles: Role[];
    isBanned: boolean;
    createdAt: string;
}