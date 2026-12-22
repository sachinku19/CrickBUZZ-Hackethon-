import type { Request, Response } from 'express';
import { askTheMatch } from '../services/ask.service.js';
import type { AskQuestionInput } from '../validators/ask.validator.js';

export async function askMatchController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { question } = req.body as AskQuestionInput;

  const { answer } = await askTheMatch(matchId, question);
  // Required contract: POST /api/matches/:id/ask { question } -> { "answer": "..." }
  res.status(200).json({ answer });
}
