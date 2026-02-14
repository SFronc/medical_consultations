import React, { useMemo, useRef, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    IconButton,
    List,
    ListItem,
    Paper,
    Stack,
    TextField,
    Typography,
    MenuItem
} from '@mui/material';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import DeleteIcon from '@mui/icons-material/Delete';
import { format } from 'date-fns';
import type { AppointmentDocument, AppointmentPatientInfo, AppointmentScheduleItem, DoctorSchedule } from '../shared/types';
import { buildWeekSlots, type SlotCell } from './scheduleCalc';

type ReservePayload = {
    doctorId: string;
    start: string;
    end: string;
    type: string;
    patient: AppointmentPatientInfo;
    notes?: string;
    documents?: AppointmentDocument[];
};

import { APPOINTMENT_TYPES, type AppointmentType } from '../shared/appointmentTypes';


export default function WeekCalendar(props: {
    schedule: DoctorSchedule;
    weekStart: Date;
    hours: { start: number; end: number };
    canReserve?: boolean;
    showPatientNames?: boolean;
    onReserve?: (payload: ReservePayload) => Promise<string | void>;
    onReserved?: (appointmentId: string) => void;
    onUpload?: (file: File) => Promise<{ url: string; name: string }>;
    onCancelAppointment?: (appointmentId: string) => Promise<void>;
}) {
    const { schedule, weekStart, hours } = props;

    const { days, rows, matrix } = useMemo(
        () => buildWeekSlots(schedule, weekStart, hours),
        [schedule, weekStart, hours]
    );

    const now = new Date();

    const [selectedSlot, setSelectedSlot] = useState<SlotCell | null>(null);
    const [detailsAppt, setDetailsAppt] = useState<AppointmentScheduleItem | null>(null);

    const [type, setType] = useState<AppointmentType>('Konsultacja');
    const [fullName, setFullName] = useState('');
    const [sex, setSex] = useState<'M' | 'F' | 'X'>('X');
    const [age, setAge] = useState<number>(30);
    const [notes, setNotes] = useState('');
    const [documents, setDocuments] = useState<AppointmentDocument[]>([]);
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

    const uploadInputRef = useRef<HTMLInputElement | null>(null);

    function openReserve(cell: SlotCell) {
        setSelectedSlot(cell);
        setMsg(null);
        setType('Konsultacja');
        setFullName('');
        setSex('X');
        setAge(30);
        setNotes('');
        setDocuments([]);
    }

    function openDetails(appt: AppointmentScheduleItem) {
        setDetailsAppt(appt);
        setMsg(null);
    }

    const dayLabel = (d: Date) => `${format(d, 'EEE')} ${format(d, 'dd.MM')}`;

    function isEndedSlot(cell: SlotCell) {
        return cell.end.getTime() <= now.getTime();
    }

    function isStartedSlot(cell: SlotCell) {
        return cell.start.getTime() <= now.getTime();
    }

    async function handleUpload(file: File) {
        if (!props.onUpload) throw new Error('Upload not available');
        setBusy(true);
        try {
            const r = await props.onUpload(file);
            setDocuments((prev) => [...prev, { name: r.name, url: r.url }]);
            setMsg({ type: 'success', text: `Dodano dokument: ${r.name}` });
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Upload failed' });
        } finally {
            setBusy(false);
            if (uploadInputRef.current) uploadInputRef.current.value = '';
        }
    }

    async function handleReserve() {
        if (!selectedSlot) return;

        if (selectedSlot.start.getTime() <= Date.now()) {
            setMsg({ type: 'error', text: 'Nie można zapisać się na slot, który już się rozpoczął.' });
            return;
        }

        if (!props.onReserve) return;

        if (!fullName.trim()) {
            setMsg({ type: 'error', text: 'Podaj imię i nazwisko pacjenta' });
            return;
        }
        if (age < 0 || age > 120) {
            setMsg({ type: 'error', text: 'Wiek poza zakresem' });
            return;
        }

        setBusy(true);
        setMsg(null);
        try {
            const idOrVoid = await props.onReserve({
                doctorId: schedule.doctor.id,
                start: selectedSlot.start.toISOString(),
                end: selectedSlot.end.toISOString(),
                type,
                patient: { fullName: fullName.trim(), sex, age },
                notes: notes.trim() ? notes.trim() : undefined,
                documents: documents.length ? documents : undefined
            });

            const apptId = typeof idOrVoid === 'string' ? idOrVoid : '';
            setSelectedSlot(null);

            setMsg({
                type: 'success',
                text: apptId
                    ? `Dodano do koszyka (${apptId}). Potwierdź wizytę w koszyku, aby zablokować termin.`
                    : 'Dodano do koszyka. Potwierdź wizytę w koszyku, aby zablokować termin.'
            });

            if (apptId && props.onReserved) props.onReserved(apptId);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się dodać do koszyka' });
        } finally {
            setBusy(false);
        }
    }

    async function handleCancelAppointment() {
        if (!detailsAppt || !props.onCancelAppointment) return;
        setBusy(true);
        try {
            await props.onCancelAppointment(detailsAppt.id);
            setDetailsAppt(null);
            setMsg({ type: 'success', text: 'Wizyta odwołana' });
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się odwołać wizyty' });
        } finally {
            setBusy(false);
        }
    }

    const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');

    return (
        <Box>
            {msg && <Alert severity={msg.type} sx={{ mb: 2 }}>{msg.text}</Alert>}

            <Paper sx={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 860 }}>
                    <thead>
                        <tr>
                            <th style={{ position: 'sticky', left: 0, background: 'white', zIndex: 2, borderBottom: '1px solid #eee', padding: 8, textAlign: 'left' }}>
                                Godzina
                            </th>
                            {days.map((day) => (
                                <th key={day.toISOString()} style={{ borderBottom: '1px solid #eee', padding: 8, textAlign: 'left' }}>
                                    <Stack spacing={0.5}>
                                        <Typography variant="subtitle2">{dayLabel(day)}</Typography>
                                        <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                            Wizyty: {schedule.dayCounts[dayKey(day)] ?? 0}
                                        </Typography>
                                    </Stack>
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody>
                        {rows.map((r, rIdx) => (
                            <tr key={rIdx}>
                                <td style={{ position: 'sticky', left: 0, background: 'white', zIndex: 1, borderBottom: '1px solid #f2f2f2', padding: 8, width: 90 }}>
                                    <Typography variant="caption">{format(r, 'HH:mm')}</Typography>
                                </td>

                                {matrix[rIdx].map((cell, cIdx) => {
                                    const ended = isEndedSlot(cell);
                                    const started = isStartedSlot(cell);
                                    const isToday = days[cIdx].toDateString() === now.toDateString();

                                    const isNowRow =
                                        isToday &&
                                        r.getHours() === now.getHours() &&
                                        Math.floor(r.getMinutes() / schedule.doctor.slotMinutes) === Math.floor(now.getMinutes() / schedule.doctor.slotMinutes);

                                    const borderLeft = isNowRow ? '2px solid #111' : '1px solid #f2f2f2';

                                    const bg =
                                        cell.state === 'absence' ? '#fff7ed' :
                                            cell.state === 'unavailable' ? '#fcfcfc' :
                                                cell.state === 'pending' ? '#fefce8' :
                                                    cell.state === 'booked' ? '#f1f5f9' :
                                                        (started || ended) ? '#fafafa' :
                                                            'white';

                                    const canOpenReserve = cell.state === 'free' && !started && !ended && props.canReserve && !!props.onReserve;

                                    const canOpenDetails =
                                        !!cell.appointment &&
                                        (cell.state === 'pending' || cell.state === 'booked') &&
                                        cell.appointment.status !== 'BUSY';

                                    const cursor =
                                        canOpenReserve ? 'pointer' :
                                            canOpenDetails ? 'pointer' :
                                                'default';

                                    const title =
                                        cell.state === 'absence' ? 'Absencja' :
                                            cell.state === 'unavailable' ? 'Nie przyjmuje' :
                                                cell.state === 'pending' ? 'W koszyku' :
                                                    cell.state === 'booked' ? 'Zajęte' :
                                                        started ? 'Slot rozpoczęty' :
                                                            ended ? 'Minęło' :
                                                                'Wolne';

                                    return (
                                        <td
                                            key={cIdx}
                                            title={title}
                                            style={{
                                                borderBottom: '1px solid #f2f2f2',
                                                borderRight: '1px solid #f2f2f2',
                                                padding: 6,
                                                verticalAlign: 'top',
                                                background: bg,
                                                cursor,
                                                borderLeft
                                            }}
                                            onClick={() => {
                                                if (canOpenReserve) openReserve(cell);
                                                else if (canOpenDetails && cell.appointment) openDetails(cell.appointment);
                                            }}
                                        >
                                            {cell.state === 'unavailable' && (
                                                <Typography variant="caption" sx={{ opacity: 0.65 }}>
                                                    Nie przyjmuje
                                                </Typography>
                                            )}

                                            {cell.state === 'absence' && <Chip label="Absencja" size="small" />}

                                            {cell.state === 'pending' && (
                                                <Stack spacing={0.5}>
                                                    <Chip label="W koszyku" size="small" />
                                                    <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                                        Potwierdź w koszyku, aby zablokować termin
                                                    </Typography>
                                                </Stack>
                                            )}

                                            {cell.state === 'booked' && (
                                                <Stack spacing={0.5}>
                                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                                        {props.showPatientNames ? (cell.appointment?.patient?.fullName ?? 'Zajęte') : 'Zajęte'}
                                                    </Typography>
                                                    {cell.appointment?.status && cell.appointment.status !== 'BUSY' && (
                                                        <Typography variant="caption" sx={{ opacity: 0.8 }}>
                                                            {cell.appointment.status}
                                                        </Typography>
                                                    )}
                                                </Stack>
                                            )}

                                            {cell.state === 'free' && !(started || ended) && (
                                                <Typography variant="caption" sx={{ opacity: 0.75 }}>Wolne</Typography>
                                            )}

                                            {cell.state === 'free' && (started || ended) && (
                                                <Typography variant="caption" sx={{ opacity: 0.6 }}>—</Typography>
                                            )}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Paper>

            <Dialog open={!!selectedSlot} onClose={() => !busy && setSelectedSlot(null)} maxWidth="sm" fullWidth>
                <DialogTitle>Dodaj do koszyka (rezerwacja)</DialogTitle>
                <DialogContent>
                    {selectedSlot && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            Termin: {format(selectedSlot.start, 'dd.MM.yyyy HH:mm')} – {format(selectedSlot.end, 'HH:mm')}
                        </Alert>
                    )}
                    <Stack spacing={2}>
                        <TextField
                            label="Typ wizyty"
                            select
                            value={type}
                            onChange={(e) => setType(e.target.value as AppointmentType)}
                            fullWidth
                        >
                            {APPOINTMENT_TYPES.map((t) => (
                                <MenuItem key={t} value={t}>
                                    {t}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField label="Imię i nazwisko pacjenta" value={fullName} onChange={(e) => setFullName(e.target.value)} fullWidth />
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                            <TextField
                                label="Płeć"
                                select
                                SelectProps={{ native: true }}
                                value={sex}
                                onChange={(e) => setSex(e.target.value as any)}
                                sx={{ minWidth: 120 }}
                            >
                                <option value="M">M</option>
                                <option value="F">F</option>
                                <option value="X">X</option>
                            </TextField>
                            <TextField
                                label="Wiek"
                                type="number"
                                value={age}
                                onChange={(e) => setAge(Number(e.target.value))}
                                sx={{ minWidth: 120 }}
                            />
                        </Stack>
                        <TextField label="Notatki (opcjonalne)" value={notes} onChange={(e) => setNotes(e.target.value)} fullWidth multiline minRows={3} />
                        <Divider />
                        <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>Dokumenty (opcjonalne)</Typography>
                            <input
                                ref={uploadInputRef}
                                hidden
                                type="file"
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleUpload(f);
                                }}
                            />
                            <Button
                                variant="outlined"
                                size="small"
                                startIcon={<UploadFileIcon />}
                                disabled={!props.onUpload || busy}
                                onClick={() => uploadInputRef.current?.click()}
                            >
                                Dodaj plik
                            </Button>
                        </Stack>

                        {documents.length === 0 ? (
                            <Typography variant="caption" sx={{ opacity: 0.8 }}>Brak dokumentów</Typography>
                        ) : (
                            <List dense>
                                {documents.map((d, i) => (
                                    <ListItem
                                        key={`${d.url}-${i}`}
                                        secondaryAction={
                                            <IconButton
                                                edge="end"
                                                aria-label="delete"
                                                onClick={() => setDocuments((prev) => prev.filter((_, idx) => idx !== i))}
                                                disabled={busy}
                                            >
                                                <DeleteIcon />
                                            </IconButton>
                                        }
                                    >
                                        <Typography variant="body2" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {d.name}
                                        </Typography>
                                    </ListItem>
                                ))}
                            </List>
                        )}

                        <Alert severity="warning">
                            Rezerwacja dodaje termin do koszyka, ale nie blokuje go innym. Termin blokuje się dopiero po potwierdzeniu (opłaceniu).
                        </Alert>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSelectedSlot(null)} disabled={busy}>Anuluj</Button>
                    <Button variant="contained" onClick={() => void handleReserve()} disabled={busy}>
                        Dodaj do koszyka
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!detailsAppt} onClose={() => !busy && setDetailsAppt(null)} maxWidth="sm" fullWidth>
                <DialogTitle>Szczegóły</DialogTitle>
                <DialogContent>
                    {detailsAppt && (
                        <Stack spacing={1.5}>
                            <Alert severity="info">
                                {format(new Date(detailsAppt.start), 'dd.MM.yyyy HH:mm')} – {format(new Date(detailsAppt.end), 'HH:mm')}
                                {' | '}
                                {detailsAppt.type ?? '—'}
                                {' | '}
                                {detailsAppt.status ?? '—'}
                            </Alert>

                            {detailsAppt.patient && (
                                <Box>
                                    <Typography variant="subtitle2">Pacjent</Typography>
                                    <Typography variant="body2">
                                        {detailsAppt.patient.fullName} ({detailsAppt.patient.sex}), {detailsAppt.patient.age} lat
                                    </Typography>
                                </Box>
                            )}

                            {detailsAppt.notes && (
                                <Box>
                                    <Typography variant="subtitle2">Notatki</Typography>
                                    <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{detailsAppt.notes}</Typography>
                                </Box>
                            )}

                            {detailsAppt.documents && detailsAppt.documents.length > 0 && (
                                <Box>
                                    <Typography variant="subtitle2">Dokumenty</Typography>
                                    <Stack spacing={0.5}>
                                        {detailsAppt.documents.map((d, i) => (
                                            <Typography key={i} variant="body2">
                                                <a href={d.url} target="_blank" rel="noreferrer">{d.name}</a>
                                            </Typography>
                                        ))}
                                    </Stack>
                                </Box>
                            )}

                            {detailsAppt.status === 'RESERVED' && (
                                <Alert severity="warning">
                                    Ta pozycja jest w koszyku (RESERVED). Termin blokuje się dopiero po potwierdzeniu/opłaceniu.
                                </Alert>
                            )}
                        </Stack>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDetailsAppt(null)} disabled={busy}>Zamknij</Button>
                    {props.onCancelAppointment && detailsAppt && detailsAppt.status !== 'CANCELLED' && detailsAppt.status !== 'BUSY' && (
                        <Button color="error" variant="contained" onClick={() => void handleCancelAppointment()} disabled={busy}>
                            Odwołaj
                        </Button>
                    )}
                </DialogActions>
            </Dialog>
        </Box>
    );
}