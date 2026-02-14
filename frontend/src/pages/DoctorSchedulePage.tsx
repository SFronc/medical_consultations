import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { addDays, startOfWeek } from 'date-fns';
import { useParams } from 'react-router-dom';
import WeekCalendar from '../components/WeekCalendar';
import { useAuth } from '../auth/useAuth';
import type { DoctorSchedule, ReviewItem } from '../shared/types';
import { onAppEvent } from '../services/appEvents';

export function DoctorSchedulePage() {
    const { id } = useParams();
    const { backend, user } = useAuth();

    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [schedule, setSchedule] = useState<DoctorSchedule | null>(null);
    const [reviews, setReviews] = useState<ReviewItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const canReserve = !!user?.roles.includes('PATIENT');

    const isOwnerDoctor = !!(user?.roles.includes('DOCTOR') && user.doctorId && user.doctorId === id);
    const showPatientNames = isOwnerDoctor || !!user?.roles.includes('ADMIN');

    const range = useMemo(() => {
        const from = new Date(weekStart);
        from.setHours(0, 0, 0, 0);
        const to = addDays(from, 7);
        return { fromIso: from.toISOString(), toIso: to.toISOString() };
    }, [weekStart]);

    async function load() {
        if (!id) return;
        setLoading(true);
        setMsg(null);
        try {
            const s = await backend.doctors.schedule(id, range.fromIso, range.toIso);
            setSchedule(s);

            const r = await backend.reviews.listByDoctor(id);
            setReviews(r.filter((x) => !x.deletedAt));
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać danych' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, [backend, id, range.fromIso, range.toIso]);

    useEffect(() => {
        if (!id) return;
        return onAppEvent((evt) => {
            if (evt.type === 'schedule_changed' && evt.doctorId === id) void load();
            if (evt.type === 'appointment_cancelled' && evt.doctorId === id) void load();
        });
    }, [id, backend, range.fromIso, range.toIso]);

    if (!id) return <Alert severity="error">Brak identyfikatora lekarza.</Alert>;
    if (!schedule) {
        return (
            <Box>
                <Typography variant="h5" gutterBottom>
                    Harmonogram
                </Typography>
                {msg && (
                    <Alert severity={msg.type} sx={{ mb: 2 }}>
                        {msg.text}
                    </Alert>
                )}
                <Alert severity="info">Wczytywanie...</Alert>
            </Box>
        );
    }

    return (
        <Box>
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                alignItems={{ sm: 'center' }}
                justifyContent="space-between"
                spacing={2}
                sx={{ mb: 2 }}
            >
                <Box>
                    <Typography variant="h5">{schedule.doctor.fullName}</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85 }}>
                        Specjalizacje: {schedule.doctor.specializations.join(', ') || '—'} | Slot: {schedule.doctor.slotMinutes} min
                    </Typography>
                    {!isOwnerDoctor && !user?.roles.includes('ADMIN') && (
                        <Typography variant="caption" sx={{ opacity: 0.75 }}>
                            Uwaga: dane pacjentów są ukryte. Zobaczysz jedynie informację „Zajęte”.
                        </Typography>
                    )}
                </Box>

                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" onClick={() => setWeekStart(addDays(weekStart, -7))} disabled={loading}>
                        Poprzedni tydzień
                    </Button>
                    <Button
                        variant="outlined"
                        onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                        disabled={loading}
                    >
                        Bieżący
                    </Button>
                    <Button variant="outlined" onClick={() => setWeekStart(addDays(weekStart, 7))} disabled={loading}>
                        Następny tydzień
                    </Button>
                </Stack>
            </Stack>

            {msg && (
                <Alert severity={msg.type} sx={{ mb: 2 }}>
                    {msg.text}
                </Alert>
            )}

            <WeekCalendar
                schedule={schedule}
                weekStart={weekStart}
                hours={{ start: 8, end: 21 }}
                canReserve={canReserve}
                showPatientNames={showPatientNames}
                onUpload={(file) => backend.files.upload(file)}
                onReserve={
                    canReserve
                        ? async (payload) => {
                            const id2 = await backend.appointments.reserve(payload);
                            await load();
                            return id2;
                        }
                        : undefined
                }
                onCancelAppointment={
                    isOwnerDoctor || user?.roles.includes('ADMIN')
                        ? async (appointmentId) => {
                            await backend.appointments.cancel(appointmentId);
                            await load();
                        }
                        : undefined
                }
            />

            <Paper sx={{ p: 2, mt: 3 }}>
                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ sm: 'center' }}
                    spacing={2}
                    sx={{ mb: 1 }}
                >
                    <Typography variant="h6">Opinie</Typography>
                    <Button variant="outlined" onClick={() => void load()} disabled={loading}>
                        Odśwież
                    </Button>
                </Stack>

                {reviews.length === 0 ? (
                    <Alert severity="info">Brak opinii.</Alert>
                ) : (
                    <Stack spacing={1.5}>
                        {reviews.map((r) => (
                            <Paper key={r.id} variant="outlined" sx={{ p: 1.5 }}>
                                <Stack direction="row" justifyContent="space-between" alignItems="baseline">
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                                        {r.patientNickname ?? 'Pacjent'} • Ocena: {r.rating}/5
                                    </Typography>
                                    {r.createdAt && (
                                        <Typography variant="caption" sx={{ opacity: 0.75 }}>
                                            {new Date(r.createdAt).toLocaleString()}
                                        </Typography>
                                    )}
                                </Stack>

                                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                                    {r.comment}
                                </Typography>

                                {r.reply ? (
                                    <Alert severity="success" sx={{ mt: 1 }}>
                                        Odpowiedź lekarza: {r.reply.text}
                                    </Alert>
                                ) : isOwnerDoctor ? (
                                    <ReplyBox
                                        onSend={async (text) => {
                                            setLoading(true);
                                            setMsg(null);
                                            try {
                                                await backend.reviews.reply(r.id, text);
                                                await load();
                                            } catch (e: any) {
                                                setMsg({ type: 'error', text: e?.message ?? 'Nie udało się wysłać odpowiedzi' });
                                            } finally {
                                                setLoading(false);
                                            }
                                        }}
                                        disabled={loading}
                                    />
                                ) : null}

                                {user?.roles.includes('ADMIN') && (
                                    <Stack direction="row" justifyContent="flex-end" sx={{ mt: 1 }}>
                                        <Button
                                            color="error"
                                            variant="outlined"
                                            size="small"
                                            onClick={async () => {
                                                setLoading(true);
                                                setMsg(null);
                                                try {
                                                    await backend.reviews.adminDelete(r.id);
                                                    await load();
                                                } catch (e: any) {
                                                    setMsg({ type: 'error', text: e?.message ?? 'Nie udało się usunąć opinii' });
                                                } finally {
                                                    setLoading(false);
                                                }
                                            }}
                                            disabled={loading}
                                        >
                                            Usuń (admin)
                                        </Button>
                                    </Stack>
                                )}
                            </Paper>
                        ))}
                    </Stack>
                )}
            </Paper>
        </Box>
    );
}

function ReplyBox(props: { onSend: (text: string) => Promise<void>; disabled?: boolean }) {
    const [text, setText] = useState('');
    return (
        <Stack spacing={1} sx={{ mt: 1 }}>
            <Typography variant="subtitle2">Odpowiedz pacjentowi</Typography>
            <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                style={{ width: '100%', minHeight: 80, padding: 8, borderRadius: 6, border: '1px solid #ddd' }}
                placeholder="Treść odpowiedzi..."
            />
            <Stack direction="row" justifyContent="flex-end" spacing={1}>
                <Button size="small" onClick={() => setText('')} disabled={props.disabled}>
                    Wyczyść
                </Button>
                <Button
                    size="small"
                    variant="contained"
                    onClick={() => {
                        const t = text.trim();
                        if (t.length < 2) return;
                        void props.onSend(t).then(() => setText(''));
                    }}
                    disabled={props.disabled}
                >
                    Wyślij
                </Button>
            </Stack>
        </Stack>
    );
}