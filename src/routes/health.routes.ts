import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.js';

export const healthRouter = Router();

healthRouter.get('/', getHealth);

const allowedMethods = 'GET, HEAD, OPTIONS';

healthRouter.options('/', (_req, res) => {
    res.set('Allow', allowedMethods).send(allowedMethods);
});

healthRouter.all('/', (_req, res, next) => {
    res.set('Allow', allowedMethods);
    next(Object.assign(new Error('Method Not Allowed'), { status: 405 }));
});
