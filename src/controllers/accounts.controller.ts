import { accountStanding } from '../models/rank.js';
import {
    createErrorResponse,
    createSuccessResponse,
    formatAccountRegistered,
    formatAccountLogin,
} from '../utils/api-response.js';
import { derivePasswordHash, matchesPasswordHash } from '../utils/password.js';
import { hashToken, randomHex, readBearerToken } from '../utils/tokens.js';
import type { Request, Response } from 'express';
import { ArenaAccount, ArenaSession } from '../models/arena.js';

export const accountForToken = async (token: unknown) => {
    if (token === undefined) {
        return undefined;
    }
    let session = null;
    if (typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)) {
        session = await ArenaSession.findOne({
            digest: hashToken(token),
            expiresAt: { $gt: new Date() },
        }).lean();
    }

    if (!session) {
        throw Object.assign(new Error('Invalid account session'), { status: 401 });
    }
    return session.account.toString();
};

export const handleAccount =
    (action: 'register' | 'login') => async (req: Request, res: Response) => {
        const username =
            typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
        const password = req.body?.password;
        if (
            !/^[a-z0-9_]{3,32}$/.test(username) ||
            typeof password !== 'string' ||
            password.length < 12 ||
            password.length > 128
        ) {
            res.status(400).json(createErrorResponse('INVALID_ACCOUNT_INPUT'));
            return;
        }

        let account = action === 'login' ? await ArenaAccount.findOne({ username }) : null;
        const salt = account?.salt ?? randomHex(16);
        const hash = await derivePasswordHash(password, salt);
        if (action === 'register') {
            account = await ArenaAccount.create({
                username,
                salt,
                passwordHash: hash.toString('hex'),
            });
        }

        if (!account || !matchesPasswordHash(hash, account.passwordHash)) {
            res.status(401).json(createErrorResponse('INVALID_CREDENTIALS'));
            return;
        }

        const token = randomHex(32);
        await ArenaSession.create({
            digest: hashToken(token),
            account: account._id,
            expiresAt: new Date(Date.now() + 86400000),
        });
        const formatAccount = action === 'register' ? formatAccountRegistered : formatAccountLogin;
        res.set('Cache-Control', 'no-store')
            .status(action === 'register' ? 201 : 200)
            .json(formatAccount({ token, username }));
    };

export const logout = async (req: Request, res: Response) => {
    const token = readBearerToken(req.get('Authorization'));
    if (token) {
        await ArenaSession.deleteOne({ digest: hashToken(token) });
    }
    res.sendStatus(204);
};

const formatProfile = createSuccessResponse('fetched', 'Player profile retrieved.');
export const profile = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const id = await accountForToken(readBearerToken(req.get('Authorization')));
    if (!id) {
        res.status(401).json(createErrorResponse('INVALID_CREDENTIALS'));
        return;
    }
    const account = await ArenaAccount.findById(id).select('username').lean();
    if (!account) {
        res.status(401).json(createErrorResponse('INVALID_CREDENTIALS'));
        return;
    }
    res.json(formatProfile({ username: account.username, ...await accountStanding(id) }));
};

