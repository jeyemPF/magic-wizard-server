import { normalizeLobbyId } from '#game/lobby-id';
import { ArenaLobby } from '../models/arena.js';
import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { matchMaker } from '@colyseus/core';
import { ArenaRoom } from '../arena/room.js';
import { cleanNickname } from '#game/nickname';
import { isCharacter } from '#game/characters';
import { rules } from '#game/model';

export const lobbyRouter = Router();
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
lobbyRouter.param('id', (req, _res, next, value: string) => {
    const code = normalizeLobbyId(value);
    if (!code) return next(fail(404, 'Lobby unavailable'));
    req.params.id = code;
    next();
});
const activeRoom = (id: string) => {
    const room = matchMaker.getLocalRoomById(id);
    if (!(room instanceof ArenaRoom) || Date.now() >= room.expiresAt.getTime())
        throw fail(404, 'Lobby unavailable');
    return room;
};
const profile = (body: { name?: unknown; character?: unknown } | undefined) => {
    const name = cleanNickname(body?.name);
    if (!name || !isCharacter(body?.character)) throw fail(400, 'Invalid nickname or wizard');
    return { name, character: body.character };
};
lobbyRouter.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});
lobbyRouter.post(
    '/',
    rateLimit({ windowMs: 60000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false }),
    async (req, res) => {
        const options = {
            ...profile(req.body),
            creatorKey: randomBytes(32).toString('hex'),
            accountToken: req.get('Authorization')?.replace(/^Bearer /, ''),
        };
        res.status(201).json(await matchMaker.create('glade', options));
    }
);
lobbyRouter.get('/:id', async (req, res) => {
    if (
        !matchMaker.getLocalRoomById(req.params.id) &&
        (await ArenaLobby.exists({ _id: req.params.id }))
    )
        throw fail(410, 'Lobby closed');
    const room = activeRoom(req.params.id);
    const { members, host, phase, expiresAt, roomId } = room.snapshot();
    const supplied = req.get('Authorization');
    if (supplied && supplied !== 'Bearer ' + room.token) throw fail(404, 'Invalid invitation');
    res.json({ members, host, phase, expiresAt, roomId });
});
lobbyRouter.post('/:id/join', async (req, res) => {
    const room = activeRoom(req.params.id);
    const player = profile(req.body);
    if (req.body.invite != null && req.body.invite !== room.token)
        throw fail(404, 'Invalid invitation');
    if (room.match || room.members.length >= rules.slots) throw fail(409, 'Lobby unavailable');
    const reservation = await matchMaker.joinById(room.roomId, {
        ...player,
        invite: room.token,
        accountToken: req.get('Authorization')?.replace(/^Bearer /, ''),
    });
    res.json(reservation);
});
lobbyRouter.patch('/:id/me', (req, res) => {
    const room = activeRoom(req.params.id);
    const id = room.memberFor(req.get('Authorization')?.replace(/^Bearer /, '') ?? '');
    room.command(id, 'profile', req.body ?? {});
    res.sendStatus(204);
});
lobbyRouter.delete('/:id/players/:player', (req, res) => {
    const room = activeRoom(req.params.id);
    const id = room.memberFor(req.get('Authorization')?.replace(/^Bearer /, '') ?? '');
    if (req.params.player === 'me') room.command(id, 'leave');
    else room.command(id, 'remove', { target: req.params.player });
    res.sendStatus(204);
});
lobbyRouter.post('/:id/start', (req, res) => {
    const room = activeRoom(req.params.id);
    room.command(room.memberFor(req.get('Authorization')?.replace(/^Bearer /, '') ?? ''), 'start');
    res.sendStatus(204);
});
