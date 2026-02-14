import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuid } from 'uuid';
import { requireAuth } from '../middleware/auth';

export const filesRouter = Router();

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, path.join(__dirname, '..', '..', 'uploads')),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname) || '.bin';
        cb(null, `${uuid()}${ext}`);
    },
});

const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

filesRouter.post('/upload', requireAuth, upload.single('file'), (req, res) => {
    const f = req.file!;
    const url = `/uploads/${f.filename}`;
    res.json({ url, name: f.originalname });
});