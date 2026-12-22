import type { Request, Response } from 'express';
import { getUserProfile, loginUser, signupUser } from '../services/auth.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import type { LoginInput, SignupInput } from '../validators/auth.validator.js';

export async function signupController(req: Request, res: Response): Promise<void> {
  const result = await signupUser(req.body as SignupInput);
  res.status(201).json(result);
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const result = await loginUser(req.body as LoginInput);
  res.status(200).json(result);
}

export async function meController(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  const user = await getUserProfile(req.user.id);
  res.status(200).json({ user });
}

export async function adminCheckController(req: Request, res: Response): Promise<void> {
  res.status(200).json({
    ok: true,
    message: 'Admin access verified',
    role: req.user?.role,
  });
}
