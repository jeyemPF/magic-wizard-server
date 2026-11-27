import { rateLimit } from 'express-rate-limit';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import { ArenaAccount, ArenaSession } from '../models/arena.js';

const derive = promisify(scrypt);
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export const accountForToken = async (token: unknown) => {
    if (token === undefined) return undefined;
    const session =
        typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
            ? await ArenaSession.findOne({
                  digest: digest(token),
                  expiresAt: { $gt: new Date() },
              }).lean()
            : null;
    if (!session) throw Object.assign(new Error('Invalid account session'), { status: 401 });
    return session.account.toString();
};
export const accountRouter = Router();
accountRouter.use(
    rateLimit({ windowMs: 60000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false })
);
for (const action of ['register', 'login']) {
    accountRouter.post('/' + action, async (req, res) => {
        const username =
            typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
        const password = req.body?.password;
        if (
            !/^[a-z0-9_]{3,32}$/.test(username) ||
            typeof password !== 'string' ||
            password.length < 12 ||
            password.length > 128
        ) {
            res.status(400).json({
                message: 'Use a 3–32 character username and a 12–128 character password.',
            });
            return;
        }
        const existing = action === 'login' ? await ArenaAccount.findOne({ username }) : null;
        const salt = existing?.salt ?? randomBytes(16).toString('hex');
        const hash = (await derive(password, salt, 64)) as Buffer;
        const account =
            action === 'register'
                ? await ArenaAccount.create({ username, salt, passwordHash: hash.toString('hex') })
                : existing;
        if (!account || !timingSafeEqual(hash, Buffer.from(account.passwordHash, 'hex'))) {
            res.status(401).json({ message: 'Invalid credentials.' });
            return;
        }
        const token = randomBytes(32).toString('hex');
        await ArenaSession.create({
            digest: digest(token),
            account: account._id,
            expiresAt: new Date(Date.now() + 86400000),
        });
        res.set('Cache-Control', 'no-store')
            .status(action === 'register' ? 201 : 200)
            .json({ token, username });
    });
}

accountRouter.delete('/session', async (req, res) => {
    const token = req.get('Authorization')?.replace(/^Bearer /, '');
    if (token) await ArenaSession.deleteOne({ digest: digest(token) });
    res.sendStatus(204);
});
