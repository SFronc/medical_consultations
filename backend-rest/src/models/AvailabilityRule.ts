import mongoose, { Schema, Types } from 'mongoose';

export type AvailabilityKind = 'CYCLIC' | 'ONCE';

export interface ITimeRange {
    startMinutes: number;
    endMinutes: number;
}

export interface IAvailabilityRule {
    _id: Types.ObjectId;
    doctorId: Types.ObjectId;
    kind: AvailabilityKind;
    startDate: Date;
    endDate: Date;
    weekdays: number[];
    date?: Date;
    timeRanges: ITimeRange[];
    createdAt: Date;
    updatedAt: Date;
}

const TimeRangeSchema = new Schema<ITimeRange>(
    {
        startMinutes: { type: Number, required: true, min: 0, max: 1440 },
        endMinutes: { type: Number, required: true, min: 0, max: 1440 },
    },
    { _id: false }
);

const AvailabilityRuleSchema = new Schema<IAvailabilityRule>(
    {
        doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
        kind: { type: String, enum: ['CYCLIC', 'ONCE'], required: true },
        startDate: { type: Date, required: true },
        endDate: { type: Date, required: true },
        weekdays: { type: [Number], required: true, default: [] },
        date: { type: Date },
        timeRanges: { type: [TimeRangeSchema], required: true, default: [] },
    },
    { timestamps: true }
);

export const AvailabilityRule = mongoose.model<IAvailabilityRule>('AvailabilityRule', AvailabilityRuleSchema);