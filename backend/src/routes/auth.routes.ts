import { Router } from 'express';
import {
  adminCheckController,
  loginController,
  meController,
  signupController,
} from '../controllers/auth.controller.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { loginSchema, signupSchema } from '../validators/auth.validator.js';

const router = Router();

// Required contract:
// POST /api/auth/signup { email, password, name } -> { token, user }
router.post('/signup', validateRequest({ body: signupSchema }), asyncHandler(signupController));

// POST /api/auth/login { email, password } -> { token, user }
router.post('/login', validateRequest({ body: loginSchema }), asyncHandler(loginController));

// Protected profile check
router.get('/me', authenticate, asyncHandler(meController));

// Protected admin RBAC verification endpoint
router.get('/admin-check', authenticate, requireRole('admin'), asyncHandler(adminCheckController));

export default router;
