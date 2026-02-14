import React, { useState } from 'react';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

export function RegisterPage() {
    const { registerPatient } = useAuth();
    const nav = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [nickname, setNick] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);

    return (
        <Box maxWidth={420}>
            <Typography variant="h5" gutterBottom>Rejestracja pacjenta</Typography>
            <Paper sx={{ p: 2 }}>
                <Stack spacing={2}>
                    {error && <Alert severity="error">{error}</Alert>}
                    {ok && <Alert severity="success">{ok}</Alert>}
                    <TextField label="Email" value={email} onChange={e => setEmail(e.target.value)} fullWidth />
                    <TextField label="Nick" value={nickname} onChange={e => setNick(e.target.value)} fullWidth />
                    <TextField label="Hasło" type="password" value={password} onChange={e => setPassword(e.target.value)} fullWidth />
                    <Button variant="contained" onClick={async () => {
                        try {
                            setError(null);
                            await registerPatient(email, password, nickname);
                            setOk('Konto utworzone. Możesz się zalogować.');
                            setTimeout(() => nav('/login'), 400);
                        } catch (e: any) {
                            setError(e?.message ?? 'Błąd rejestracji');
                        }
                    }}>Załóż konto</Button>
                    <Typography variant="body2">
                        Masz już konto? <Link to="/login">Zaloguj się</Link>
                    </Typography>
                </Stack>
            </Paper>
        </Box>
    );
}