import dotenv from 'dotenv';

dotenv.config();

function requireEnv(name: string, fallback?: string): string {
    const v = process.env[name] ?? fallback;
    if (!v) throw new Error(`Missing env var: ${name}`);
    return v;
}

export const env = {
    port: Number(process.env.PORT ?? 4000),
    corsOrigin: requireEnv('CORS_ORIGIN', 'http://localhost:5173'),

    mongoUri: requireEnv('MONGODB_URI'),

    jwtAccessSecret: requireEnv('JWT_ACCESS_SECRET', 'change_me_access'),
    jwtRefreshSecret: requireEnv('JWT_REFRESH_SECRET', 'change_me_refresh'),
    jwtAccessTtlSeconds: Number(process.env.JWT_ACCESS_TTL_SECONDS ?? 900),
    jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS ?? 30),

    cookieName: process.env.REFRESH_COOKIE_NAME ?? 'refresh_token',
    cookieSecure: (process.env.COOKIE_SECURE ?? 'false').toLowerCase() === 'true',

    seedAdminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@demo.local',
    seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!',

    refreshCookieSessionOnly: (process.env.REFRESH_COOKIE_SESSION_ONLY ?? 'true').toLowerCase() === 'true',
};