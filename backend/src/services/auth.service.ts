import { Prisma, UserRole } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/db.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { signAccessToken } from '../utils/jwt.js';
import type { LoginInput, SignupInput } from '../validators/auth.validator.js';

const BCRYPT_SALT_ROUNDS = 10;

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  avatarUrl: string | null;
  createdAt: Date;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  avatarUrl: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export async function signupUser(input: SignupInput): Promise<AuthResponse> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);

  // Security invariant: public signup always assigns the 'fan' role server-side.
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      role: UserRole.fan,
    },
    select: publicUserSelect,
  });

  const token = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  return { token, user };
}

export async function loginUser(input: LoginInput): Promise<AuthResponse> {
  const record = await prisma.user.findUnique({
    where: { email: input.email },
    select: {
      ...publicUserSelect,
      passwordHash: true,
    },
  });

  if (!record) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(input.password, record.passwordHash);
  if (!passwordMatches) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const { passwordHash: _ignored, ...user } = record;
  const token = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  return { token, user };
}

export async function getUserProfile(userId: number): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: publicUserSelect,
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user;
}
