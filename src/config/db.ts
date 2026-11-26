import mongoose from 'mongoose';

export const connectDatabase = async (uri: string): Promise<void> => {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log('Connected to MongoDB.');
};
