import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import type { AppointmentListItem, AppointmentStatus } from '../shared/types';
import { useAuth } from '../auth/useAuth';
import { format } from 'date-fns';
import { Link as RouterLink } from 'react-router-dom';

function uiStatus(a: AppointmentListItem): AppointmentStatus {
    if (a.status === 'CONFIRMED' && new Date(a.end).getTime() < Date.now()) return 'COMPLETED';
    return a.status;
}

export function CartPage() {
    const { backend, user } = useAuth();
    const [items, setItems] = useState<AppointmentListItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const reserved = useMemo(() => items.filter(i => i.status === 'RESERVED'), [items]);

    async function load() {
        setLoading(true);
        try {
            const list = await backend.appointments.myList('RESERVED');
            setItems(list);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać koszyka' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, [backend]);

    async function confirmOne(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.appointments.confirm(id);
            setMsg({ type: 'success', text: 'Wizyta potwierdzona (symulacja płatności)' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się potwierdzić wizyty' });
        } finally {
            setLoading(false);
        }
    }

    async function cancelOne(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.appointments.cancel(id);
            setMsg({ type: 'success', text: 'Wizyta anulowana' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się anulować wizyty' });
        } finally {
            setLoading(false);
        }
    }

    async function confirmAll() {
        setLoading(true);
        setMsg(null);
        try {
            for (const it of reserved) {
                await backend.appointments.confirm(it.id);
            }
            setMsg({ type: 'success', text: 'Potwierdzono wszystkie wizyty z koszyka' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się potwierdzić wszystkich wizyt' });
        } finally {
            setLoading(false);
        }
    }

    if (!user?.roles.includes('PATIENT')) {
        return <Alert severity="warning">Koszyk jest dostępny tylko dla pacjenta.</Alert>;
    }

    {
        user?.roles.includes('DOCTOR') && (
            <Button component={RouterLink} to="/doctor/calendar" variant="text">
                Mój kalendarz
            </Button>
        )
    }

    return (
        <Box>
            <Typography variant="h5" gutterBottom>Koszyk</Typography>
            <Typography variant="body2" sx={{ mb: 2, opacity: 0.85 }}>
                W tej implementacji koszyk to rezerwacje o statusie <b>RESERVED</b>. Potwierdzenie symuluje płatność i zmienia status na <b>CONFIRMED</b>.
            </Typography>

            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <Paper sx={{ p: 2 }}>
                {reserved.length === 0 ? (
                    <Alert severity="info">Koszyk jest pusty.</Alert>
                ) : (
                    <Stack spacing={2}>
                        {reserved.map((it) => (
                            <Paper key={it.id} variant="outlined" sx={{ p: 2 }}>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between">
                                    <Box>
                                        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{it.doctorName || it.doctorId}</Typography>
                                        <Typography variant="body2">
                                            {format(new Date(it.start), 'dd.MM.yyyy HH:mm')} – {format(new Date(it.end), 'HH:mm')} ({it.type})
                                        </Typography>
                                        <Typography variant="caption" sx={{ opacity: 0.8 }}>Status: {uiStatus(it)}</Typography>
                                    </Box>
                                    <Stack direction="row" spacing={1}>
                                        <Button variant="contained" onClick={() => void confirmOne(it.id)} disabled={loading}>Potwierdź</Button>
                                        <Button color="error" variant="outlined" onClick={() => void cancelOne(it.id)} disabled={loading}>Anuluj</Button>
                                    </Stack>
                                </Stack>
                            </Paper>
                        ))}
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="flex-end">
                            <Button variant="contained" onClick={() => void confirmAll()} disabled={loading}>Potwierdź wszystko</Button>
                            <Button variant="outlined" onClick={() => void load()} disabled={loading}>Odśwież</Button>
                        </Stack>
                    </Stack>
                )}
            </Paper>
        </Box>
    );
}