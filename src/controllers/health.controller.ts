import type { Request, Response, NextFunction } from 'express';
import { formatHealth } from '../utils/api-response.js';

export const getHealth = (_req: Request, res: Response, next: NextFunction): void => {
    try {
        const now = new Date();
        const health = {
            status: 'healthy',
            timestamp: now.toISOString(),
        };

        res.status(200).json(formatHealth(health, now));
    } catch (err) {
        next(err);
    }
};
