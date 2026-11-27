import { ArenaAccount, ArenaSession, ArenaLobby } from './models/arena.js';
import mongoose from 'mongoose';
import { startArena } from './websocket/server.js';
import { connectDatabase } from './config/db.js';
import { getStartupConfig } from './config/env.js';

const start = async () => {
    const { uri, port, host } = getStartupConfig();
    try {
        await connectDatabase(uri);
        await Promise.all([ArenaAccount.init(), ArenaSession.init(), ArenaLobby.init()]);
    } catch {
        throw new Error('MongoDB connection failed. Check credentials and network access.');
    }

    const { server, game } = await startArena(port, host);
    const address = server.address();
    if (address && typeof address === 'object')
        console.log('Server listening on port ' + address.port);
    const shutdown = () => {
        void game.gracefullyShutdown(false).then(() =>
            server.close(async () => {
                try {
                    await mongoose.disconnect();
                } catch {
                    console.error('MongoDB disconnect failed.');
                    process.exitCode = 1;
                }
            })
        );
    };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
};

try {
    await start();
} catch (err) {
    console.error(err instanceof Error ? err.message : 'Server startup failed.');
    process.exitCode = 1;
}
