import { z } from 'zod';

export const matchIdParamSchema = z.object({
  id: z.string().trim().min(1).max(64),
});

export const ballsQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const simulateBodySchema = z
  .object({
    count: z.coerce.number().int().min(1).max(12).default(1),
    runsOffBat: z.coerce.number().int().min(0).max(6).optional(),
    extraRuns: z.coerce.number().int().min(0).max(5).optional(),
    extraType: z.enum(['none', 'wide', 'no_ball', 'bye', 'leg_bye']).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.enum(['bowled', 'caught', 'lbw', 'run_out', 'stumped', 'hit_wicket']).nullable().optional(),
  })
  .optional()
  .default({ count: 1 });

export type BallsQuery = z.infer<typeof ballsQuerySchema>;
export type SimulateBody = z.infer<typeof simulateBodySchema>;
