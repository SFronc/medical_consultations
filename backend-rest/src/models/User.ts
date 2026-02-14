import mongoose, { Schema, Types } from 'mongoose';
import { Role } from '../utils/jwt';

export interface IUser {
    _id: Types.ObjectId;
    email: string;
    passwordHash: string;
    nickname: string;
    roles: Role[];
    isBanned: boolean;
    currentSessionId: string;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
    {
        email: { type: String, required: true, unique: true, index: true, lowercase: true },
        passwordHash: { type: String, required: true },
        nickname: { type: String, required: true },
        roles: { type: [String], required: true },
        isBanned: { type: Boolean, default: false },
        currentSessionId: { type: String, required: true },
    },
    { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);