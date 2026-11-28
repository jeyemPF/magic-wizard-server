import express from 'express';
import cors from 'cors';
import { getCorsOrigins } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { notFoundMiddleware } from './middleware/not-found.middleware.js';
import { errorMiddleware } from './middleware/error.middleware.js';

export const app = express();

app.disable('x-powered-by');
const origins = getCorsOrigins();
app.options(['/api/v1/matchmaking', '/api/v1/accounts/{*path}', '/api/v1/lobbies', '/api/v1/lobbies/{*path}'],  cors({ origin: origins }));
app.use(cors({ origin: origins, preflightContinue: true }));
app.use(express.json());
app.use('/api/v1', apiRouter);
app.use(notFoundMiddleware);
app.use(errorMiddleware);
