import express from 'express';
import cors from 'cors';
import { getCorsOrigins } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { notFoundMiddleware } from './middleware/not-found.middleware.js';
import { errorMiddleware } from './middleware/error.middleware.js';

export const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: getCorsOrigins(), preflightContinue: true }));
app.use(express.json());
app.use('/api/v1', apiRouter);
app.use(notFoundMiddleware);
app.use(errorMiddleware);
