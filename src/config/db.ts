import mongoose from 'mongoose';

export const connectDatabase = async (): Promise<void> => {
    const uri = process.env.MONGODB_URI?.trim();

    if (!uri) {
        throw new Error('MONGODB_URI is required.');
    }

    try {
        await mongoose.connect(uri);
        console.log('Connected to MongoDB.');
    } catch (err) {
        console.error('MongoDB connection failed.');
        throw err;
    }
};
