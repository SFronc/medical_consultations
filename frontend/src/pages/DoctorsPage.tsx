import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import type { DoctorSummary } from '../shared/types';

export function DoctorsPage() {
    const { backend, user } = useAuth();
    const [docs, setDocs] = useState<DoctorSummary[]>([]);
    const [q, setQ] = useState('');
    const [spec, setSpec] = useState<string>('');
    const [sort, setSort] = useState<'name' | 'rating'>('name');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        (async () => {
            try {
                setError(null);
                const list = await backend.doctors.list({ q: q || undefined, specialization: spec || undefined, sort });
                setDocs(list);
            } catch (e: any) {
                setError(e?.message ?? 'Błąd pobierania lekarzy');
            }
        })();
    }, [backend, q, spec, sort]);

    const allSpecs = useMemo(() => {
        const set = new Set<string>();
        docs.forEach(d => d.specializations.forEach(s => set.add(s)));
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [docs]);

    return (
        <Box>
            <Typography variant="h5" gutterBottom>Lekarze</Typography>
            {!user && <Alert severity="info" sx={{ mb: 2 }}>Gość może przeglądać listę lekarzy, ale grafik wymaga logowania.</Alert>}
            <Paper sx={{ p: 2, mb: 2 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                    <TextField label="Szukaj" value={q} onChange={e => setQ(e.target.value)} fullWidth />
                    <TextField label="Specjalizacja" value={spec} onChange={e => setSpec(e.target.value)} select SelectProps={{ native: true }} sx={{ minWidth: 200 }}>
                        <option value="">(wszystkie)</option>
                        {allSpecs.map(s => <option key={s} value={s}>{s}</option>)}
                    </TextField>
                    <TextField label="Sortuj" value={sort} onChange={e => setSort(e.target.value as any)} select SelectProps={{ native: true }} sx={{ minWidth: 150 }}>
                        <option value="name">Nazwa</option>
                        <option value="rating">Ocena</option>
                    </TextField>
                </Stack>
            </Paper>
            {error && <Alert severity="error">{error}</Alert>}
            <Stack spacing={2}>
                {docs.map(d => (
                    <Paper key={d.id} sx={{ p: 2 }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center" justifyContent="space-between">
                            <Box>
                                <Typography variant="h6">{d.fullName}</Typography>
                                <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ my: 1 }}>
                                    {d.specializations.map(s => <Chip key={s} label={s} size="small" />)}
                                </Stack>
                                <Typography variant="body2">Slot: {d.slotMinutes} min. Ocena: {d.ratingAvg ? d.ratingAvg.toFixed(2) : 'brak'} ({d.ratingCount})</Typography>
                            </Box>
                            <Button variant="outlined" component={Link as any} to={`/doctors/${d.id}`}>Pokaż grafik</Button>
                        </Stack>
                    </Paper>
                ))}
            </Stack>
        </Box>
    );
}