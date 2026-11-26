import 'dotenv/config';
import { app } from './app.js';
import { connectDatabase } from './config/db.js';

const port = Number(process.env.PORT || 3000);

try {
    await connectDatabase();
} catch {
    console.error('Server startup failed. Check MONGODB_URI and database availability.');
    process.exit(1);
}

const server = app.listen(port, '127.0.0.1', () => {
    const address = server.address();
    if (address && typeof address === 'object') {
        console.log('Server running at http://localhost:' + address.port);
    }
});
