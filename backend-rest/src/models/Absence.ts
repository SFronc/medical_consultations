import mongoose, { Schema, Types } from 'mongoose';

export interface IAbsence {
    _id: Types.ObjectId;
    doctorId: Types.ObjectId;
    start: Date;
    end: Date;
    reason?: string;
    createdAt: Date;
    updatedAt: Date;
}

const AbsenceSchema = new Schema<IAbsence>(
    {
        doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
        start: { type: Date, required: true },
        end: { type: Date, required: true },
        reason: { type: String },
    },
    { timestamps: true }
);

export const Absence = mongoose.model<IAbsence>('Absence', AbsenceSchema);