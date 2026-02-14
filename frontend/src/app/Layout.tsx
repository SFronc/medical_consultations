import React from "react";
import {
    AppBar,
    Box,
    Button,
    Container,
    Toolbar,
    Typography,
} from "@mui/material";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { Link as RouterLink } from "react-router-dom";

export function Layout({ children }: { children: React.ReactNode }) {
    const { user, logout } = useAuth();
    const nav = useNavigate();

    const linkBtn = (to: string, label: string) => (
        <Button
            color="inherit"
            component={Link as any}
            to={to}
            sx={{ textTransform: "none" }}
        >
            {label}
        </Button>
    );

    return (
        <Box sx={{ flexGrow: 1 }}>
            <AppBar position="static">
                <Toolbar>
                    <Typography variant="h6" sx={{ flexGrow: 1 }}>
                        <Button
                            color="inherit"
                            component={Link as any}
                            to="/"
                            sx={{ textTransform: "none", fontWeight: 600 }}
                        >
                            Konsultacje
                        </Button>
                    </Typography>

                    {linkBtn("/doctors", "Lekarze")}

                    {user?.roles.includes("PATIENT") && (
                        <>
                            {linkBtn("/cart", "Koszyk")}
                            {linkBtn("/my-visits", "Moje wizyty")}
                        </>
                    )}

                    {user?.roles.includes("DOCTOR") && (
                        <Button component={RouterLink} to="/doctor/calendar" variant="text">
                            Mój kalendarz
                        </Button>
                    )}

                    {user?.roles.includes("DOCTOR") && (
                        <>
                            {linkBtn("/doctor/calendar", "Mój kalendarz")}
                            {linkBtn("/doctor", "Panel lekarza")}
                            {linkBtn("/doctor/schedule", "Grafik")}
                        </>
                    )}

                    {user?.roles.includes("ADMIN") && linkBtn("/admin", "Admin")}

                    {!user && linkBtn("/login", "Zaloguj")}

                    {user && (
                        <Button
                            color="inherit"
                            sx={{ textTransform: "none" }}
                            onClick={async () => {
                                await logout();
                                nav("/");
                            }}
                        >
                            Wyloguj ({user.nickname})
                        </Button>
                    )}
                </Toolbar>
            </AppBar>

            <Container sx={{ py: 3 }}>{children}</Container>
        </Box>
    );
}