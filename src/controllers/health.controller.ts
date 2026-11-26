import type { Request, Response, NextFunction } from 'express';

export const getHealth = (_req: Request, res: Response, next: NextFunction): void => {
    try {
        res.status(200).json({
            success: true,
            message: 'API is running successfully',
            data: {
                status: 'healthy',
                timestamp: new Date().toISOString(),
            },
        });
    } catch (err) {
        next(err);
    }
};
