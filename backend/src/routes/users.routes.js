import { Router } from 'express';
import { authorizeProfiles } from '../middlewares/authorizeProfiles.middleware.js';
import { requireAuthentication } from '../middlewares/requireAuthentication.middleware.js';
import { authService as defaultAuthService } from '../services/auth.service.js';
import { usersService as defaultUsersService } from '../services/users.service.js';
import { createUsersController } from '../controllers/users.controller.js';

export function createUsersRouter({
  authService = defaultAuthService,
  usersService = defaultUsersService,
} = {}) {
  const router = Router();
  const controller = createUsersController(usersService);
  const authenticate = requireAuthentication(authService.authenticateAccessToken);
  const authorizeAdministrator = authorizeProfiles('ADMINISTRADOR');

  router.use(authenticate, authorizeAdministrator);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.getById);
  router.patch('/:id/status', controller.updateStatus);
  router.patch('/:id', controller.update);

  return router;
}
