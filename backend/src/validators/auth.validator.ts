import { z } from 'zod';

export const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(191).transform((v) => v.toLowerCase()),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password is too long'),
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(120, 'Name is too long'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(191).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(128),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
