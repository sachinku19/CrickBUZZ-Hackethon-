import type { Request, Response } from 'express';
import { listChatMessages, postChatMessage } from '../services/chat.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import type { ChatQuery, CreateChatInput } from '../validators/chat.validator.js';
import type { WsHub } from '../ws/hub.js';

export async function listChatController(req: Request, res: Response): Promise<void> {
  const matchId = String(req.params.id);
  const { limit } = req.query as unknown as ChatQuery;
  const messages = await listChatMessages(matchId, limit);
  res.status(200).json({ messages });
}

export async function postChatController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  const matchId = String(req.params.id);
  const { text } = req.body as CreateChatInput;
  const wsHub = req.app.locals.wsHub as WsHub | undefined;

  const message = await postChatMessage(req.user.id, matchId, text, wsHub);
  res.status(201).json({ message });
}
