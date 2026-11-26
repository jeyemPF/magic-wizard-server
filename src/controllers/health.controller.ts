import type { Request, Response, NextFunction } from 'express';
import { createApiResponse } from '../utils/api-response.js';

export const getHealth = (_req: Request, res: Response, next: NextFunction): void => {
    try {
        const now = new Date();
        res.status(200).json(createApiResponse({
            type: 'SUCCESS',
            message: 'API is running successfully',
            messageType: 'SUCCESSFULLY_FETCHED',
            className: 'HealthController',
            methodName: 'getHealth',
            data: {
                status: 'healthy',
                timestamp: now.toISOString(),
            },
            code: 'S0001',
        }, now));
    } catch (err) {
        next(err);
    }
};

