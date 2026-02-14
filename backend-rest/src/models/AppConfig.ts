import mongoose, { Schema, Types } from 'mongoose';

export type AuthPersistence = 'memory' | 'session' | 'local';

export interface IAppConfig {
    _id: Types.ObjectId;
    authPersistence: AuthPersistence;
    createdAt: Date;
    updatedAt: Date;
}

const AppConfigSchema = new Schema<IAppConfig>(
    {
        authPersistence: { type: String, enum: ['memory', 'session', 'local'], required: true, default: 'session' },
    },
    { timestamps: true }
);

export const AppConfig = mongoose.model<IAppConfig>('AppConfig', AppConfigSchema);