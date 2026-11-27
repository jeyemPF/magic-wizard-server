import { createHash, randomBytes } from 'node:crypto';

export const randomHex = (bytes: number) => randomBytes(bytes).toString('hex');

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const readBearerToken = (authorization: string | undefined) =>
    authorization?.replace(/^Bearer /, '');
