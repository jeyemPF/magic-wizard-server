import { lobbyRouter } from './lobby.routes.js';
import { accountRouter } from '../arena/accounts.js';
import { Router } from 'express';
import { healthRouter } from './health.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);

apiRouter.use('/lobbies', lobbyRouter);
apiRouter.use('/accounts', accountRouter);
