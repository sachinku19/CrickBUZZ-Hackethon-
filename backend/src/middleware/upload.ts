import multer from 'multer';
import type { RequestHandler } from 'express';
import { BadRequestError } from '../utils/errors.js';

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(new BadRequestError('Only JPEG, PNG, or WebP images are allowed'));
    }
    callback(null, true);
  },
});

export const uploadSingleImage: RequestHandler = (req, res, next) => {
  upload.single('image')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new BadRequestError('Image file must be 5 MB or smaller'));
        return;
      }
      next(new BadRequestError(err.message));
      return;
    }
    next(err);
  });
};
