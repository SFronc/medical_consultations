import React from 'react';
import type { AuthPersistence, AuthUser } from '../shared/types';
import type { Backend } from '../services/backend/backend';

export interface AuthState {
    persistence: AuthPersistence;
    token: string | null;
    user: AuthUser | null;
}

export interface AuthContextValue extends AuthState {
    backend: Backend;
    setPersistence(p: AuthPersistence): void;
    setAuth(token: string | null, user: AuthUser | null): void;
    login(email: string, password: string): Promise<void>;
    registerPatient(email: string, password: string, nickname: string): Promise<void>;
    logout(): Promise<void>;
}

export const AuthContext = React.createContext<AuthContextValue | null>(null);