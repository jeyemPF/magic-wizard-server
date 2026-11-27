import mongoose from 'mongoose';

const accountSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    salt: { type: String, required: true },
    passwordHash: { type: String, required: true },
});
const sessionSchema = new mongoose.Schema({
    digest: { type: String, required: true, unique: true },
    account: { type: mongoose.Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
});
const lobbySchema = new mongoose.Schema({
    _id: String,
    host: String,
    phase: String,
    members: [
        { _id: false, id: String, name: String, character: Number, ready: Boolean, bot: Boolean },
    ],
    expiresAt: { type: Date, required: true, expires: 0 },
});
export const ArenaAccount = mongoose.model('ArenaAccount', accountSchema);
export const ArenaSession = mongoose.model('ArenaSession', sessionSchema);
export const ArenaLobby = mongoose.model('ArenaLobby', lobbySchema);
