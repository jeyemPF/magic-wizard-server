import { matchmakingRouter } from './matchmaking.routes.js';
import { lobbyRouter } from './lobby.routes.js';
import { accountRouter } from './accounts.routes.js';
import { Router } from 'express';
import { healthRouter } from './health.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/lobbies', lobbyRouter);
apiRouter.use('/accounts', accountRouter);

apiRouter.use('/matchmaking', matchmakingRouter);
