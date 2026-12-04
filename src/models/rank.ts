import mongoose from 'mongoose';

const resultSchema = new mongoose.Schema({
    account: { type: String, required: true },
    match: { type: String, required: true },
    completedAt: Date,
    forfeit: Boolean,
    sequence: { type: Number, required: true },
    points: { type: Number, required: true },
    delta: { type: Number, required: true },
});
resultSchema.index({ account: 1, match: 1 }, { unique: true });
resultSchema.index({ account: 1, sequence: -1 }, { unique: true });
const Result = mongoose.model('RankResult', resultSchema);

const tiers = ['Apprentice', 'Acolyte', 'Spellbinder', 'Arcanist', 'Archmage', 'Paragon'] as const;
export function progress(points: number, delta: number) {
    const step = Math.min(15, Math.floor(points / 50));
    const tier = Math.floor(step / 3);
    return {
        points, delta, medal: tiers[tier]!, division: tier === 5 ? '' : ['III', 'II', 'I'][step % 3]!,
        next: step === 15 ? null : (step + 1) * 50,
        promoted: step > Math.min(15, Math.floor((points - delta) / 50)),
    };
}

export async function recordRank(account: string, match: string, change: number, completedAt: Date) {
    await Result.init();
    for (;;) {
        const existing = await Result.findOne({ account, match }).lean();
        if (existing) return progress(existing.points, existing.delta);
        const last = await Result.findOne({ account }).sort({ sequence: -1 }).lean();
        const before = last?.points ?? 0;
        const points = Math.max(0, before + change);
        try {
            await Result.create({ account, match, completedAt, forfeit: change === -15, sequence: (last?.sequence ?? 0) + 1, points, delta: points - before });
            return progress(points, points - before);
        } catch (error) {
            if (!(error instanceof mongoose.mongo.MongoServerError) || error.code !== 11000) throw error;
        }
    }
}

const dayMs = 86400000;
const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;
const firstFestival = Date.UTC(2026, 11, 20);

function festivalWindow(now: number) {
    const date = new Date(Math.max(now, firstFestival));
    let year = date.getUTCFullYear();
    let quarter = Math.floor(date.getUTCMonth() / 3);
    let startsAt = Date.UTC(year, quarter * 3 + 2, 20);
    if (now >= startsAt + 7 * dayMs) {
        quarter = (quarter + 1) % 4;
        if (quarter === 0) year++;
        startsAt = Date.UTC(year, quarter * 3 + 2, 20);
    }
    return {
        season: seasons[quarter]!,
        startsAt,
        endsAt: startsAt + 7 * dayMs,
        active: now >= startsAt,
    };
}

export async function accountStanding(account: string, now = new Date()) {
    // Historical results have reliable wins and RP, but no forfeit flag.
    // Dated XP rewards start with results recorded by the progression system.
    const days = await Result.aggregate<{
        _id: string | null; matches: number; eligible: number; wins: number; latest: number; points: number;
    }>([
        { $match: { account } },
        { $sort: { sequence: 1 } },
        { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt', onNull: null } },
            matches: { $sum: 1 }, eligible: { $sum: { $cond: [{ $eq: ['$forfeit', false] }, 1, 0] } },
            wins: { $sum: { $cond: [{ $gt: ['$delta', 0] }, 1, 0] } },
            latest: { $last: '$sequence' }, points: { $last: '$points' },
        } },
    ]);
    const today = now.toISOString().slice(0, 10);
    const start = Date.parse(today);
    const weekday = now.getUTCDay();
    const weekend = weekday === 0 || weekday === 6;
    const festival = festivalWindow(now.getTime());
    let matches = 0, wins = 0, xp = 0, daily = 0, points = 0, sequence = 0;
    for (const day of days) {
        matches += day.matches;
        wins += day.wins;
        if (day.latest > sequence) {
            sequence = day.latest;
            points = day.points;
        }
        if (!day._id) continue;
        if (day._id === today) daily = Math.min(3, day.eligible);
        const matchDay = new Date(day._id);
        const date = matchDay.getUTCDay();
        xp += day.eligible * (date === 6 || date === 0 ? 125 : 100);
        // One reward per eligible UTC day, independent of match retries and ledger reads.
        if (day.eligible > 0 && festivalWindow(matchDay.getTime()).active) xp += 50;
        if (day.eligible >= 3) xp += 150;
    }
    if (wins >= 1) xp += 100;
    if (wins >= 10) xp += 300;
    const level = Math.min(60, 1 + Math.floor(xp / 500));
    return {
        rank: progress(points, 0), matches, wins, xp, level, daily,
        nextLevel: level < 60 ? level * 500 : null,
        resetAt: start + dayMs, weekend,
        festival: { ...festival, earnedToday: festival.active && daily > 0 },
        eventAt: start + (weekend ? (weekday === 6 ? 2 : 1) : 6 - weekday) * dayMs,
    };
}
