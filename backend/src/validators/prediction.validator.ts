import { z } from 'zod';

export const predictionBucketValues = ['0-5', '6-10', '11+'] as const;
export type BucketLabel = (typeof predictionBucketValues)[number];

export const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(predictionBucketValues),
});

export type CreatePredictionInput = z.infer<typeof createPredictionSchema>;
