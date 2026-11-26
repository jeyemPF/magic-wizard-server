import 'dotenv/config';
import { app } from './app.js';
const port = Number(process.env.PORT || 3000);
const server = app.listen(port, '127.0.0.1', () => {
    const address = server.address();
    if (address && typeof address === 'object') {
        console.log('Server running at http://localhost:' + address.port);
    }
});
//# sourceMappingURL=index.js.map