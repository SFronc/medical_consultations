import type {
    AppointmentListItem,
    AuthPersistence,
    AuthUser,
    DashboardDoctor,
    DoctorSchedule,
    DoctorSummary,
    ReviewItem
} from '../../shared/types';

export interface Backend {
    name: string;
    config?: {
        get(): Promise<{ authPersistence: AuthPersistence }>;
        set(p: AuthPersistence): Promise<{ authPersistence: AuthPersistence }>;
    };
    auth: {
        registerPatient(email: string, password: string, nickname: string): Promise<void>;
        login(email: string, password: string): Promise<{ accessToken: string; user: AuthUser }>;
        logout(): Promise<void>;
        me(): Promise<AuthUser>;
    };
    doctors: {
        list(params?: { specialization?: string; q?: string; sort?: 'name' | 'rating' }): Promise<DoctorSummary[]>;
        get(id: string): Promise<DoctorSummary>;
        schedule(id: string, from: string, to: string): Promise<DoctorSchedule>;
    };
    appointments: {
        reserve(payload: any): Promise<string>;
        confirm(appointmentId: string): Promise<void>;
        cancel(appointmentId: string): Promise<void>;

        hide(appointmentId: string): Promise<void>;

        myList(status?: string): Promise<AppointmentListItem[]>;
    };
    doctor: {
        dashboard(): Promise<DashboardDoctor>;
        updateSettings(payload: any): Promise<void>;
        availabilityList(): Promise<any[]>;
        availabilityCreate(payload: any): Promise<string>;
        availabilityUpdate(id: string, payload: any): Promise<void>;
        availabilityDelete(id: string): Promise<void>;
        absencesList(): Promise<any[]>;
        absencesCreate(payload: any): Promise<{ id: string; cancelled: string[] }>;
        absencesDelete(id: string): Promise<void>;
    };
    reviews: {
        listByDoctor(doctorId: string): Promise<ReviewItem[]>;

        create(
            doctorId: string,
            payload: { appointmentId: string; rating: number; comment: string }
        ): Promise<string>;

        myList(): Promise<ReviewItem[]>;

        update(reviewId: string, payload: { rating: number; comment: string }): Promise<void>;

        reply(reviewId: string, text: string): Promise<void>;

        adminDelete(reviewId: string): Promise<void>;
    };
    admin: {
        users(): Promise<any[]>;
        ban(userId: string, isBanned: boolean): Promise<void>;
        createDoctor(payload: any): Promise<{ userId: string; doctorId: string }>;
    };
    files: {
        upload(file: File): Promise<{ url: string; name: string }>;
    };
}