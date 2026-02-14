import React, { useState } from 'react';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';

export function LoginPage() {
    const { login } = useAuth();
    const nav = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);

    return (
        <Box maxWidth={420}>
            <Typography variant="h5" gutterBottom>Logowanie</Typography>
            <Paper sx={{ p: 2 }}>
                <Stack spacing={2}>
                    {error && <Alert severity="error">{error}</Alert>}
                    <TextField label="Email" value={email} onChange={e => setEmail(e.target.value)} fullWidth />
                    <TextField label="Hasło" type="password" value={password} onChange={e => setPassword(e.target.value)} fullWidth />
                    <Button variant="contained" onClick={async () => {
                        try {
                            setError(null);
                            await login(email, password);
                            nav('/');
                        } catch (e: any) {
                            setError(e?.message ?? 'Błąd logowania');
                        }
                    }}>Zaloguj</Button>
                    <Typography variant="body2">
                        Nie masz konta? <Link to="/register">Zarejestruj się jako pacjent</Link>
                    </Typography>
                </Stack>
            </Paper>
        </Box>
    );
}