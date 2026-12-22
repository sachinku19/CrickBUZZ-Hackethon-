import { z } from 'zod';

export const playerIdParamSchema = z.object({
  playerId: z.coerce.number().int().positive(),
});

export const teamIdParamSchema = z.object({
  teamId: z.coerce.number().int().positive(),
});

export const updateMatchStatusSchema = z.object({
  status: z.enum(['upcoming', 'live', 'innings_break', 'completed']),
});

export const blockedChatQuerySchema = z.object({
  matchId: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type UpdateMatchStatusInput = z.infer<typeof updateMatchStatusSchema>;
export type BlockedChatQuery = z.infer<typeof blockedChatQuerySchema>;
