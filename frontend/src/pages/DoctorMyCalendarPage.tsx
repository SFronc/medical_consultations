import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { addDays, startOfWeek } from 'date-fns';
import WeekCalendar from '../components/WeekCalendar';
import { useAuth } from '../auth/useAuth';
import type { DoctorSchedule } from '../shared/types';
import { onAppEvent } from '../services/appEvents';

export function DoctorMyCalendarPage() {
    const { backend, user } = useAuth();

    const doctorId = user?.doctorId ?? null;

    const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
    const [schedule, setSchedule] = useState<DoctorSchedule | null>(null);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const range = useMemo(() => {
        const from = new Date(weekStart);
        from.setHours(0, 0, 0, 0);
        const to = addDays(from, 7);
        return { fromIso: from.toISOString(), toIso: to.toISOString() };
    }, [weekStart]);

    async function load() {
        if (!doctorId) return;
        setLoading(true);
        setMsg(null);
        try {
            const s = await backend.doctors.schedule(doctorId, range.fromIso, range.toIso);
            setSchedule(s);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać grafiku' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, [backend, doctorId, range.fromIso, range.toIso]);

    useEffect(() => {
        if (!doctorId) return;
        return onAppEvent((evt) => {
            if (evt.type === 'schedule_changed' && evt.doctorId === doctorId) void load();
            if (evt.type === 'appointment_cancelled' && evt.doctorId === doctorId) void load();
        });
    }, [doctorId, backend, range.fromIso, range.toIso]);

    if (!user?.roles.includes('DOCTOR')) return <Alert severity="error">Brak uprawnień (DOCTOR).</Alert>;
    if (!doctorId) return <Alert severity="error">Brak profilu lekarza (doctorId).</Alert>;

    if (!schedule) {
        return (
            <Box>
                <Typography variant="h5" gutterBottom>Mój kalendarz</Typography>
                {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}
                <Alert severity="info">Wczytywanie...</Alert>
            </Box>
        );
    }

    return (
        <Box>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} sx={{ mb: 2 }}>
                <Box>
                    <Typography variant="h5">Mój kalendarz wizyt</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85 }}>
                        Slot: {schedule.doctor.slotMinutes} min | Specjalizacje: {schedule.doctor.specializations.join(', ') || '—'}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" onClick={() => setWeekStart(addDays(weekStart, -7))} disabled={loading}>Poprzedni tydzień</Button>
                    <Button variant="outlined" onClick={() => setWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))} disabled={loading}>Bieżący</Button>
                    <Button variant="outlined" onClick={() => setWeekStart(addDays(weekStart, 7))} disabled={loading}>Następny tydzień</Button>
                </Stack>
            </Stack>

            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <WeekCalendar
                schedule={schedule}
                weekStart={weekStart}
                hours={{ start: 8, end: 21 }}
                canReserve={false}
                showPatientNames={true}
                onCancelAppointment={async (appointmentId) => {
                    setLoading(true);
                    setMsg(null);
                    try {
                        await backend.appointments.cancel(appointmentId);
                        await load();
                        setMsg({ type: 'success', text: 'Wizyta odwołana' });
                    } catch (e: any) {
                        setMsg({ type: 'error', text: e?.message ?? 'Nie udało się odwołać wizyty' });
                    } finally {
                        setLoading(false);
                    }
                }}
            />
        </Box>
    );
}