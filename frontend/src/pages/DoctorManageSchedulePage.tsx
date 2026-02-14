import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Divider,
    FormControlLabel,
    Paper,
    Stack,
    TextField,
    Typography
} from '@mui/material';
import { format } from 'date-fns';
import { useAuth } from '../auth/useAuth';

const weekdayLabels: Array<{ idx: number; label: string }> = [
    { idx: 1, label: 'Pon' },
    { idx: 2, label: 'Wto' },
    { idx: 3, label: 'Śro' },
    { idx: 4, label: 'Czw' },
    { idx: 5, label: 'Pią' },
    { idx: 6, label: 'Sob' },
    { idx: 0, label: 'Nie' },
];

function hhmmToMinutes(v: string): number {
    const [h, m] = v.split(':').map((x) => parseInt(x, 10));
    if (Number.isNaN(h) || Number.isNaN(m)) return 0;
    return h * 60 + m;
}

function isoFromDateOnly(d: string, endOfDay = false): string {
    const dt = new Date(`${d}T${endOfDay ? '23:59:59' : '00:00:00'}`);
    return dt.toISOString();
}

function isoFromDateTimeLocal(v: string): string {
    const dt = new Date(v);
    return dt.toISOString();
}

export function DoctorManageSchedulePage() {
    const { backend, user } = useAuth();
    const isDoctor = !!user?.roles.includes('DOCTOR');

    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [fullName, setFullName] = useState('');
    const [specializations, setSpecializations] = useState('');
    const [slotMinutes, setSlotMinutes] = useState(30);

    const [kind, setKind] = useState<'CYCLIC' | 'ONCE'>('CYCLIC');
    const [dateFrom, setDateFrom] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [dateTo, setDateTo] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [onceDate, setOnceDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
    const [weekdays, setWeekdays] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: true, 4: true, 5: true });
    const [timeRanges, setTimeRanges] = useState<Array<{ start: string; end: string }>>([{ start: '08:00', end: '15:00' }]);

    const [absStart, setAbsStart] = useState('');
    const [absEnd, setAbsEnd] = useState('');
    const [absReason, setAbsReason] = useState('');

    const [availability, setAvailability] = useState<any[]>([]);
    const [absences, setAbsences] = useState<any[]>([]);

    const doctorId = user?.doctorId;

    async function load() {
        if (!doctorId) return;
        setLoading(true);
        setMsg(null);
        try {
            const d = await backend.doctors.get(doctorId);
            setFullName(d.fullName ?? '');
            setSpecializations((d.specializations ?? []).join(', '));
            setSlotMinutes(d.slotMinutes ?? 30);

            const av = await backend.doctor.availabilityList();
            setAvailability(av);
            const ab = await backend.doctor.absencesList();
            setAbsences(ab);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać danych' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (isDoctor) void load();
    }, [backend, isDoctor, doctorId]);

    const weekdaysSelected = useMemo(() => {
        return weekdayLabels.map(w => w.idx).filter(i => !!weekdays[i]);
    }, [weekdays]);

    async function saveSettings() {
        setLoading(true);
        setMsg(null);
        try {
            await backend.doctor.updateSettings({
                fullName: fullName.trim() || undefined,
                specializations: specializations.split(',').map(s => s.trim()).filter(Boolean),
                slotMinutes,
            });
            setMsg({ type: 'success', text: 'Ustawienia zapisane' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się zapisać ustawień' });
        } finally {
            setLoading(false);
        }
    }

    async function addAvailability() {
        if (kind === 'CYCLIC' && weekdaysSelected.length === 0) {
            setMsg({ type: 'error', text: 'Wybierz przynajmniej jeden dzień tygodnia' });
            return;
        }
        const tr = timeRanges
            .map(r => ({ start: r.start.trim(), end: r.end.trim() }))
            .filter(r => hhmmToMinutes(r.end) > hhmmToMinutes(r.start));

        if (tr.length === 0) {
            setMsg({ type: 'error', text: 'Dodaj przynajmniej jeden poprawny zakres godzin' });
            return;
        }
        if (tr.length === 0) {
            setMsg({ type: 'error', text: 'Dodaj przynajmniej jeden poprawny zakres godzin' });
            return;
        }

        setLoading(true);
        setMsg(null);
        try {
            if (kind === 'CYCLIC') {
                await backend.doctor.availabilityCreate({
                    kind: 'CYCLIC',
                    startDate: isoFromDateOnly(dateFrom),
                    endDate: isoFromDateOnly(dateTo, true),
                    weekdays: weekdaysSelected,
                    timeRanges: tr,
                });
            } else {
                await backend.doctor.availabilityCreate({
                    kind: 'ONCE',
                    startDate: isoFromDateOnly(onceDate),
                    endDate: isoFromDateOnly(onceDate, true),
                    date: isoFromDateOnly(onceDate),
                    weekdays: [],
                    timeRanges: tr,
                });
            }
            setMsg({ type: 'success', text: 'Dodano dostępność' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się dodać dostępności' });
        } finally {
            setLoading(false);
        }
    }

    async function deleteAvailability(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.doctor.availabilityDelete(id);
            setMsg({ type: 'success', text: 'Usunięto regułę dostępności' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się usunąć reguły' });
        } finally {
            setLoading(false);
        }
    }

    async function addAbsence() {
        if (!absStart || !absEnd) {
            setMsg({ type: 'error', text: 'Uzupełnij start i koniec absencji' });
            return;
        }
        setLoading(true);
        setMsg(null);
        try {
            const r = await backend.doctor.absencesCreate({
                start: isoFromDateTimeLocal(absStart),
                end: isoFromDateTimeLocal(absEnd),
                reason: absReason.trim() || undefined,
            });
            const n = r.cancelled?.length ?? 0;
            setMsg({ type: 'success', text: n > 0 ? `Dodano absencję. Odwołano kolidujące wizyty: ${n}` : 'Dodano absencję.' });
            setAbsStart('');
            setAbsEnd('');
            setAbsReason('');
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się dodać absencji' });
        } finally {
            setLoading(false);
        }
    }

    async function deleteAbsence(id: string) {
        setLoading(true);
        setMsg(null);
        try {
            await backend.doctor.absencesDelete(id);
            setMsg({ type: 'success', text: 'Usunięto absencję' });
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się usunąć absencji' });
        } finally {
            setLoading(false);
        }
    }

    if (!isDoctor) return <Alert severity="warning">Ta strona jest dostępna tylko dla lekarza.</Alert>;

    return (
        <Box>
            <Typography variant="h5" gutterBottom>Zarządzanie harmonogramem</Typography>

            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <Stack spacing={2}>
                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Ustawienia</Typography>
                    <Stack spacing={2}>
                        <TextField label="Imię i nazwisko (publiczne)" value={fullName} onChange={(e) => setFullName(e.target.value)} fullWidth />
                        <TextField
                            label="Specjalizacje (oddzielone przecinkami)"
                            value={specializations}
                            onChange={(e) => setSpecializations(e.target.value)}
                            fullWidth
                        />
                        <TextField
                            label="Długość slotu (min)"
                            type="number"
                            value={slotMinutes}
                            onChange={(e) => setSlotMinutes(Math.max(5, Math.min(180, Number(e.target.value))))}
                            sx={{ maxWidth: 220 }}
                        />
                        <Stack direction="row" justifyContent="flex-end">
                            <Button variant="contained" onClick={() => void saveSettings()} disabled={loading}>Zapisz</Button>
                        </Stack>
                    </Stack>
                </Paper>

                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Dostępność</Typography>

                    <Stack spacing={2} sx={{ mb: 2 }}>
                        <TextField
                            label="Typ reguły"
                            select
                            SelectProps={{ native: true }}
                            value={kind}
                            onChange={(e) => setKind(e.target.value as any)}
                            sx={{ maxWidth: 260 }}
                        >
                            <option value="CYCLIC">Cykliczna (dni tygodnia)</option>
                            <option value="ONCE">Jednorazowa (konkretny dzień)</option>
                        </TextField>

                        {kind === 'CYCLIC' ? (
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                                <TextField label="Data od" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
                                <TextField label="Data do" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} InputLabelProps={{ shrink: true }} />
                            </Stack>
                        ) : (
                            <TextField label="Data" type="date" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ maxWidth: 260 }} />
                        )}

                        {kind === 'CYCLIC' && (
                            <Stack direction="row" flexWrap="wrap">
                                {weekdayLabels.map((w) => (
                                    <FormControlLabel
                                        key={w.idx}
                                        control={
                                            <Checkbox
                                                checked={!!weekdays[w.idx]}
                                                onChange={(e) => setWeekdays((prev) => ({ ...prev, [w.idx]: e.target.checked }))}
                                            />
                                        }
                                        label={w.label}
                                    />
                                ))}
                            </Stack>
                        )}

                        <Stack spacing={1}>
                            <Typography variant="subtitle2">Zakresy godzin</Typography>
                            {timeRanges.map((r, idx) => (
                                <Stack key={idx} direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
                                    <TextField
                                        label="Start"
                                        type="time"
                                        value={r.start}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setTimeRanges((prev) => prev.map((x, i) => (i === idx ? { ...x, start: v } : x)));
                                        }}
                                        InputLabelProps={{ shrink: true }}
                                    />
                                    <TextField
                                        label="Koniec"
                                        type="time"
                                        value={r.end}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setTimeRanges((prev) => prev.map((x, i) => (i === idx ? { ...x, end: v } : x)));
                                        }}
                                        InputLabelProps={{ shrink: true }}
                                    />
                                    <Button
                                        color="error"
                                        variant="outlined"
                                        size="small"
                                        onClick={() => setTimeRanges((prev) => prev.filter((_, i) => i !== idx))}
                                        disabled={loading || timeRanges.length <= 1}
                                    >
                                        Usuń
                                    </Button>
                                </Stack>
                            ))}
                            <Stack direction="row" spacing={1}>
                                <Button variant="outlined" onClick={() => setTimeRanges((prev) => [...prev, { start: '08:00', end: '15:00' }])} disabled={loading}>
                                    Dodaj zakres
                                </Button>
                                <Button variant="contained" onClick={() => void addAvailability()} disabled={loading}>
                                    Zapisz regułę
                                </Button>
                            </Stack>
                        </Stack>
                    </Stack>

                    <Divider sx={{ my: 2 }} />

                    <Typography variant="subtitle1" gutterBottom>Istniejące reguły</Typography>
                    {availability.length === 0 ? (
                        <Alert severity="info">Brak reguł dostępności.</Alert>
                    ) : (
                        <Stack spacing={1}>
                            {availability.map((r: any) => (
                                <Paper key={r._id ?? r.id} variant="outlined" sx={{ p: 1.5 }}>
                                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
                                        <Box>
                                            <Typography variant="subtitle2">
                                                {r.kind} | {format(new Date(r.startDate), 'dd.MM.yyyy')} – {format(new Date(r.endDate), 'dd.MM.yyyy')}
                                            </Typography>
                                            <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                                {r.kind === 'CYCLIC' ? `Dni: ${(r.weekdays ?? []).join(', ')}` : `Data: ${r.date ? format(new Date(r.date), 'dd.MM.yyyy') : '—'}`}
                                                {' | '}
                                                Zakresy: {(r.timeRanges ?? []).map((t: any) => `${Math.floor(t.startMinutes / 60).toString().padStart(2, '0')}:${(t.startMinutes % 60).toString().padStart(2, '0')}-${Math.floor(t.endMinutes / 60).toString().padStart(2, '0')}:${(t.endMinutes % 60).toString().padStart(2, '0')}`).join(', ')}
                                            </Typography>
                                        </Box>
                                        <Button color="error" variant="outlined" onClick={() => void deleteAvailability(String(r._id ?? r.id))} disabled={loading}>
                                            Usuń
                                        </Button>
                                    </Stack>
                                </Paper>
                            ))}
                        </Stack>
                    )}
                </Paper>

                <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom>Absencje (godzinowe)</Typography>
                    <Typography variant="body2" sx={{ opacity: 0.85, mb: 2 }}>
                        Absencje są definiowane jako zakres czasu (start–koniec). Mogą obejmować część dnia lub cały dzień.
                    </Typography>

                    <Stack spacing={2} sx={{ mb: 2 }}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            <TextField label="Start" type="datetime-local" value={absStart} onChange={(e) => setAbsStart(e.target.value)} InputLabelProps={{ shrink: true }} />
                            <TextField label="Koniec" type="datetime-local" value={absEnd} onChange={(e) => setAbsEnd(e.target.value)} InputLabelProps={{ shrink: true }} />
                        </Stack>
                        <TextField label="Powód (opcjonalnie)" value={absReason} onChange={(e) => setAbsReason(e.target.value)} fullWidth />
                        <Stack direction="row" spacing={1}>
                            <Button variant="contained" onClick={() => void addAbsence()} disabled={loading}>Dodaj absencję</Button>
                            <Button variant="outlined" onClick={() => void load()} disabled={loading}>Odśwież</Button>
                        </Stack>
                    </Stack>

                    <Divider sx={{ my: 2 }} />

                    <Typography variant="subtitle1" gutterBottom>Lista absencji</Typography>
                    {absences.length === 0 ? (
                        <Alert severity="info">Brak absencji.</Alert>
                    ) : (
                        <Stack spacing={1}>
                            {absences.map((a: any) => (
                                <Paper key={a._id ?? a.id} variant="outlined" sx={{ p: 1.5 }}>
                                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
                                        <Box>
                                            <Typography variant="subtitle2">
                                                {format(new Date(a.start), 'dd.MM.yyyy HH:mm')} – {format(new Date(a.end), 'dd.MM.yyyy HH:mm')}
                                            </Typography>
                                            {a.reason && <Typography variant="caption" sx={{ opacity: 0.8 }}>Powód: {a.reason}</Typography>}
                                        </Box>
                                        <Button color="error" variant="outlined" onClick={() => void deleteAbsence(String(a._id ?? a.id))} disabled={loading}>
                                            Usuń
                                        </Button>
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