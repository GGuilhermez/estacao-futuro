import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';

export function createAuthRouter({ authService = defaultAuthService } = {}) {
  const router = Router();
  const controller = createAuthController(authService);
  const authenticate = requireAuthentication(authService.authenticateAccessToken);

  router.post('/login', controller.login);
  router.get('/me', authenticate, controller.me);
  router.post('/logout', authenticate, controller.logout);

  return router;
}
