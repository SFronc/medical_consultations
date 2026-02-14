import mongoose from 'mongoose';

export function idOf(v: any): string {
    if (!v) return '';
    if (typeof v === 'string') return v;
    if (v instanceof mongoose.Types.ObjectId) return v.toString();
    if (v._id) return String(v._id);
    return String(v);
}

export function pickUserDto(u: any) {
    return {
        id: idOf(u._id),
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        banned: !!u.banned,
        doctorId: u.doctorId ? idOf(u.doctorId) : undefined
    };
}

export function pickDoctorDto(d: any) {
    return {
        id: idOf(d._id),
        fullName: d.fullName,
        specializations: d.specializations ?? [],
        slotMinutes: d.slotMinutes,
        ratingAvg: d.ratingAvg ?? 0,
        ratingCount: d.ratingCount ?? 0
    };
}