import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Paper,
    Stack,
    Tab,
    Tabs,
    TextField,
    Typography
} from '@mui/material';
import { useAuth } from '../auth/useAuth';
import type { AdminUserRow, AuthPersistence, DataSource, ReviewItem } from '../shared/types';
import { getAuthPersistence, getDataSource, setAuthPersistence, setDataSource } from '../shared/settings';

function commaList(s: string) {
    return s.split(',').map(x => x.trim()).filter(Boolean);
}

export function AdminPage() {
    const { backend, user, persistence, setPersistence } = useAuth();
    const [tab, setTab] = useState(0);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
    const [loading, setLoading] = useState(false);

    const [dataSource, setDataSourceLocal] = useState<DataSource>(getDataSource());
    const [persistLocal, setPersistLocal] = useState<AuthPersistence>(getAuthPersistence());
    const [persistServer, setPersistServer] = useState<AuthPersistence | null>(null);

    const [users, setUsers] = useState<AdminUserRow[]>([]);
    const [userQuery, setUserQuery] = useState('');

    const [dEmail, setDEmail] = useState('');
    const [dPass, setDPass] = useState('Doctor123!');
    const [dNick, setDNick] = useState('');
    const [dFull, setDFull] = useState('');
    const [dSpec, setDSpec] = useState('kardiologia');
    const [dSlot, setDSlot] = useState(30);

    const [reviewDoctorId, setReviewDoctorId] = useState('');
    const [reviews, setReviews] = useState<ReviewItem[]>([]);

    const filteredUsers = useMemo(() => {
        const q = userQuery.trim().toLowerCase();
        if (!q) return users;
        return users.filter(u =>
            u.email.toLowerCase().includes(q) ||
            u.nickname.toLowerCase().includes(q) ||
            u.id.toLowerCase().includes(q) ||
            u.roles.join(',').toLowerCase().includes(q)
        );
    }, [users, userQuery]);

    const isAdmin = !!user?.roles.includes('ADMIN');

    async function loadUsers() {
        setLoading(true);
        setMsg(null);
        try {
            const list = await backend.admin.users();
            setUsers(list as any);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać użytkowników' });
        } finally {
            setLoading(false);
        }
    }

    async function loadServerConfig() {
        try {
            if (!backend.config) {
                setPersistServer(null);
                return;
            }
            const cfg = await backend.config.get();
            setPersistServer(cfg.authPersistence);
        } catch {
            setPersistServer(null);
        }
    }

    useEffect(() => {
        if (isAdmin) {
            void loadUsers();
            void loadServerConfig();
        }
    }, [backend, isAdmin]);

    async function toggleBan(u: AdminUserRow) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.admin.ban(u.id, !u.isBanned);
            setMsg({ type: 'success', text: `Zmieniono ban użytkownika: ${u.email}` });
            await loadUsers();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się zmienić bana' });
        } finally {
            setLoading(false);
        }
    }

    async function createDoctor() {
        setLoading(true);
        setMsg(null);
        try {
            const r = await backend.admin.createDoctor({
                email: dEmail.trim(),
                password: dPass,
                nickname: dNick.trim(),
                fullName: dFull.trim(),
                specializations: commaList(dSpec),
                slotMinutes: dSlot,
            });
            setMsg({ type: 'success', text: `Utworzono lekarza. userId=${r.userId}, doctorId=${r.doctorId}` });
            setDEmail('');
            setDNick('');
            setDFull('');
            await loadUsers();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się utworzyć lekarza' });
        } finally {
            setLoading(false);
        }
    }

    async function saveSettings() {
        setLoading(true);
        setMsg(null);
        try {
            setDataSource(dataSource);

            setAuthPersistence(persistLocal);
            await setPersistence(persistLocal);

            if (backend.config) {
                await backend.config.set(persistLocal);
                await loadServerConfig();
            }

            setMsg({ type: 'success', text: 'Ustawienia zapisane. Jeśli zmieniłeś źródło danych, przeładuj aplikację.' });
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się zapisać ustawień' });
        } finally {
            setLoading(false);
        }
    }

    async function loadReviews() {
        if (!reviewDoctorId.trim()) return;
        setLoading(true);
        setMsg(null);
        try {
            const r = await backend.reviews.listByDoctor(reviewDoctorId.trim());
            setReviews(r);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać opinii' });
        } finally {
            setLoading(false);
        }
    }

    async function deleteReview(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.reviews.adminDelete(id);
            setMsg({ type: 'success', text: 'Usunięto opinię' });
            await loadReviews();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się usunąć opinii' });
        } finally {
            setLoading(false);
        }
    }

    if (!isAdmin) return <Alert severity="warning">Ta strona jest dostępna tylko dla admina.</Alert>;

    return (
        <Box>
            <Typography variant="h5" gutterBottom>Panel administratora</Typography>
            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <Paper sx={{ mb: 2 }}>
                <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
                    <Tab label="Ustawienia" />
                    <Tab label="Użytkownicy" />
                    <Tab label="Dodaj lekarza" />
                    <Tab label="Opinie" />
                </Tabs>
            </Paper>

            {tab === 0 && (
                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Ustawienia aplikacji</Typography>

                    <Stack spacing={2}>
                        <TextField
                            label="Źródło danych (frontend)"
                            select
                            SelectProps={{ native: true }}
                            value={dataSource}
                            onChange={(e) => setDataSourceLocal(e.target.value as any)}
                            sx={{ maxWidth: 360 }}
                            helperText="Zmiana źródła danych wymaga przeładowania aplikacji."
                        >
                            <option value="rest">REST (MongoDB Atlas)</option>
                            <option value="firebase">Firebase (RBAC)</option>
                            <option value="local">Local JSON</option>
                        </TextField>

                        <TextField
                            label="Persystencja sesji"
                            select
                            SelectProps={{ native: true }}
                            value={persistLocal}
                            onChange={(e) => setPersistLocal(e.target.value as any)}
                            sx={{ maxWidth: 360 }}
                            helperText={`Aktualnie w tej przeglądarce: ${persistence}. Serwer (REST): ${persistServer ?? 'n/d'}.`}
                        >
                            <option value="memory">Memory (do czasu odświeżenia)</option>
                            <option value="session">SessionStorage</option>
                            <option value="local">LocalStorage</option>
                        </TextField>

                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="flex-end">
                            <Button variant="contained" onClick={() => void saveSettings()} disabled={loading}>Zapisz</Button>
                            <Button variant="outlined" onClick={() => window.location.reload()} disabled={loading}>Przeładuj</Button>
                        </Stack>

                        {!backend.config && (
                            <Alert severity="info">
                                Ten backend nie udostępnia konfiguracji persystencji po stronie serwera. Ustawienie dotyczy wyłącznie frontendu.
                            </Alert>
                        )}
                    </Stack>
                </Paper>
            )}

            {tab === 1 && (
                <Paper sx={{ p: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
                        <Typography variant="h6">Użytkownicy</Typography>
                        <Stack direction="row" spacing={1}>
                            <TextField label="Szukaj" value={userQuery} onChange={(e) => setUserQuery(e.target.value)} size="small" />
                            <Button variant="outlined" onClick={() => void loadUsers()} disabled={loading}>Odśwież</Button>
                        </Stack>
                    </Stack>

                    {filteredUsers.length === 0 ? (
                        <Alert severity="info">Brak wyników.</Alert>
                    ) : (
                        <Stack spacing={1}>
                            {filteredUsers.map((u) => (
                                <Paper key={u.id} variant="outlined" sx={{ p: 1.5 }}>
                                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
                                        <Box>
                                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{u.nickname} ({u.email})</Typography>
                                            <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                                roles: {u.roles.join(', ')} | banned: {String(u.isBanned)} | id: {u.id}
                                            </Typography>
                                        </Box>
                                        <Button
                                            color={u.isBanned ? 'success' : 'error'}
                                            variant="outlined"
                                            onClick={() => void toggleBan(u)}
                                            disabled={loading}
                                        >
                                            {u.isBanned ? 'Odbanuj' : 'Banuj'}
                                        </Button>
                                    </Stack>
                                </Paper>
                            ))}
                        </Stack>
                    )}
                </Paper>
            )}

            {tab === 2 && (
                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Tworzenie konta lekarza</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85, mb: 2 }}>
                        Tylko admin może tworzyć lekarzy. W REST powstaje konto użytkownika (roles=DOCTOR) i rekord lekarza.
                    </Typography>

                    <Stack spacing={2}>
                        <TextField label="Email" value={dEmail} onChange={(e) => setDEmail(e.target.value)} />
                        <TextField label="Hasło" value={dPass} onChange={(e) => setDPass(e.target.value)} />
                        <TextField label="Nickname (login label)" value={dNick} onChange={(e) => setDNick(e.target.value)} />
                        <TextField label="Imię i nazwisko (publiczne)" value={dFull} onChange={(e) => setDFull(e.target.value)} />
                        <TextField label="Specjalizacje (comma-separated)" value={dSpec} onChange={(e) => setDSpec(e.target.value)} />
                        <TextField
                            label="Długość slotu (min)"
                            type="number"
                            value={dSlot}
                            onChange={(e) => setDSlot(Math.max(5, Math.min(180, Number(e.target.value))))}
                            sx={{ maxWidth: 240 }}
                        />
                        <Stack direction="row" justifyContent="flex-end" spacing={1}>
                            <Button variant="contained" onClick={() => void createDoctor()} disabled={loading}>Utwórz</Button>
                        </Stack>
                    </Stack>
                </Paper>
            )}

            {tab === 3 && (
                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Moderacja opinii</Typography>
                    <Stack spacing={2}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
                            <TextField
                                label="doctorId"
                                value={reviewDoctorId}
                                onChange={(e) => setReviewDoctorId(e.target.value)}
                                sx={{ flexGrow: 1 }}
                            />
                            <Button variant="outlined" onClick={() => void loadReviews()} disabled={loading}>Pobierz</Button>
                        </Stack>

                        {reviews.length === 0 ? (
                            <Alert severity="info">Brak opinii do wyświetlenia.</Alert>
                        ) : (
                            <Stack spacing={1}>
                                {reviews.map((r) => (
                                    <Paper key={r.id} variant="outlined" sx={{ p: 1.5 }}>
                                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                                            Ocena: {r.rating}/5 | id: {r.id}
                                        </Typography>
                                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{r.comment}</Typography>
                                        {r.reply && <Alert severity="success" sx={{ mt: 1 }}>Odpowiedź: {r.reply.text}</Alert>}
                                        {r.deletedAt && <Alert severity="warning" sx={{ mt: 1 }}>Usunięto: {new Date(r.deletedAt).toLocaleString()}</Alert>}
                                        <Stack direction="row" justifyContent="flex-end" sx={{ mt: 1 }}>
                                            <Button color="error" variant="outlined" size="small" onClick={() => void deleteReview(r.id)} disabled={loading || !!r.deletedAt}>
                                                Usuń
                                            </Button>
                                        </Stack>
                                    </Paper>
                                ))}
                            </Stack>
                        )}
                    </Stack>
                </Paper>
            )}
        </Box>
    );
}