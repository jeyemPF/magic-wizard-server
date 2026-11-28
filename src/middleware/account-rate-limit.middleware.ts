import { rateLimit } from 'express-rate-limit';
import { createErrorResponse } from '../utils/api-response.js';

const minute = 60_000;
const defaults = {
    standardHeaders: 'draft-7',
    legacyHeaders: false,
} as const;

export const accountRequestLimit = rateLimit({
    ...defaults,
    windowMs: minute,
    limit: 15,
    message: () => createErrorResponse('RATE_LIMITED'),
});

export const registrationLimit = rateLimit({
    ...defaults,
    windowMs: 15 * minute,
    limit: 5,
    message: () => createErrorResponse('RATE_LIMITED', 'Too many account creation attempts. Try again in 15 minutes.'),
});

export const loginLimit = rateLimit({
    ...defaults,
    windowMs: 10 * minute,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => req.body.username.trim().toLowerCase(),
    skip: (req) => typeof req.body?.username !== 'string' ||
        !/^[a-z0-9_]{3,32}$/.test(req.body.username.trim().toLowerCase()),
    message: () => createErrorResponse('RATE_LIMITED', 'Too many sign-in attempts. Try again in 10 minutes.'),
});
