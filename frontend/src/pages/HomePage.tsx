import React from 'react';
import { Alert, Box, Paper, Typography } from '@mui/material';
import { useAuth } from '../auth/useAuth';

export function HomePage() {
    const { user } = useAuth();
    return (
        <Box>
            <Typography variant="h4" gutterBottom>Konsultacje lekarskie</Typography>
            <Paper sx={{ p: 2 }}>
                {!user && <Alert severity="info">Zaloguj się, aby rezerwować wizyty lub przeglądać grafiki lekarzy.</Alert>}
                {user && <Alert severity="success">Zalogowano jako {user.nickname} ({user.roles.join(', ')}).</Alert>}
            </Paper>
        </Box>
    );
}