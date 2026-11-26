import type { Request, Response } from 'express';
import { createErrorResponse } from '../utils/api-response.js';

export const notFoundMiddleware = (_req: Request, res: Response): void => {
    res.status(404).json(createErrorResponse('RESOURCE_NOT_FOUND'));
};
