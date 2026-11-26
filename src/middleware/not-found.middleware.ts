import type { Request, Response } from 'express';
import { createApiResponse, resourceNotFound } from '../utils/api-response.js';

export const notFoundMiddleware = (_req: Request, res: Response): void => {
    const { status, code, message, messageType } = resourceNotFound;
    res.status(status).json(createApiResponse({
        type: 'ERROR',
        message,
        messageType,
        className: 'NotFoundMiddleware',
        methodName: 'notFoundMiddleware',
        code,
    }));
};

