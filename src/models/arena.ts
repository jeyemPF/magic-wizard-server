import mongoose from 'mongoose';

const { Schema } = mongoose;

const AccountSchema = new Schema({
    username: {
        type: String,
        required: true,
        unique: true,
    },
    salt: {
        type: String,
        required: true,
    },
    passwordHash: {
        type: String,
        required: true,
    },
});

const SessionSchema = new Schema({
    digest: {
        type: String,
        required: true,
        unique: true,
    },
    account: {
        type: Schema.Types.ObjectId,
        required: true,
    },
    expiresAt: {
        type: Date,
        required: true,
        expires: 0,
    },
});

const LobbySchema = new Schema({
    _id: {
        type: String,
    },
    host: {
        type: String,
    },
    phase: {
        type: String,
    },
    members: [
        {
            _id: false,
            id: {
                type: String,
            },
            name: {
                type: String,
            },
            character: {
                type: Number,
            },
            ready: {
                type: Boolean,
            },
            bot: {
                type: Boolean,
            },
        },
    ],
    expiresAt: {
        type: Date,
        required: true,
        expires: 0,
    },
});

export const ArenaAccount = mongoose.model('ArenaAccount', AccountSchema);
export const ArenaSession = mongoose.model('ArenaSession', SessionSchema);
export const ArenaLobby = mongoose.model('ArenaLobby', LobbySchema);
