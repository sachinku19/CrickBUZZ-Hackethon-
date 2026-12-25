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

export const conductTossSchema = z.object({
  winnerTeamId: z.coerce.number().int().positive().optional(),
  decision: z.enum(['bat', 'bowl']).optional(),
  startLive: z.boolean().optional().default(true),
});

export type UpdateMatchStatusInput = z.infer<typeof updateMatchStatusSchema>;
export type BlockedChatQuery = z.infer<typeof blockedChatQuerySchema>;
export type ConductTossInput = z.infer<typeof conductTossSchema>;
