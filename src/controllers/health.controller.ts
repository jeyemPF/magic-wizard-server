import type { Request, Response, NextFunction } from 'express';
import { createSuccessResponse } from '../utils/api-response.js';

const formatHealth = createSuccessResponse('fetched', 'API is running successfully');

export const getHealth = (_req: Request, res: Response, next: NextFunction): void => {
    try {
        const now = new Date();
        res.status(200).json(
            formatHealth(
                {
                    status: 'healthy',
                    timestamp: now.toISOString(),
                },
                now
            )
        );
    } catch (err) {
        next(err);
    }
};
