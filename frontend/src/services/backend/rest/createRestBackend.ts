import type { Backend } from '../backend';
import type { AuthPersistence, AuthUser, DoctorSchedule, DoctorSummary, AppointmentListItem, ReviewItem, DashboardDoctor } from '../../../shared/types';
import { createApiClient } from '../../apiClient';

export function createRestBackend(opts: {
    baseUrl: string;
    getToken: () => string | null;
    setAuth: (token: string | null, user: AuthUser | null) => void;
    onLogout: () => void;
}): Backend {
    const api = createApiClient({ baseUrl: opts.baseUrl, getToken: opts.getToken, setAuth: opts.setAuth, onLogout: opts.onLogout });

    return {
        name: 'rest',
        config: {
            get: () => api.request<{ authPersistence: AuthPersistence }>('GET', '/config'),
            set: (p) => api.request<{ authPersistence: AuthPersistence }>('PUT', '/config', { authPersistence: p }),
        },
        auth: {
            registerPatient: async (email, password, nickname) => {
                await api.request('POST', '/auth/register', { email, password, nickname });
            },
            login: async (email, password) => {
                return api.request<{ accessToken: string; user: AuthUser }>('POST', '/auth/login', { email, password });
            },
            logout: async () => {
                await api.request('POST', '/auth/logout', undefined);
            },
            me: () => api.request<AuthUser>('GET', '/auth/me'),
        },
        doctors: {
            list: (params) => {
                const q = new URLSearchParams();
                if (params?.specialization) q.set('specialization', params.specialization);
                if (params?.q) q.set('q', params.q);
                if (params?.sort) q.set('sort', params.sort);
                return api.request<DoctorSummary[]>('GET', `/doctors?${q.toString()}`);
            },
            get: (id) => api.request<DoctorSummary>('GET', `/doctors/${id}`),
            schedule: (id, from, to) => {
                const q = new URLSearchParams({ from, to });
                return api.request<DoctorSchedule>('GET', `/doctors/${id}/schedule?${q.toString()}`);
            }
        },
        appointments: {
            reserve: async (payload) => {
                const r = await api.request<{ id: string }>('POST', '/appointments/reserve', payload);
                return r.id;
            },
            hide: (appointmentId) => api.request('POST', `/appointments/${appointmentId}/hide`, {}),
            confirm: (appointmentId) => api.request('POST', `/appointments/${appointmentId}/confirm`, {}),
            cancel: (appointmentId) => api.request('POST', `/appointments/${appointmentId}/cancel`, {}),
            myList: (status) => {
                const q = status ? `?status=${encodeURIComponent(status)}` : '';
                return api.request<AppointmentListItem[]>('GET', `/appointments/me${q}`);
            },
        },
        doctor: {
            dashboard: () => api.request<DashboardDoctor>('GET', '/doctor/me/dashboard'),
            updateSettings: (payload) => api.request('PUT', '/doctor/me/settings', payload),
            availabilityList: () => api.request<any[]>('GET', '/doctor/me/availability'),
            availabilityCreate: async (payload) => {
                const r = await api.request<{ id: string }>('POST', '/doctor/me/availability', payload);
                return r.id;
            },
            availabilityUpdate: (id, payload) => api.request('PUT', `/doctor/me/availability/${id}`, payload),
            availabilityDelete: (id) => api.request('DELETE', `/doctor/me/availability/${id}`),
            absencesList: () => api.request<any[]>('GET', '/doctor/me/absences'),
            absencesCreate: (payload) => api.request<{ id: string; cancelled: string[] }>('POST', '/doctor/me/absences', payload),
            absencesDelete: (id) => api.request('DELETE', `/doctor/me/absences/${id}`),
        },
        reviews: {
            listByDoctor: (doctorId) => api.request<ReviewItem[]>('GET', `/reviews/doctor/${doctorId}`),
            myList: () => api.request<ReviewItem[]>('GET', '/reviews/me'),
            update: (reviewId, payload) => api.request('PUT', `/reviews/${reviewId}`, payload),
            create: async (doctorId, payload) => {
                const r = await api.request<{ id: string }>('POST', `/reviews/doctor/${doctorId}`, payload);
                return r.id;
            },
            reply: (reviewId, text) => api.request('POST', `/reviews/${reviewId}/reply`, { text }),
            adminDelete: (reviewId) => api.request('DELETE', `/reviews/${reviewId}`),
        },
        admin: {
            users: () => api.request<any[]>('GET', '/admin/users'),
            ban: (userId, isBanned) => api.request('PATCH', `/admin/users/${userId}/ban`, { isBanned }),
            createDoctor: (payload) => api.request<{ userId: string; doctorId: string }>('POST', '/admin/doctors', payload),
        },
        files: {
            upload: (file) => api.uploadFile(file),
        }
    };
}