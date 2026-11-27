import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export const derivePasswordHash = async (password: string, salt: string) =>
    (await derive(password, salt, 64)) as Buffer;

export const matchesPasswordHash = (hash: Buffer, storedHash: string) =>
    timingSafeEqual(hash, Buffer.from(storedHash, 'hex'));
