import { SearchRoom } from './search.room.js';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { createServer, type IncomingMessage } from 'node:http';
import { app } from '../app.js';
import { ArenaRoom } from './arena.room.js';
import { getCorsOrigins } from '../config/env.js';

export const startArena = async (port: number, host: string) => {
    const origins = getCorsOrigins();
    const protocol = createServer();
    const transport = new WebSocketTransport({
        server: protocol,
        maxPayload: 8192,
        verifyClient: ({ origin, req }: { origin: string; req: IncomingMessage }) =>
            !origin ||
            origins.includes(origin) ||
            ['http://', 'https://'].some((prefix) => origin === prefix + req.headers.host),
    });

    const game = new Server({ transport, greet: false, gracefullyShutdown: false });
    game.define('search', SearchRoom);
    game.define('glade', ArenaRoom);

    // New seats go through the validated REST endpoints. The SDK uses its native reconnect handshake.
    matchMaker.controller.exposedMethods = ['reconnect'];
    matchMaker.controller.getCorsHeaders = (headers) => {
        const origin = headers.get('origin') ?? '';
        return {
            'Access-Control-Allow-Origin': origins.includes(origin) ? origin : '',
            Vary: 'Origin',
        };
    };

    await game.serverless();

    const server = createServer((req, res) => {
        if (req.url?.startsWith('/matchmake/')) {
            protocol.emit('request', req, res);
        } else {
            app(req, res);
        }
    });
    transport.attachToServer(server);
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, resolve);
    });

    return { server, game };
};
