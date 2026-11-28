import { accountIsBusy } from '../websocket/account-presence.js';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { matchMaker } from '@colyseus/core';
import { accountForToken } from '../controllers/accounts.controller.js';
import { ArenaAccount } from '../models/arena.js';
import { readBearerToken } from '../utils/tokens.js';
import { cleanNickname } from '../utils/nickname.js';
import { isCharacter } from '../utils/characters.js';
import { createErrorResponse, formatSearchSeat } from '../utils/api-response.js';

export const matchmakingRouter = Router();

matchmakingRouter.post(
    '/',
    rateLimit({
        windowMs: 60000,
        limit: 30,
        message: () => createErrorResponse('RATE_LIMITED'),
    }),
    async (req, res) => {
        const id = await accountForToken(readBearerToken(req.get('Authorization')));
        const account = id && (await ArenaAccount.findById(id).select('username').lean());
        if (!id || !account) {
            res.status(401).json(createErrorResponse('INVALID_CREDENTIALS'));
            return;
        }
        if (accountIsBusy(id)) {
            res.status(409).json(
                createErrorResponse('REQUEST_FAILED', 'Account is already searching or playing.')
            );
            return;
        }
        const seat = await matchMaker.joinOrCreate('search', {
            account: id,
            name:
                cleanNickname(req.body?.name) ||
                cleanNickname(account.username.slice(0, 20)) ||
                'Wizard',
            character: isCharacter(req.body?.character) ? req.body.character : 0,
        });
        res.set('Cache-Control', 'no-store').status(201).json(formatSearchSeat(seat));
    }
);
