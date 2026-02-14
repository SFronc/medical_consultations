import { connectDb, disconnectDb } from './config/db';
import { env } from './config/env';
import { User } from './models/User';
import { Doctor } from './models/Doctor';
import { AvailabilityRule } from './models/AvailabilityRule';
import { AppConfig } from './models/AppConfig';
import { hashPassword } from './utils/password';
import { v4 as uuid } from 'uuid';

async function run() {
    await connectDb();

    if (!(await AppConfig.findOne())) {
        await AppConfig.create({ authPersistence: 'session' });
    }

    const adminEmail = env.seedAdminEmail.toLowerCase();
    let admin = await User.findOne({ email: adminEmail });
    if (!admin) {
        const passwordHash = await hashPassword(env.seedAdminPassword);
        admin = await User.create({
            email: adminEmail,
            passwordHash,
            nickname: 'Admin',
            roles: ['ADMIN'],
            isBanned: false,
            currentSessionId: uuid(),
        });
        console.log('Created admin:', admin.email);
    } else {
        console.log('Admin exists:', admin.email);
    }

    const demoDocs = [
        { email: 'doc1@demo.local', nickname: 'Doc1', fullName: 'Dr Anna Kowalska', specializations: ['Kardiologia', 'Interna'], slotMinutes: 30 },
        { email: 'doc2@demo.local', nickname: 'Doc2', fullName: 'Dr Jan Nowak', specializations: ['Dermatologia'], slotMinutes: 20 },
    ];

    for (const d of demoDocs) {
        let u = await User.findOne({ email: d.email });
        if (!u) {
            u = await User.create({
                email: d.email,
                passwordHash: await hashPassword('Doctor123!'),
                nickname: d.nickname,
                roles: ['DOCTOR'],
                isBanned: false,
                currentSessionId: uuid(),
            });
            console.log('Created doctor user:', d.email);
        }

        let doc = await Doctor.findOne({ userId: u._id });
        if (!doc) {
            doc = await Doctor.create({ userId: u._id, fullName: d.fullName, specializations: d.specializations, slotMinutes: d.slotMinutes });
            console.log('Created doctor profile:', doc.fullName);

            const startDate = new Date(); startDate.setHours(0, 0, 0, 0);
            const endDate = new Date(); endDate.setMonth(endDate.getMonth() + 6); endDate.setHours(0, 0, 0, 0);
            await AvailabilityRule.create({
                doctorId: doc._id,
                kind: 'CYCLIC',
                startDate,
                endDate,
                weekdays: [1, 2, 3, 4, 5],
                timeRanges: [
                    { startMinutes: 8 * 60, endMinutes: 12 * 60 },
                    { startMinutes: 13 * 60, endMinutes: 16 * 60 },
                ],
            });
        }
    }

    await disconnectDb();
    console.log('Seed done');
}

run().catch((e) => {
    console.error(e);
    process.exit(1);
});