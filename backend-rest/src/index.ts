import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import path from 'path';

import { env } from './config/env';
import { connectDb } from './config/db';
import { errorHandler } from './middleware/errors';

import { authRouter } from './routes/auth';
import { doctorsRouter } from './routes/doctors';
import { appointmentsRouter } from './routes/appointments';
import { doctorMeRouter } from './routes/doctorMe';
import { reviewsRouter } from './routes/reviews';
import { adminRouter } from './routes/admin';
import { configRouter } from './routes/config';
import { eventsRouter } from './routes/events';
import { filesRouter } from './routes/files';

async function main() {
    await connectDb();
    const app = express();

    app.use(helmet());
    app.use(compression());
    app.use(morgan('dev'));

    app.use(
        cors({
            origin: env.corsOrigin,
            credentials: true,
        })
    );

    app.use(cookieParser());
    app.use(express.json({ limit: '5mb' }));

    app.get('/health', (_req, res) => res.json({ ok: true }));

    app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

    app.use('/config', configRouter);
    app.use('/auth', authRouter);
    app.use('/doctors', doctorsRouter);
    app.use('/appointments', appointmentsRouter);
    app.use('/doctor', doctorMeRouter);
    app.use('/reviews', reviewsRouter);
    app.use('/admin', adminRouter);
    app.use('/events', eventsRouter);
    app.use('/files', filesRouter);

    app.use(errorHandler);

    app.listen(env.port, () => {
        console.log(`REST API listening on http://localhost:${env.port}`);
    });
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});