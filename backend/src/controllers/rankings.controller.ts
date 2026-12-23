import type { Request, Response } from 'express';
import { getRankingsData } from '../services/rankings.service.js';

export async function getRankingsController(req: Request, res: Response): Promise<void> {
  const format = typeof req.query.format === 'string' ? req.query.format : undefined;
  const data = await getRankingsData(format);
  res.json(data);
}
