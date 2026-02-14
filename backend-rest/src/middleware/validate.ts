import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { badRequest } from '../utils/http';

export function validateBody<T>(schema: ZodSchema<T>) {
    return (req: Request, _res: Response, next: NextFunction) => {
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) return next(badRequest('Validation failed', parsed.error.flatten()));
        (req as any).validatedBody = parsed.data;
        return next();
    };
}