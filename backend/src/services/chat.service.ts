import { ModerationStatus } from '@prisma/client';
import { prisma } from '../config/db.js';
import {
  NotFoundError,
  TooManyRequestsError,
  UnprocessableEntityError,
} from '../utils/errors.js';
import type { WsHub } from '../ws/hub.js';
import { moderateChatMessage } from './ai.service.js';
import { SlidingWindowRateLimiter } from './rate-limit.service.js';

export const CHAT_RATE_LIMIT_MAX = 5;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;

export const chatRateLimiter = new SlidingWindowRateLimiter(
  CHAT_RATE_LIMIT_MAX,
  CHAT_RATE_LIMIT_WINDOW_MS
);

export interface FormattedChatMessage {
  id: number;
  matchId: string;
  user: {
    id: number;
    name: string;
    avatarUrl: string | null;
  };
  text: string;
  createdAt: string;
}

export async function listChatMessages(
  matchId: string,
  limit = 50
): Promise<FormattedChatMessage[]> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const rows = await prisma.chatMessage.findMany({
    where: {
      matchId,
      moderationStatus: ModerationStatus.approved,
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      user: { select: { id: true, name: true, avatarUrl: true } },
    },
  });

  return rows.reverse().map((row) => ({
    id: row.id,
    matchId: row.matchId,
    user: row.user,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function postChatMessage(
  userId: number,
  matchId: string,
  text: string,
  wsHub?: WsHub
): Promise<FormattedChatMessage> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) {
    throw new NotFoundError(`Match not found: ${matchId}`);
  }

  const rate = chatRateLimiter.check(`${matchId}:${userId}`);
  if (!rate.allowed) {
    const retrySeconds = Math.max(1, Math.ceil(rate.retryAfterMs / 1000));
    throw new TooManyRequestsError(
      `Chat rate limit exceeded (max ${CHAT_RATE_LIMIT_MAX} messages per 10 seconds). Retry in ${retrySeconds}s.`
    );
  }

  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    // Store blocked attempt for admin audit without broadcasting it to fans.
    await prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        text,
        moderationStatus: ModerationStatus.blocked,
        moderationReason: moderation.reason ?? 'Policy violation',
      },
    });

    throw new UnprocessableEntityError(
      moderation.reason
        ? `Message blocked by moderation: ${moderation.reason}`
        : 'Message blocked by moderation',
      { moderationSource: moderation.source }
    );
  }

  const saved = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      text,
      moderationStatus: ModerationStatus.approved,
    },
    include: {
      user: { select: { id: true, name: true, avatarUrl: true } },
    },
  });

  const formatted: FormattedChatMessage = {
    id: saved.id,
    matchId: saved.matchId,
    user: saved.user,
    text: saved.text,
    createdAt: saved.createdAt.toISOString(),
  };

  if (wsHub) {
    wsHub.broadcast(matchId, {
      type: 'chat',
      ...formatted,
    });
  }

  return formatted;
}
