import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
import { Layout } from "./Layout";
import { ProtectedRoute } from "../components/ProtectedRoute";

import { HomePage } from "../pages/HomePage";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { DoctorsPage } from "../pages/DoctorsPage";
import { DoctorSchedulePage } from "../pages/DoctorSchedulePage";
import { CartPage } from "../pages/CartPage";
import { MyVisitsPage } from "../pages/MyVisitsPage";
import { DoctorDashboardPage } from "../pages/DoctorDashboardPage";
import { DoctorManageSchedulePage } from "../pages/DoctorManageSchedulePage";
import { AdminPage } from "../pages/AdminPage";
import { DoctorMyCalendarPage } from "../pages/DoctorMyCalendarPage";

const theme = createTheme();

export function App() {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <BrowserRouter>
                <Layout>
                    <Routes>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/doctors" element={<DoctorsPage />} />
                        <Route
                            path="/doctors/:id"
                            element={
                                <ProtectedRoute roles={["PATIENT", "DOCTOR", "ADMIN"]}>
                                    <DoctorSchedulePage />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/cart"
                            element={
                                <ProtectedRoute roles={["PATIENT"]}>
                                    <CartPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/my-visits"
                            element={
                                <ProtectedRoute roles={["PATIENT"]}>
                                    <MyVisitsPage />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/doctor"
                            element={
                                <ProtectedRoute roles={["DOCTOR"]}>
                                    <DoctorDashboardPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/doctor/schedule"
                            element={
                                <ProtectedRoute roles={["DOCTOR"]}>
                                    <DoctorManageSchedulePage />
                                </ProtectedRoute>
                            }
                        />

                        <Route
                            path="/admin"
                            element={
                                <ProtectedRoute roles={["ADMIN"]}>
                                    <AdminPage />
                                </ProtectedRoute>
                            }
                        />

                        <Route path="*" element={<HomePage />} />

                        <Route path="/doctor/calendar" element={<DoctorMyCalendarPage />} />
                    </Routes>
                </Layout>
            </BrowserRouter>
        </ThemeProvider>
    );
}