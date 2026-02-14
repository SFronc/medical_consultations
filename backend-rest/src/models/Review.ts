import mongoose, { Schema, Types } from 'mongoose';

export interface IReviewReply {
    text: string;
    repliedAt: Date;
    doctorUserId: Types.ObjectId;
}

export interface IReview {
    _id: Types.ObjectId;
    doctorId: Types.ObjectId;
    patientId: Types.ObjectId;
    appointmentId: Types.ObjectId;
    rating: number;
    comment: string;
    reply?: IReviewReply;
    deletedAt?: Date;
    deletedByAdminId?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const ReplySchema = new Schema<IReviewReply>(
    {
        text: { type: String, required: true },
        repliedAt: { type: Date, required: true },
        doctorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    },
    { _id: false }
);

const ReviewSchema = new Schema<IReview>(
    {
        doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
        patientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        appointmentId: { type: Schema.Types.ObjectId, ref: 'Appointment', required: true, unique: true, index: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
        comment: { type: String, required: true },
        reply: { type: ReplySchema },
        deletedAt: { type: Date },
        deletedByAdminId: { type: Schema.Types.ObjectId, ref: 'User' },
    },
    { timestamps: true }
);

export const Review = mongoose.model<IReview>('Review', ReviewSchema);