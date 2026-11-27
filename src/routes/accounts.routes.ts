import { createErrorResponse } from '../utils/api-response.js';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { handleAccount, logout } from '../controllers/accounts.controller.js';

export const accountRouter = Router();
accountRouter.use(  rateLimit({  windowMs: 60000,  limit: 15, standardHeaders: 'draft-7', legacyHeaders: false, message: () => createErrorResponse('RATE_LIMITED'), }));
accountRouter.post('/register', handleAccount('register'));
accountRouter.post('/login', handleAccount('login'));
accountRouter.delete('/session', logout);
