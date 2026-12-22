import type { RequestHandler } from 'express';
import { SlidingWindowRateLimiter } from '../services/rate-limit.service.js';
import { TooManyRequestsError } from '../utils/errors.js';

export function createApiRateLimiter(maxRequests: number, windowMs: number): RequestHandler {
  const limiter = new SlidingWindowRateLimiter(maxRequests, windowMs);

  return (req, res, next) => {
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const result = limiter.check(key);

    if (!result.allowed) {
      const retrySec = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
      res.setHeader('Retry-After', String(retrySec));
      next(new TooManyRequestsError(`Too many requests. Please retry in ${retrySec}s.`));
      return;
    }

    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    next();
  };
}
