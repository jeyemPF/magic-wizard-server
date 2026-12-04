import { Router } from 'express';
import { handleAccount, logout, profile } from '../controllers/accounts.controller.js';
import {
    accountRequestLimit,
    loginLimit,
    registrationLimit,
} from '../middleware/account-rate-limit.middleware.js';

export const accountRouter = Router();

accountRouter.post('/register', accountRequestLimit, registrationLimit, handleAccount('register'));
accountRouter.post('/login', accountRequestLimit, loginLimit, handleAccount('login'));
accountRouter.delete('/session', accountRequestLimit, logout);

accountRouter.get('/me', profile);
