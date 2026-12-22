import { z } from 'zod';

export const createChatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(500, 'Message cannot exceed 500 characters'),
});

export const chatQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type CreateChatInput = z.infer<typeof createChatSchema>;
export type ChatQuery = z.infer<typeof chatQuerySchema>;
