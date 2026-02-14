import React from 'react';
import { Navigate } from 'react-router-dom';
import type { Role } from '../shared/types';
import { useAuth } from '../auth/useAuth';

export function ProtectedRoute({ children, roles }: { children: React.ReactElement; roles?: Role[] }) {
    const { user } = useAuth();
    if (!user) return <Navigate to="/login" replace />;
    if (roles && roles.length > 0) {
        const ok = roles.some(r => user.roles.includes(r));
        if (!ok) return <Navigate to="/" replace />;
    }
    return children;
}