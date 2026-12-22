import { z } from 'zod';

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question is too short')
    .max(300, 'Question cannot exceed 300 characters'),
});

export type AskQuestionInput = z.infer<typeof askQuestionSchema>;
