import mongoose, { Schema, Types } from 'mongoose';

export type AppointmentStatus = 'RESERVED' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'BUSY';

export interface IPatientSnapshot {
    fullName: string;
    sex: 'M' | 'F' | 'X';
    age: number;
}

export interface IUploadedDocument {
    name: string;
    url: string;
}

export interface IAppointment {
    _id: Types.ObjectId;
    doctorId: Types.ObjectId;
    patientId: Types.ObjectId;
    start: Date;
    end: Date;
    type: string;

    patient: IPatientSnapshot;

    notes?: string;
    documents: IUploadedDocument[];

    status: AppointmentStatus;

    reservedUntil?: Date;

    doctorHiddenAt?: Date;

    createdAt: Date;
    updatedAt: Date;
}

const PatientSchema = new Schema<IPatientSnapshot>(
    {
        fullName: { type: String, required: true },
        sex: { type: String, enum: ['M', 'F', 'X'], required: true },
        age: { type: Number, required: true, min: 0, max: 120 },
    },
    { _id: false }
);

const DocumentSchema = new Schema<IUploadedDocument>(
    {
        name: { type: String, required: true },
        url: { type: String, required: true },
    },
    { _id: false }
);

const AppointmentSchema = new Schema<IAppointment>(
    {
        doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
        patientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },

        start: { type: Date, required: true, index: true },
        end: { type: Date, required: true },

        type: { type: String, required: true },

        patient: { type: PatientSchema, required: true },
        notes: { type: String },
        documents: { type: [DocumentSchema], required: true, default: [] },

        status: { type: String, enum: ['RESERVED', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'BUSY'], required: true },

        reservedUntil: { type: Date },

        doctorHiddenAt: { type: Date },
    },
    { timestamps: true }
);

AppointmentSchema.index({ doctorId: 1, start: 1 });
AppointmentSchema.index({ doctorId: 1, end: 1 });
AppointmentSchema.index({ patientId: 1, start: 1 });

export const Appointment = mongoose.model<IAppointment>('Appointment', AppointmentSchema);
