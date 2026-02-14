import mongoose, { Schema, Types } from 'mongoose';

export interface IDoctor {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    fullName: string;
    specializations: string[];
    slotMinutes: number;
    createdAt: Date;
    updatedAt: Date;
}

const DoctorSchema = new Schema<IDoctor>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
        fullName: { type: String, required: true },
        specializations: { type: [String], required: true, default: [] },
        slotMinutes: { type: Number, required: true, default: 30, min: 5, max: 180 },
    },
    { timestamps: true }
);

export const Doctor = mongoose.model<IDoctor>('Doctor', DoctorSchema);