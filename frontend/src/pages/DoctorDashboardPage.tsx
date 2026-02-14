import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { format } from 'date-fns';
import type { AppointmentScheduleItem, DashboardDoctor } from '../shared/types';
import { useAuth } from '../auth/useAuth';

function fmt(appt: AppointmentScheduleItem) {
    return `${format(new Date(appt.start), 'dd.MM.yyyy HH:mm')} – ${format(new Date(appt.end), 'HH:mm')}`;
}

export function DoctorDashboardPage() {
    const { backend, user } = useAuth();
    const [dash, setDash] = useState<DashboardDoctor | null>(null);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const isDoctor = !!user?.roles.includes('DOCTOR');

    async function load() {
        setLoading(true);
        setMsg(null);
        try {
            const d = await backend.doctor.dashboard();
            setDash(d);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać panelu lekarza' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (isDoctor) void load();
    }, [backend, isDoctor]);

    const current = dash?.current ?? null;
    const next = dash?.next ?? null;

    const todaySorted = useMemo(() => {
        const list = dash?.today ?? [];
        return [...list].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
    }, [dash]);

    async function cancelAppointment(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.appointments.cancel(id);
            setMsg({ type: 'success', text: 'Wizyta odwołana' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się odwołać wizyty' });
        } finally {
            setLoading(false);
        }
    }

    if (!isDoctor) return <Alert severity="warning">Ta strona jest dostępna tylko dla lekarza.</Alert>;

    return (
        <Box>
            <Typography variant="h5" gutterBottom>Panel lekarza</Typography>

            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <Stack spacing={2}>
                <Paper sx={{ p: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                        <Box>
                            <Typography variant="h6">Obecna wizyta</Typography>
                            {current ? (
                                <>
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{fmt(current)} ({current.type})</Typography>
                                    <Typography variant="caption" sx={{ opacity: 0.8 }}>Status: {current.status}</Typography>
                                    {current.patient && <Typography variant="body2">Pacjent: {current.patient.fullName}</Typography>}
                                </>
                            ) : (
                                <Typography variant="body2" sx={{ opacity: 0.8 }}>Brak</Typography>
                            )}
                        </Box>
                        {current && current.status !== 'CANCELLED' && (
                            <Button color="error" variant="outlined" onClick={() => void cancelAppointment(current.id)} disabled={loading}>
                                Odwołaj
                            </Button>
                        )}
                    </Stack>
                </Paper>

                <Paper sx={{ p: 2 }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                        <Box>
                            <Typography variant="h6">Najbliższa wizyta</Typography>
                            {next ? (
                                <>
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{fmt(next)} ({next.type})</Typography>
                                    <Typography variant="caption" sx={{ opacity: 0.8 }}>Status: {next.status}</Typography>
                                    {next.patient && <Typography variant="body2">Pacjent: {next.patient.fullName}</Typography>}
                                </>
                            ) : (
                                <Typography variant="body2" sx={{ opacity: 0.8 }}>Brak</Typography>
                            )}
                        </Box>
                        {next && next.status !== 'CANCELLED' && (
                            <Button color="error" variant="outlined" onClick={() => void cancelAppointment(next.id)} disabled={loading}>
                                Odwołaj
                            </Button>
                        )}
                    </Stack>
                </Paper>

                <Paper sx={{ p: 2 }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="h6">Dzisiejsze konsultacje</Typography>
                        <Button variant="outlined" onClick={() => void load()} disabled={loading}>Odśwież</Button>
                    </Stack>

                    {todaySorted.length === 0 ? (
                        <Alert severity="info">Brak konsultacji na dziś.</Alert>
                    ) : (
                        <Stack spacing={1}>
                            {todaySorted.map((a) => (
                                <Paper key={a.id} variant="outlined" sx={{ p: 1.5 }}>
                                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                                        <Box>
                                            <Typography variant="subtitle2">{fmt(a)} ({a.type})</Typography>
                                            <Typography variant="caption" sx={{ opacity: 0.8 }}>Status: {a.status}</Typography>
                                            {a.patient && <Typography variant="body2">Pacjent: {a.patient.fullName}</Typography>}
                                        </Box>
                                        {a.status !== 'CANCELLED' && (
                                            <Button color="error" variant="outlined" onClick={() => void cancelAppointment(a.id)} disabled={loading}>
                                                Odwołaj
                                            </Button>
                                        )}
                                    </Stack>
                                </Paper>
                            ))}
                        </Stack>
                    )}
                </Paper>
            </Stack>
        </Box>
    );
}