export const resourceNotFound = {
    status: 404,
    messageType: 'RESOURCE_NOT_FOUND',
    code: 'E0001',
    message: 'Resource not found',
} as const;

type ApiResponseOptions = {
    type: 'SUCCESS' | 'ERROR';
    message: string;
    messageType: string;
    className: string;
    methodName: string;
    data?: unknown;
    code: string;
    jsonUtility?: unknown;
};

export const createApiResponse = ({
    type, message, messageType, className, methodName, data = null, code, jsonUtility = null,
}: ApiResponseOptions, now = new Date()) => ({
    type,
    message,
    messageType,
    className,
    methodName,
    data,
    code,
    jsonUtility,
    responseTime: now.toISOString().replace('T', ' ').slice(0, -1),
});
