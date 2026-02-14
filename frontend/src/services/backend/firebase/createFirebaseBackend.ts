import type { Backend } from '../backend';
import type {
    AdminUserRow,
    AppointmentListItem,
    AuthPersistence,
    AuthUser,
    DashboardDoctor,
    DoctorSchedule,
    DoctorSummary,
    ReviewItem,
    Role
} from '../../../shared/types';

import { initializeApp, getApps } from 'firebase/app';
import {
    getAuth,
    onIdTokenChanged,
    signInWithEmailAndPassword,
    signOut,
    createUserWithEmailAndPassword,
    updateProfile,
    getIdTokenResult,
} from 'firebase/auth';
import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    orderBy,
    limit,
    setDoc,
    updateDoc,
    serverTimestamp,
    Timestamp,
    getFirestore,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getStorage, ref as sref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { firebaseConfig } from './firebaseConfig';

function init() {
    if (getApps().length === 0) initializeApp(firebaseConfig);
    const auth = getAuth();
    const db = getFirestore();
    const functions = getFunctions();
    const storage = getStorage();
    return { auth, db, functions, storage };
}

function toIso(x: any): string {
    if (!x) return new Date(0).toISOString();
    if (typeof x === 'string') return x;
    if (x instanceof Date) return x.toISOString();
    if (x instanceof Timestamp) return x.toDate().toISOString();
    return new Date(x).toISOString();
}

async function getClaimsRoles(auth: ReturnType<typeof getAuth>): Promise<Role[]> {
    const u = auth.currentUser;
    if (!u) return [];
    const r = await getIdTokenResult(u, true);
    const roles = (r.claims.roles as any) ?? (r.claims.role as any);
    if (Array.isArray(roles)) return roles.filter(Boolean) as Role[];
    if (typeof roles === 'string') return [roles as Role];
    return [];
}

async function readUserDoc(db: ReturnType<typeof getFirestore>, uid: string) {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as any) : null;
}

async function buildAuthUser(auth: ReturnType<typeof getAuth>, db: ReturnType<typeof getFirestore>): Promise<AuthUser> {
    const u = auth.currentUser;
    if (!u) throw new Error('Not authenticated');
    const rolesFromClaims = await getClaimsRoles(auth);
    const userDoc = await readUserDoc(db, u.uid);

    const roles = rolesFromClaims.length ? rolesFromClaims : (userDoc?.roles ?? ['PATIENT']);
    return {
        id: u.uid,
        email: u.email ?? '',
        nickname: userDoc?.nickname ?? u.displayName ?? '',
        roles,
        isBanned: !!userDoc?.isBanned,
        doctorId: userDoc?.doctorId,
    };
}

export function createFirebaseBackend(_opts: {
    baseUrl: string;
    getToken: () => string | null;
    setAuth: (token: string | null, user: AuthUser | null) => void;
    onLogout: () => void;
}): Backend {
    const { auth, db, functions, storage } = init();

    onIdTokenChanged(auth, async (u) => {
        if (!u) {
            _opts.setAuth(null, null);
            return;
        }
        const token = await u.getIdToken();
        const me = await buildAuthUser(auth, db);
        _opts.setAuth(token, me);
    });

    const call = <T, A = any>(name: string) => httpsCallable<A, T>(functions, name);

    return {
        name: 'firebase',
        config: {
            get: async () => {
                const snap = await getDoc(doc(db, 'config', 'app'));
                const p = (snap.exists() ? (snap.data() as any).authPersistence : undefined) as AuthPersistence | undefined;
                return { authPersistence: p ?? 'session' };
            },
            set: async (p) => {
                await setDoc(doc(db, 'config', 'app'), { authPersistence: p, updatedAt: serverTimestamp() }, { merge: true });
                return { authPersistence: p };
            },
        },
        auth: {
            registerPatient: async (email, password, nickname) => {
                const cred = await createUserWithEmailAndPassword(auth, email, password);
                await updateProfile(cred.user, { displayName: nickname });
                await setDoc(
                    doc(db, 'users', cred.user.uid),
                    { email, nickname, roles: ['PATIENT'], isBanned: false, createdAt: serverTimestamp() },
                    { merge: true }
                );
            },
            login: async (email, password) => {
                const cred = await signInWithEmailAndPassword(auth, email, password);
                const token = await cred.user.getIdToken();
                const me = await buildAuthUser(auth, db);
                return { accessToken: token, user: me };
            },
            logout: async () => {
                await signOut(auth);
            },
            me: async () => {
                return buildAuthUser(auth, db);
            },
        },
        doctors: {
            list: async (params) => {
                const base = collection(db, 'doctors');
                let qRef: any = query(base);
                if (params?.specialization) qRef = query(base, where('specializations', 'array-contains', params.specialization));
                if (params?.sort === 'rating') qRef = query(qRef, orderBy('ratingAvg', 'desc'));
                else qRef = query(qRef, orderBy('fullName', 'asc'));
                qRef = query(qRef, limit(200));
                const snap = await getDocs(qRef);
                let list = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as any[];
                if (params?.q) {
                    const qTxt = params.q.toLowerCase();
                    list = list.filter(d => String(d.fullName ?? '').toLowerCase().includes(qTxt));
                }
                return list.map(d => ({
                    id: d.id,
                    fullName: d.fullName,
                    specializations: d.specializations ?? [],
                    slotMinutes: d.slotMinutes ?? 30,
                    ratingAvg: d.ratingAvg ?? null,
                    ratingCount: d.ratingCount ?? 0,
                })) as DoctorSummary[];
            },
            get: async (id) => {
                const snap = await getDoc(doc(db, 'doctors', id));
                if (!snap.exists()) throw new Error('Doctor not found');
                const d = snap.data() as any;
                return {
                    id: snap.id,
                    fullName: d.fullName,
                    specializations: d.specializations ?? [],
                    slotMinutes: d.slotMinutes ?? 30,
                    ratingAvg: d.ratingAvg ?? null,
                    ratingCount: d.ratingCount ?? 0,
                } as DoctorSummary;
            },
            schedule: async (id, from, to) => {
                const fn = call<DoctorSchedule, { doctorId: string; from: string; to: string }>('getDoctorSchedule');
                const r = await fn({ doctorId: id, from, to });
                return r.data;
            },
        },
        appointments: {
            reserve: async (payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                const fn = call<{ id: string }, any>('reserveAppointment');
                const r = await fn(payload);
                return r.data.id;
            },
            confirm: async (appointmentId) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const fn = call<{ ok: true }, { appointmentId: string }>('confirmAppointment');
                await fn({ appointmentId });
            },
            cancel: async (appointmentId) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const fn = call<{ ok: true }, { appointmentId: string }>('cancelAppointment');
                await fn({ appointmentId });
            },
            myList: async (status) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                let qRef: any = query(collection(db, 'appointments'), where('patientId', '==', u.uid), orderBy('startMs', 'desc'), limit(300));
                if (status) qRef = query(collection(db, 'appointments'), where('patientId', '==', u.uid), where('status', '==', status), orderBy('startMs', 'desc'), limit(300));
                const snap = await getDocs(qRef);
                const docs = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));

                const doctorIds = Array.from(new Set(docs.map(d => d.doctorId)));
                const doctorNameMap: Record<string, string> = {};
                await Promise.all(doctorIds.map(async (docId) => {
                    const ds = await getDoc(doc(db, 'doctors', docId));
                    if (ds.exists()) doctorNameMap[docId] = (ds.data() as any).fullName ?? docId;
                }));

                return docs.map((a: any) => ({
                    id: a.id,
                    doctorId: a.doctorId,
                    doctorName: doctorNameMap[a.doctorId] ?? a.doctorId,
                    start: new Date(a.startMs).toISOString(),
                    end: new Date(a.endMs).toISOString(),
                    type: a.type ?? 'Konsultacja',
                    status: a.status,
                })) as AppointmentListItem[];
            },
        },
        doctor: {
            dashboard: async () => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');

                const now = Date.now();
                const startOfDay = new Date();
                startOfDay.setHours(0, 0, 0, 0);
                const endOfDay = new Date();
                endOfDay.setHours(23, 59, 59, 999);

                const qToday = query(
                    collection(db, 'appointments'),
                    where('doctorId', '==', doctorId),
                    where('startMs', '>=', startOfDay.getTime()),
                    where('startMs', '<=', endOfDay.getTime()),
                    orderBy('startMs', 'asc'),
                    limit(200),
                );
                const snap = await getDocs(qToday);
                const list = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as any[];

                const mapped = list.map((a) => ({
                    id: a.id,
                    start: new Date(a.startMs).toISOString(),
                    end: new Date(a.endMs).toISOString(),
                    type: a.type ?? 'Konsultacja',
                    status: a.status,
                    patient: a.patient ?? undefined,
                    notes: a.notes ?? undefined,
                    documents: a.documents ?? undefined,
                    patientId: a.patientId ?? undefined,
                }));

                const current = mapped.find(a => a.status !== 'CANCELLED' && new Date(a.start).getTime() <= now && new Date(a.end).getTime() >= now) ?? null;
                const next = mapped.find(a => a.status !== 'CANCELLED' && new Date(a.start).getTime() > now) ?? null;

                return { current, next, today: mapped } as DashboardDoctor;
            },
            updateSettings: async (payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');

                await updateDoc(doc(db, 'doctors', doctorId), {
                    ...(payload.fullName ? { fullName: payload.fullName } : {}),
                    ...(payload.specializations ? { specializations: payload.specializations } : {}),
                    ...(payload.slotMinutes ? { slotMinutes: payload.slotMinutes } : {}),
                    updatedAt: serverTimestamp(),
                });
            },
            availabilityList: async () => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                const snap = await getDocs(collection(db, 'doctors', doctorId, 'availability'));
                return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).filter(x => !x.deletedAt);
            },
            availabilityCreate: async (payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                const id = `${Date.now()}`;
                await setDoc(doc(db, 'doctors', doctorId, 'availability', id), { ...payload, createdAt: serverTimestamp() });
                return id;
            },
            availabilityUpdate: async (id, payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                await updateDoc(doc(db, 'doctors', doctorId, 'availability', id), { ...payload, updatedAt: serverTimestamp() });
            },
            availabilityDelete: async (id) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                await updateDoc(doc(db, 'doctors', doctorId, 'availability', id), { deletedAt: serverTimestamp() });
            },
            absencesList: async () => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                const snap = await getDocs(collection(db, 'doctors', doctorId, 'absences'));
                return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).filter(x => !x.deletedAt);
            },
            absencesCreate: async (payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                const fn = call<{ id: string; cancelled: string[] }, any>('createAbsence');
                const r = await fn(payload);
                return r.data;
            },
            absencesDelete: async (id) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const userDoc = await readUserDoc(db, u.uid);
                const doctorId = userDoc?.doctorId;
                if (!doctorId) throw new Error('No doctor profile');
                await updateDoc(doc(db, 'doctors', doctorId, 'absences', id), { deletedAt: serverTimestamp() });
            },
        },
        reviews: {
            listByDoctor: async (doctorId) => {
                const qRef = query(collection(db, 'reviews'), where('doctorId', '==', doctorId), orderBy('createdAt', 'desc'), limit(200));
                const snap = await getDocs(qRef);
                return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).map((r: any) => ({
                    id: r.id,
                    rating: r.rating,
                    comment: r.comment,
                    appointmentId: r.appointmentId,
                    patientId: r.patientId,
                    reply: r.reply ? { text: r.reply.text, repliedAt: toIso(r.reply.repliedAt) } : null,
                    createdAt: toIso(r.createdAt),
                    deletedAt: r.deletedAt ? toIso(r.deletedAt) : undefined,
                })) as ReviewItem[];
            },
            create: async (doctorId, payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                try {
                    const fn = call<{ id: string }, any>('createReview');
                    const r = await fn({ doctorId, ...payload });
                    return r.data.id;
                } catch {
                    const id = `${doctorId}_${payload.appointmentId}_${u.uid}`;
                    await setDoc(doc(db, 'reviews', id), {
                        doctorId,
                        patientId: u.uid,
                        appointmentId: payload.appointmentId,
                        rating: payload.rating,
                        comment: payload.comment,
                        createdAt: serverTimestamp(),
                        reply: null,
                    });
                    return id;
                }
            },
            reply: async (reviewId, text) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                try {
                    const fn = call<{ ok: true }, { reviewId: string; text: string }>('replyReview');
                    await fn({ reviewId, text });
                } catch {
                    await updateDoc(doc(db, 'reviews', reviewId), { reply: { text, repliedAt: serverTimestamp() } });
                }
            },
            adminDelete: async (reviewId) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                try {
                    const fn = call<{ ok: true }, { reviewId: string }>('deleteReview');
                    await fn({ reviewId });
                } catch {
                    await updateDoc(doc(db, 'reviews', reviewId), { deletedAt: serverTimestamp() });
                }
            },
        },
        admin: {
            users: async () => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                try {
                    const fn = call<{ users: AdminUserRow[] }, {}>('adminListUsers');
                    const r = await fn({});
                    return r.data.users;
                } catch {
                    const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(200)));
                    return snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })).map((x: any) => ({
                        id: x.id,
                        email: x.email ?? '',
                        nickname: x.nickname ?? '',
                        roles: x.roles ?? [],
                        isBanned: !!x.isBanned,
                        createdAt: toIso(x.createdAt),
                    })) as AdminUserRow[];
                }
            },
            ban: async (userId, isBanned) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');

                try {
                    const fn = call<{ ok: true }, { userId: string; isBanned: boolean }>('adminSetBan');
                    await fn({ userId, isBanned });
                } catch {
                    await updateDoc(doc(db, 'users', userId), { isBanned, updatedAt: serverTimestamp() });
                }
            },
            createDoctor: async (payload) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const fn = call<{ userId: string; doctorId: string }, any>('adminCreateDoctor');
                const r = await fn(payload);
                return r.data;
            },
        },
        files: {
            upload: async (file) => {
                const u = auth.currentUser;
                if (!u) throw new Error('Not authenticated');
                const path = `uploads/temp/${u.uid}/${Date.now()}_${file.name}`;
                const r = sref(storage, path);
                await uploadBytes(r, file);
                const url = await getDownloadURL(r);
                return { url, name: file.name };
            },
        },
    };
}