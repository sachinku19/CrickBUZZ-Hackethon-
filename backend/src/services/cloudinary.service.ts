import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

if (env.cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export interface UploadedImageResult {
  url: string;
  publicId: string;
}

export function isCloudinaryConfigured(): boolean {
  return env.cloudinaryEnabled;
}

function assertConfigured(): void {
  if (!env.cloudinaryEnabled) {
    throw new AppError(
      503,
      'CLOUDINARY_NOT_CONFIGURED',
      'Cloudinary credentials are missing in backend/.env'
    );
  }
}

export async function uploadImageFromBuffer(
  buffer: Buffer,
  subFolder: 'players' | 'teams' | 'avatars'
): Promise<UploadedImageResult> {
  assertConfigured();

  try {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${env.CLOUDINARY_FOLDER}/${subFolder}`,
          resource_type: 'image',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (err, res) => {
          if (err || !res) {
            return reject(err ?? new Error('Cloudinary upload returned empty response'));
          }
          resolve(res);
        }
      );
      stream.end(buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
    };
  } catch (err) {
    const cldMsg =
      typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'Upload to Cloudinary failed';

    throw new AppError(
      502,
      'CLOUDINARY_UPLOAD_FAILED',
      `Cloudinary rejected the upload: ${cldMsg}. Check CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env.`
    );
  }
}

export async function deleteImage(publicId: string): Promise<void> {
  if (!env.cloudinaryEnabled || !publicId) return;
  await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
}
