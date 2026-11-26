import type { Request, Response, NextFunction } from 'express';
import { STATUS_CODES } from 'node:http';
import { createApiResponse, resourceNotFound } from '../utils/api-response.js';

export const errorMiddleware = (err: unknown, _req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
        next(err);
        return;
    }

    let status = 500;
    if (err && typeof err === 'object') {
        const code = 'status' in err ? err.status : 'statusCode' in err ? err.statusCode : undefined;
        if (typeof code === 'number' && Number.isInteger(code) && code >= 400 && code <= 599) {
            status = code;
        }
    }

    let message = STATUS_CODES[status] || 'Request failed';
    let messageType = 'REQUEST_FAILED';
    let code = 'E0004';

    if (status >= 500) {
        console.error('API request failed', { status });
        messageType = 'INTERNAL_SERVER_ERROR';
        code = 'E0003';
    } else if (status === resourceNotFound.status) {
        message = resourceNotFound.message;
        messageType = resourceNotFound.messageType;
        code = resourceNotFound.code;
    } else if (status === 400 || status === 422) {
        message = 'Invalid request';
        messageType = 'VALIDATION_ERROR';
        code = 'E0002';
    }

    if (status < 500 && process.env.NODE_ENV === 'development' && err instanceof Error
        && err.message && !('expose' in err && err.expose === false)) {
        message = err.message;
    }

    res.status(status).json(createApiResponse({
        type: 'ERROR',
        message,
        messageType,
        className: 'ErrorMiddleware',
        methodName: 'errorMiddleware',
        code,
    }));
};

