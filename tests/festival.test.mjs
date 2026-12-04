import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { accountStanding } from '../src/models/rank.ts';

// accountStanding reads one row per UTC day; eligible excludes forfeits.
function day(date, eligible, matches = eligible) {
    return { _id: date, eligible, matches, wins: 0, latest: matches, points: 0 };
}

test('festival opens and closes at UTC midnight and rolls over the calendar year', async (t) => {
    t.mock.method(mongoose.model('RankResult'), 'aggregate', async () => []);
    for (const [time, season, active, start] of [
        ['2026-12-19T23:59:59.999Z', 'winter', false, '2026-12-20'],
        ['2026-12-20T00:00:00Z', 'winter', true, '2026-12-20'],
        ['2026-12-26T23:59:59.999Z', 'winter', true, '2026-12-20'],
        ['2026-12-27T00:00:00Z', 'spring', false, '2027-03-20'],
        ['2027-06-20T00:00:00Z', 'summer', true, '2027-06-20'],
        ['2027-09-26T23:59:00Z', 'autumn', true, '2027-09-20'],
    ]) {
        const { festival } = await accountStanding('account', new Date(time));
        assert.equal(festival.season, season);
        assert.equal(festival.active, active);
        assert.equal(festival.startsAt, Date.parse(start));
        assert.equal(festival.endsAt - festival.startsAt, 7 * 86400000);
        assert.equal(festival.earnedToday, false);
    }
});

test('festival XP stacks with weekend and daily rewards once per day, from launch onward', async (t) => {
    const rows = [
        day('2026-09-21', 1), // Prior to launch.
        day('2026-12-20', 3), // Sunday, three completions.
        day('2026-12-21', 2, 3), // Two completions, one forfeit.
    ];
    t.mock.method(mongoose.model('RankResult'), 'aggregate', async () => rows);
    const monday = await accountStanding('account', new Date('2026-12-21T18:00:00Z'));
    rows.push(day('2026-12-22', 0, 1)); // Forfeit only.
    const tuesday = await accountStanding('account', new Date('2026-12-22T09:00:00Z'));
    assert.equal(monday.festival.earnedToday, true);
    assert.equal(tuesday.festival.earnedToday, false);
    assert.equal(tuesday.xp, 100 + 375 + 150 + 50 + 200 + 50);
    assert.equal(monday.xp, tuesday.xp);
});
