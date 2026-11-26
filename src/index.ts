import mongoose from 'mongoose';
import { app } from './app.js';
import { connectDatabase } from './config/db.js';
import { getStartupConfig } from './config/env.js';

const start = async () => {
    const { uri, port, host } = getStartupConfig();
    try {
        await connectDatabase(uri);
    } catch {
        throw new Error('MongoDB connection failed. Check credentials and network access.');
    }

    const server = app.listen(port, host);
    server.once('error', () => {
        console.error('HTTP listener failed. Check HOST and PORT.');
        process.exit(1);
    });
    server.once('listening', () => {
        const address = server.address();
        if (address && typeof address === 'object') {
            console.log('Server listening on port ' + address.port);
        }
    });
    const shutdown = () => {
        server.close(async () => {
            try {
                await mongoose.disconnect();
            } catch {
                console.error('MongoDB disconnect failed.');
                process.exitCode = 1;
            }
        });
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
