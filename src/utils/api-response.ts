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
    RESOURCE_NOT_FOUND: { message: 'Resource not found', code: 'E0001' },
    VALIDATION_ERROR: { message: 'Invalid request', code: 'E0002' },
    INTERNAL_SERVER_ERROR: { message: 'Internal Server Error', code: 'E0003' },
    DUPLICATE_KEY: { message: 'Resource already exists', code: 'E0005' },
    REQUEST_FAILED: { message: 'Request failed', code: 'E0004' },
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

export const createSuccessResponse =
    (action: keyof typeof successResponses, message: string = successResponses[action].message) =>
    (data: unknown = null, now = new Date()) =>
        createApiResponse(
            {
                ...successResponses[action],
                message,
                data,
            },
            now
        );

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
