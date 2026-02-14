import React, { useEffect, useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Paper,
    Stack,
    TextField,
    Typography,
} from '@mui/material';
import { format } from 'date-fns';
import { useAuth } from '../auth/useAuth';
import type { AppointmentListItem, ReviewItem } from '../shared/types';

type ReviewDialogState =
    | null
    | {
        mode: 'create' | 'edit';
        appt: AppointmentListItem;
        review?: ReviewItem;
    };

export function MyVisitsPage() {
    const { backend, user } = useAuth();

    const [items, setItems] = useState<AppointmentListItem[]>([]);
    const [myReviews, setMyReviews] = useState<ReviewItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [dlg, setDlg] = useState<ReviewDialogState>(null);
    const [rating, setRating] = useState<number>(5);
    const [comment, setComment] = useState<string>('');

    const reviewByAppointmentId = useMemo(() => {
        const m = new Map<string, ReviewItem>();
        for (const r of myReviews) {
            if (r.deletedAt) continue;
            m.set(r.appointmentId, r);
        }
        return m;
    }, [myReviews]);

    async function load() {
        setLoading(true);
        setMsg(null);
        try {
            const [visits, reviews] = await Promise.all([
                backend.appointments.myList(),
                backend.reviews.myList(),
            ]);
            setItems(visits);
            setMyReviews(reviews);
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się pobrać wizyt' });
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load();
    }, [backend]);

    if (!user?.roles.includes('PATIENT')) {
        return <Alert severity="error">Ta strona jest dostępna tylko dla pacjenta.</Alert>;
    }

    function isEnded(appt: AppointmentListItem) {
        return new Date(appt.end).getTime() <= Date.now();
    }

    function canReview(appt: AppointmentListItem) {
        return isEnded(appt) && (appt.status === 'CONFIRMED' || appt.status === 'COMPLETED');
    }

    function openCreate(appt: AppointmentListItem) {
        setDlg({ mode: 'create', appt });
        setRating(5);
        setComment('');
        setMsg(null);
    }

    function openEdit(appt: AppointmentListItem, r: ReviewItem) {
        setDlg({ mode: 'edit', appt, review: r });
        setRating(r.rating);
        setComment(r.comment);
        setMsg(null);
    }

    async function submitReview() {
        if (!dlg) return;

        const text = comment.trim();
        if (text.length < 2) {
            setMsg({ type: 'error', text: 'Komentarz musi mieć co najmniej 2 znaki.' });
            return;
        }
        if (rating < 1 || rating > 5) {
            setMsg({ type: 'error', text: 'Ocena musi być w zakresie 1–5.' });
            return;
        }

        setLoading(true);
        setMsg(null);
        try {
            if (dlg.mode === 'create') {
                await backend.reviews.create(dlg.appt.doctorId, {
                    appointmentId: dlg.appt.id,
                    rating,
                    comment: text,
                });
                setMsg({ type: 'success', text: 'Dodano opinię.' });
            } else {
                if (!dlg.review) throw new Error('Brak opinii do edycji');
                await backend.reviews.update(dlg.review.id, { rating, comment: text });
                setMsg({ type: 'success', text: 'Zapisano zmiany opinii.' });
            }

            setDlg(null);
            await load();
        } catch (e: any) {
            setMsg({ type: 'error', text: e?.message ?? 'Nie udało się zapisać opinii' });
        } finally {
            setLoading(false);
        }
    }

    return (
        <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                <Typography variant="h5">Moje wizyty</Typography>
                <Button variant="outlined" onClick={() => void load()} disabled={loading}>
                    Odśwież
                </Button>
            </Stack>

            {msg && (
                <Alert severity={msg.type} sx={{ mb: 2 }}>
                    {msg.text}
                </Alert>
            )}

            {items.length === 0 ? (
                <Alert severity="info">Brak wizyt.</Alert>
            ) : (
                <Stack spacing={1.5}>
                    {items.map((a) => {
                        const ended = isEnded(a);
                        const eligible = canReview(a);
                        const r = reviewByAppointmentId.get(a.id);

                        return (
                            <Paper key={a.id} variant="outlined" sx={{ p: 2 }}>
                                <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1.5}>
                                    <Box>
                                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                                            {a.doctorName}
                                        </Typography>
                                        <Typography variant="body2" sx={{ opacity: 0.9 }}>
                                            {format(new Date(a.start), 'dd.MM.yyyy HH:mm')} – {format(new Date(a.end), 'HH:mm')}
                                        </Typography>
                                        <Typography variant="body2" sx={{ opacity: 0.85 }}>
                                            {a.type} | Status: {a.status}
                                        </Typography>
                                    </Box>

                                    <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                                        {eligible && r ? (
                                            <>
                                                <Chip label={`Oceniono: ${r.rating}/5`} />
                                                <Button
                                                    variant="outlined"
                                                    onClick={() => openEdit(a, r)}
                                                    disabled={loading}
                                                >
                                                    Edytuj opinię
                                                </Button>
                                            </>
                                        ) : eligible && !r ? (
                                            <Button variant="contained" onClick={() => openCreate(a)} disabled={loading}>
                                                Oceń
                                            </Button>
                                        ) : ended ? (
                                            <Chip label="Wizyta zakończona" variant="outlined" />
                                        ) : (
                                            <Chip label="Nadchodząca" variant="outlined" />
                                        )}
                                    </Stack>
                                </Stack>
                            </Paper>
                        );
                    })}
                </Stack>
            )}

            <Dialog open={!!dlg} onClose={() => !loading && setDlg(null)} maxWidth="sm" fullWidth>
                <DialogTitle>
                    {dlg?.mode === 'edit' ? 'Edytuj opinię' : 'Dodaj opinię'}
                </DialogTitle>
                <DialogContent>
                    {dlg && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            {dlg.appt.doctorName} | {format(new Date(dlg.appt.start), 'dd.MM.yyyy HH:mm')}
                        </Alert>
                    )}

                    <Stack spacing={2}>
                        <TextField
                            label="Ocena (1–5)"
                            type="number"
                            value={rating}
                            onChange={(e) => setRating(Number(e.target.value))}
                            inputProps={{ min: 1, max: 5 }}
                            fullWidth
                        />
                        <TextField
                            label="Komentarz"
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            fullWidth
                            multiline
                            minRows={4}
                        />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDlg(null)} disabled={loading}>
                        Anuluj
                    </Button>
                    <Button variant="contained" onClick={() => void submitReview()} disabled={loading}>
                        Zapisz
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}