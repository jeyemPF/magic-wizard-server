import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { STATUS_CODES } from 'node:http';
import { createErrorResponse, type ErrorType } from '../utils/api-response.js';

export const errorMiddleware = (
    err: unknown,
    _req: Request,
    res: Response,
    next: NextFunction
): void => {
    if (res.headersSent) {
        next(err);
        return;
    }

    if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) {
        res.status(400).json(createErrorResponse('VALIDATION_ERROR'));
        return;
    }
    if (err instanceof mongoose.mongo.MongoServerError && err.code === 11000) {
        res.status(409).json(createErrorResponse('DUPLICATE_KEY'));
        return;
    }

    let status = 500;
    if (err && typeof err === 'object') {
        const code =
            'status' in err ? err.status : 'statusCode' in err ? err.statusCode : undefined;
        if (typeof code === 'number' && Number.isInteger(code) && code >= 400 && code <= 599) {
            status = code;
        }
    }

    let errorType: ErrorType = 'REQUEST_FAILED';
    let message: string | undefined = STATUS_CODES[status];

    if (status >= 500) {
        console.error('API request failed', { status });
        errorType = 'INTERNAL_SERVER_ERROR';
    } else if (status === 404) {
        errorType = 'RESOURCE_NOT_FOUND';
        message = undefined;
    } else if (status === 400 || status === 422) {
        errorType = 'VALIDATION_ERROR';
        message = undefined;
    }

    if (
        status < 500 &&
        process.env.NODE_ENV === 'development' &&
        err instanceof Error &&
        err.message &&
        !('expose' in err && err.expose === false)
    ) {
        message = err.message;
    }

    res.status(status).json(createErrorResponse(errorType, message));
};
