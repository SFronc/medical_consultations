import type { Backend } from '../backend';
import type { AuthUser, DoctorSummary, DoctorSchedule, AppointmentListItem, ReviewItem, DashboardDoctor } from '../../../shared/types';

const demoDoctors: DoctorSummary[] = [
    { id: 'local-doc-1', fullName: 'Dr Anna Kowalska', nickname: 'Anna', specializations: ['Interna', 'Kardiologia'], slotMinutes: 30, ratingAvg: 4.7, ratingCount: 12 },
    { id: 'local-doc-2', fullName: 'Dr Jan Nowak', nickname: 'Jan', specializations: ['Dermatologia'], slotMinutes: 20, ratingAvg: 4.2, ratingCount: 7 },
];

export function createLocalBackend(): Backend {
    let currentUser: AuthUser | null = null;
    const myAppointments: AppointmentListItem[] = [];

    return {
        name: 'local',
        auth: {
            registerPatient: async () => {
            },
            login: async (email) => {
                currentUser = { id: 'local-user', email, nickname: 'Local', roles: ['PATIENT'], isBanned: false };
                return { accessToken: 'local', user: currentUser };
            },
            logout: async () => { currentUser = null; },
            me: async () => {
                if (!currentUser) throw new Error('Not logged in');
                return currentUser;
            }
        },
        doctors: {
            list: async () => demoDoctors,
            get: async (id) => {
                const d = demoDoctors.find(x => x.id === id);
                if (!d) throw new Error('Not found');
                return d;
            },
            schedule: async (id, from, to) => {
                const d = demoDoctors.find(x => x.id === id);
                if (!d) throw new Error('Not found');
                return {
                    doctor: { id: d.id, fullName: d.fullName, specializations: d.specializations, slotMinutes: d.slotMinutes },
                    from,
                    to,
                    availability: [],
                    absences: [],
                    appointments: [],
                    dayCounts: {},
                } as DoctorSchedule;
            }
        },
        appointments: {
            reserve: async () => { throw new Error('Not implemented in local backend'); },
            confirm: async () => { },
            cancel: async () => { },
            myList: async () => myAppointments,
        },
        doctor: {
            dashboard: async () => ({ current: null, next: null, today: [] } as DashboardDoctor),
            updateSettings: async () => { },
            availabilityList: async () => [],
            availabilityCreate: async () => 'x',
            availabilityUpdate: async () => { },
            availabilityDelete: async () => { },
            absencesList: async () => [],
            absencesCreate: async () => ({ id: 'x', cancelled: [] }),
            absencesDelete: async () => { },
        },
        reviews: {
            listByDoctor: async () => [] as ReviewItem[],
            create: async () => 'x',
            reply: async () => { },
            adminDelete: async () => { },
        },
        admin: {
            users: async () => [],
            ban: async () => { },
            createDoctor: async () => ({ userId: 'x', doctorId: 'y' }),
        },
        files: {
            upload: async () => ({ url: '', name: '' }),
        }
    };
}