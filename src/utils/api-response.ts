export const successResponses = {
    fetched: {
        type: 'SUCCESS',
        message: 'Data retrieved successfully.',
        messageType: 'SUCCESSFULLY_FETCHED',
        code: 'S0001',
    },
    created: {
        type: 'SUCCESS',
        message: 'Data created successfully.',
        messageType: 'SUCCESSFULLY_CREATED',
        code: 'S0002',
    },
    updated: {
        type: 'SUCCESS',
        message: 'Data updated successfully.',
        messageType: 'SUCCESSFULLY_UPDATED',
        code: 'S0003',
    },
    deleted: {
        type: 'SUCCESS',
        message: 'Data deleted successfully.',
        messageType: 'SUCCESSFULLY_DELETED',
        code: 'S0004',
    },
} as const;

const errorResponses = {
    RESOURCE_NOT_FOUND: {
        message: 'Resource not found',
        code: 'E0001',
    },
    VALIDATION_ERROR: {
        message: 'Invalid request',
        code: 'E0002',
    },
    INTERNAL_SERVER_ERROR: {
        message: 'Internal Server Error',
        code: 'E0003',
    },
    REQUEST_FAILED: {
        message: 'Request failed',
        code: 'E0004',
    },
    DUPLICATE_KEY: {
        message: 'Resource already exists',
        code: 'E0005',
    },
    INVALID_CREDENTIALS: {
        message: 'Invalid credentials.',
        code: 'E0006',
    },
    INVALID_ACCOUNT_INPUT: {
        message: 'Use a 3–32 character username and a 12–128 character password.',
        code: 'E0007',
    },
    RATE_LIMITED: {
        message: 'Too many requests, please try again later.',
        code: 'E0008',
    },
} as const;

export type ErrorType = keyof typeof errorResponses;

type ApiResponseOptions = {
    type: 'SUCCESS' | 'ERROR';
    message: string;
    messageType: string;
    data?: unknown;
    code: string;
};

export const createApiResponse = (
    { type, message, messageType, data = null, code }: ApiResponseOptions,
    now = new Date()
) => ({
    type,
    message,
    messageType,
    data,
    code,
    responseTime: now.toISOString().replace('T', ' ').slice(0, -1),
});

export const createSuccessResponse = (
    action: keyof typeof successResponses,
    message: string = successResponses[action].message
) => {
    return (data: unknown = null, now = new Date()) => {
        const response = { ...successResponses[action], message, data };

        return createApiResponse(response, now);
    };
};

export const createErrorResponse = (
    messageType: ErrorType,
    message: string = errorResponses[messageType].message
) =>
    createApiResponse({
        type: 'ERROR',
        messageType,
        message,
        code: errorResponses[messageType].code,
    });

export const formatHealth = createSuccessResponse('fetched', 'API is running successfully');
export const formatAccountRegistered = createSuccessResponse('created', 'Account registered.');
export const formatAccountLogin = createSuccessResponse('created', 'Account session created.');
export const formatLobbyCreated = createSuccessResponse('created', 'Lobby created.');
export const formatLobby = createSuccessResponse('fetched', 'Lobby retrieved.');
export const formatReservation = createSuccessResponse('created', 'Seat reserved.');

export const formatSearchSeat = createSuccessResponse('created', 'Search seat reserved.');
