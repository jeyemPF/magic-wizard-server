import { rules } from '../models/arena-gameplay.js';

const setting = (key: string, fallback: number, min: number, max: number) => {
    const value = Number(process.env[key] ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`Set ${key} to an integer between ${min} and ${max}.`);
    }
    return value;
};

export const matchmakingSettings = () => ({
    size: setting('MATCHMAKING_SIZE', rules.slots, 2, rules.slots),
    botWait: setting('MATCHMAKING_BOT_WAIT_SECONDS', 45, 1, 600) * 1000,
    confirmation: setting('MATCHMAKING_ACCEPT_SECONDS', 20, 2, 120) * 1000,
});
