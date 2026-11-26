import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";
import { MongoClient } from "mongodb";
cloudinary.config({ secure: true });
export { cloudinary };
const uri = process.env.MONGODB_URI;
export const mongo = uri ? new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }) : undefined;
//# sourceMappingURL=services.js.map