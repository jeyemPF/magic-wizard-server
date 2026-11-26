import { mongo } from "./services.js";
import { createServer } from "node:http";
const port = Number(process.env.PORT || 3000);
const server = createServer((request, response) => {
    response.setHeader("Content-Type", "text/plain; charset=utf-8");
    if (request.url === "/") {
        response.end("han hello world");
        return;
    }
    response.writeHead(404);
    response.end("Not found");
});
if (mongo) {
    try {
        await mongo.db().command({ ping: 1 });
        console.log("Connected to MongoDB");
    }
    catch {
        await mongo.close();
        throw new Error("MongoDB connection failed. Check MONGODB_URI and database availability.");
    }
}
server.listen(port, "127.0.0.1", () => {
    console.log("Server running at http://localhost:" + server.address().port);
});
//# sourceMappingURL=index.js.map