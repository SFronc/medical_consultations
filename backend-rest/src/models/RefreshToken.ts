import mongoose, { Schema, Types } from 'mongoose';

export interface IRefreshToken {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    sessionId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt?: Date;
    replacedByTokenId?: Types.ObjectId;
    createdAt: Date;
    updatedAt: Date;
}

const RefreshTokenSchema = new Schema<IRefreshToken>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        sessionId: { type: String, required: true, index: true },
        tokenHash: { type: String, required: true },
        expiresAt: { type: Date, required: true, index: true },
        revokedAt: { type: Date },
        replacedByTokenId: { type: Schema.Types.ObjectId, ref: 'RefreshToken' },
    },
    { timestamps: true }
);

RefreshTokenSchema.index({ userId: 1, sessionId: 1 });

export const RefreshToken = mongoose.model<IRefreshToken>('RefreshToken', RefreshTokenSchema);