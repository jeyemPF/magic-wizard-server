import 'dotenv/config';

export const getStartupConfig = () => {
    const uri = process.env.MONGODB_URI?.trim();
    if (!uri || !/^mongodb(?:\+srv)?:\/\//.test(uri)) {
        throw new Error('Set MONGODB_URI to a MongoDB connection string.');
    }
    const port = Number(process.env.PORT ?? 3000);
    if (
        (!process.env.PORT?.trim() && process.env.PORT !== undefined) ||
        !Number.isInteger(port) ||
        port < 0 ||
        port > 65535
    ) {
        throw new Error('PORT must be an integer between 0 and 65535.');
    }
    const mode = process.env.NODE_ENV ?? 'development';
    if (!['development', 'test', 'production'].includes(mode)) {
        throw new Error('NODE_ENV must be development, test or production.');
    }
    const host = process.env.HOST?.trim() || (mode === 'production' ? '0.0.0.0' : '127.0.0.1');
    return { uri, port, host };
};

export const getCorsOrigins = () => {
    const origins = (
        process.env.CORS_ORIGINS ??
        (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173,http://127.0.0.1:5173')
    )
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    for (const origin of origins) {
        if (
            !URL.canParse(origin) ||
            !/^https?:\/\//.test(origin) ||
            new URL(origin).origin !== origin
        ) {
            throw new Error('CORS_ORIGINS must contain comma-separated HTTP or HTTPS origins.');
        }
    }
    return origins;
};
